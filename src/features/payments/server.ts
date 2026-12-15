import "server-only";
import { exec, one, query, transaction } from "@/lib/db";
import { env } from "@/lib/env";
import { createRazorpayOrder, razorpayEnabled } from "@/features/orders/razorpay";
import { teamForTopic } from "@/features/support/teams";
import { HANDLERS } from "./fulfil";
import type { PaidPayment, PayInput, PayStart, PaymentPurpose } from "./types";
import { notifyPaymentSuccess, notifyStaffOfflinePayment } from "@/features/notifications/events";
import { emitEvent } from "@/features/automation/emit"; // AU
import { bindToPayment, finalisePayment, priceBasket, type PaymentCouponMeta } from "@/features/coupons/core"; // PX
import { PURPOSE_SCOPE } from "@/features/coupons/types"; // PX

// Payments core. Docs: docs/modules/payments.md.
export const PURPOSES: PaymentPurpose[] = ["plan", "expert_session", "course", "webinar", "agent_setup", "lead_pack", "automation_service", "warehouse", "mlm_order", "mlm_plan", "subscription_cycle", "promotion", "ad_wallet", "pro_plan", "pro_credits", "test_payment", "influencer_campaign", "plan_renewal"];
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const withGst = (amount: number, gst = 0) => round2(amount * (1 + gst / 100));

export type PaymentRow = {
  id: number;
  purpose: PaymentPurpose;
  ref_id: string;
  payer_role: string;
  payer_id: number;
  description: string;
  amount: number;
  gst_percent: number;
  total: number;
  mode: "razorpay" | "offline";
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  status: "created" | "paid" | "failed" | "offline_pending" | "refunded";
  fulfilled_at: string | null;
  staff_note: string | null;
  meta: string | null;
  created_at: string;
  paid_at: string | null;
};

type Payer = { role: string; id: number; name?: string; email?: string };

/** Creates the payment row (+ Razorpay order when keys are set). The price comes from the handler's quote() when it has one. */
export async function startPayment(input: PayInput, payer: Payer): Promise<PayStart> {
  if (!PURPOSES.includes(input.purpose)) return { ok: false, error: "Unknown payment." };
  const refId = String(input.refId ?? "").slice(0, 64);
  if (!refId) return { ok: false, error: "Nothing to pay for." };

  const handler = HANDLERS[input.purpose];
  let amount = Number(input.amount);
  let gst = Number(input.gstPercent ?? 0);
  let description = String(input.description ?? "").slice(0, 255);
  if (handler.quote) {
    const q = await handler.quote(refId, { role: payer.role, id: payer.id });
    if (!q) return { ok: false, error: "This can't be paid right now — it may already be paid or no longer available." };
    amount = q.amount;
    gst = q.gstPercent ?? 0;
    description = q.description.slice(0, 255);
  }
  // PX: coupons the buyer applied (or auto-apply campaigns they qualify for) — priced here on the server, never from the browser.
  let couponMeta: PaymentCouponMeta | null = null;
  const couponScope = PURPOSE_SCOPE[input.purpose];
  if (couponScope && handler.quote && amount > 0) {
    const planId = input.purpose === "plan" ? refId : input.purpose === "subscription_cycle" || input.purpose === "plan_renewal" ? refId.split(":")[0] : undefined;
    const basket = await priceBasket({ user: { role: payer.role, id: payer.id }, scope: couponScope, ref: refId, base: amount, planId, gstPercent: gst });
    if (basket.lines.length) {
      couponMeta = await bindToPayment(basket, { role: payer.role, id: payer.id }, couponScope, refId);
      amount = basket.amount;
      description = `${description} · coupon ${basket.lines.map((l) => l.code).join(" + ")}`.slice(0, 255);
    }
  }
  const metaJson = couponMeta ? JSON.stringify({ coupons: couponMeta }) : null;
  if (couponMeta && amount <= 0) {
    // Fully covered by coupons: nothing to collect — record it as paid and run the handler.
    const free = await exec(
      `INSERT INTO sky_payments (purpose, ref_id, payer_role, payer_id, description, amount, gst_percent, total, mode, status, paid_at, staff_note, meta)
       VALUES (?, ?, ?, ?, ?, 0, ?, 0, 'offline', 'paid', NOW(), 'Fully covered by coupon', ?)`,
      [input.purpose, refId, payer.role, payer.id, description, gst, metaJson],
    );
    await fulfilPayment(free.insertId);
    return { ok: true, paymentId: free.insertId, mode: "offline", paid: true, message: "Your coupon covers this in full — it's done." };
  }
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Nothing to pay." };
  if (!Number.isFinite(gst) || gst < 0 || gst > 28) return { ok: false, error: "Invalid tax." };
  const total = withGst(amount, gst);

  // Re-use an unpaid attempt for the same thing instead of piling up rows.
  const existing = await one<{ id: number; mode: string; razorpay_order_id: string | null; total: number; status: string }>(
    `SELECT id, mode, razorpay_order_id, total, status FROM sky_payments
     WHERE purpose = ? AND ref_id = ? AND payer_role = ? AND payer_id = ? AND status IN ('created','offline_pending')
     ORDER BY id DESC LIMIT 1`,
    [input.purpose, refId, payer.role, payer.id],
  );
  if (existing && Number(existing.total) !== total) {
    await exec("UPDATE sky_payments SET status = 'failed', staff_note = 'Superseded (price changed)' WHERE id = ?", [existing.id]);
  }
  const reuse = existing && Number(existing.total) === total ? existing : null;
  if (reuse) await exec("UPDATE sky_payments SET meta = ?, description = ? WHERE id = ?", [metaJson, description, reuse.id]);

  if (razorpayEnabled()) {
    const id =
      reuse?.mode === "razorpay"
        ? reuse.id
        : (
            await exec(
              `INSERT INTO sky_payments (purpose, ref_id, payer_role, payer_id, description, amount, gst_percent, total, mode, status, meta)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'razorpay', 'created', ?)`,
              [input.purpose, refId, payer.role, payer.id, description, amount, gst, total, metaJson],
            )
          ).insertId;
    try {
      const order = await createRazorpayOrder(total, `SKYPAY-${id}`);
      await exec("UPDATE sky_payments SET razorpay_order_id = ?, status = 'created' WHERE id = ?", [order.id, id]);
      return {
        ok: true,
        paymentId: id,
        mode: "razorpay",
        keyId: env.razorpay.keyId,
        orderId: order.id,
        amountPaise: order.amount,
        name: "Sky Brand",
        description,
        prefill: { name: payer.name, email: payer.email },
      };
    } catch {
      await exec("UPDATE sky_payments SET status = 'failed', staff_note = 'Gateway order failed' WHERE id = ?", [id]);
      return { ok: false, error: "The payment gateway didn't respond. Please try again in a minute." };
    }
  }

  // No gateway keys: record it and let the team collect by UPI / bank transfer.
  const id =
    reuse?.mode === "offline"
      ? reuse.id
      : (
          await exec(
            `INSERT INTO sky_payments (purpose, ref_id, payer_role, payer_id, description, amount, gst_percent, total, mode, status, meta)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'offline', 'offline_pending', ?)`,
            [input.purpose, refId, payer.role, payer.id, description, amount, gst, total, metaJson],
          )
        ).insertId;
  if (!reuse) {
    await notifyStaffOfflinePayment(id);
    await emitEvent("payment.offline_requested", { paymentId: id, purpose: input.purpose, amount: total, userRole: payer.role, userId: payer.id }, { role: payer.role, id: payer.id });
    const topic = `payment:${input.purpose}`;
    await exec(
      `INSERT INTO sky_callback_requests (topic, team, context, member_role, member_id, name, phone, note)
       VALUES (?, ?, ?, ?, ?, ?, '', ?)`,
      [topic, await teamForTopic("billing"), `sky_payments#${id}`, payer.role, payer.id, payer.name || `${payer.role} #${payer.id}`, `Collect ₹${total.toFixed(2)} — ${description}`],
    );
  }
  return {
    ok: true,
    paymentId: id,
    mode: "offline",
    message: `We've noted ₹${total.toLocaleString("en-IN", { maximumFractionDigits: 2 })} for ${description}. Our team will call you to collect it by UPI or bank transfer and confirm it right away.`,
  };
}

/** Marks a payment paid (once) and runs its purpose handler (once). Safe to call twice. */
export async function markPaid(paymentId: number, razorpayPaymentId: string | null, note?: string): Promise<boolean> {
  const changed = await exec(
    `UPDATE sky_payments SET status = 'paid', paid_at = COALESCE(paid_at, NOW()),
       razorpay_payment_id = COALESCE(?, razorpay_payment_id), staff_note = COALESCE(?, staff_note)
     WHERE id = ? AND status IN ('created','failed','offline_pending')`,
    [razorpayPaymentId, note ?? null, paymentId],
  );
  await fulfilPayment(paymentId);
  return changed.affectedRows > 0;
}

export async function fulfilPayment(paymentId: number): Promise<void> {
  const claimed = await transaction(async (conn) => {
    const r = await exec("UPDATE sky_payments SET fulfilled_at = NOW() WHERE id = ? AND status = 'paid' AND fulfilled_at IS NULL", [paymentId], conn);
    return r.affectedRows > 0;
  });
  if (!claimed) return;
  const p = await one<PaymentRow>("SELECT * FROM sky_payments WHERE id = ?", [paymentId]);
  if (!p) return;
  const paid: PaidPayment = { id: p.id, amount: Number(p.amount), payer_role: p.payer_role, payer_id: p.payer_id };
  try {
    await HANDLERS[p.purpose].fulfil(p.ref_id, paid);
    await finalisePayment(paymentId).catch((e) => console.error("[coupons] finalise", e)); // PX: mark coupon redemptions applied
    await notifyPaymentSuccess(paymentId);
    const who = { userRole: p.payer_role, userId: p.payer_id };
    await emitEvent("payment.paid", { paymentId, purpose: p.purpose, amount: paid.amount, ...who }, { role: p.payer_role, id: p.payer_id });
    if (p.purpose === "plan" || p.purpose === "mlm_plan") await emitEvent("plan.purchased", { paymentId, plan: p.ref_id, purpose: p.purpose, amount: paid.amount, ...who }, { role: p.payer_role, id: p.payer_id });
  } catch (err) {
    // Let it be retried (admin "Run again" or the next webhook delivery).
    await exec("UPDATE sky_payments SET fulfilled_at = NULL, staff_note = ? WHERE id = ?", [`Fulfil failed: ${String((err as Error)?.message ?? err).slice(0, 400)}`, paymentId]);
    console.error(`[payments] fulfil failed for #${paymentId}`, err);
  }
}

export async function getPayment(id: number): Promise<PaymentRow | null> {
  return one<PaymentRow>("SELECT * FROM sky_payments WHERE id = ?", [id]);
}

export async function myPayments(role: string, id: number, limit = 50): Promise<PaymentRow[]> {
  return query<PaymentRow>("SELECT * FROM sky_payments WHERE payer_role = ? AND payer_id = ? ORDER BY id DESC LIMIT ?", [role, id, limit]);
}

/** Latest paid payment for a thing (e.g. "is this booking paid?"). */
export async function paidFor(purpose: PaymentPurpose, refId: string, role: string, id: number): Promise<PaymentRow | null> {
  return one<PaymentRow>(
    "SELECT * FROM sky_payments WHERE purpose = ? AND ref_id = ? AND payer_role = ? AND payer_id = ? AND status = 'paid' ORDER BY id DESC LIMIT 1",
    [purpose, refId, role, id],
  );
}

export async function adminListPayments(status?: string, limit = 200): Promise<PaymentRow[]> {
  const ok = ["created", "paid", "failed", "offline_pending", "refunded"].includes(status ?? "");
  return query<PaymentRow>(`SELECT * FROM sky_payments ${ok ? "WHERE status = ?" : ""} ORDER BY status = 'offline_pending' DESC, id DESC LIMIT ?`, ok ? [status, limit] : [limit]);
}

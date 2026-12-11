import { createHmac, timingSafeEqual } from "node:crypto";
import { exec, one } from "@/lib/db";
import { markPaid } from "@/features/payments/server";
import { notifyPaymentFailed } from "@/features/notifications/events";
import { emitEvent } from "@/features/automation/emit"; // AU

// Razorpay → Sky Brand webhook for sky_payments (plans, sessions, lead packs, MLM orders…).
// Dashboard → Settings → Webhooks: URL  https://<your-domain>/api/payments/webhook , secret = RAZORPAY_WEBHOOK_SECRET,
// events: payment.captured, order.paid, payment.failed. Safe to receive twice: markPaid() only acts once.
export const dynamic = "force-dynamic";

function validSignature(raw: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Entity = { id?: string; order_id?: string; amount?: number; currency?: string; status?: string };

export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";
  if (!secret) return new Response("Webhook secret not configured", { status: 503 });
  const raw = await req.text();
  if (raw.length > 200_000 || !validSignature(raw, req.headers.get("x-razorpay-signature"), secret)) return new Response("Bad signature", { status: 400 });

  let event: { event?: string; payload?: { payment?: { entity?: Entity }; order?: { entity?: Entity } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  const pay = event.payload?.payment?.entity;
  const orderId = pay?.order_id ?? event.payload?.order?.entity?.id;
  if (!orderId) return Response.json({ ok: true, ignored: "no order" }); // not ours (e.g. a merchant gateway event)

  const row = await one<{ id: number; total: number; status: string }>("SELECT id, total, status FROM sky_payments WHERE razorpay_order_id = ?", [orderId]);
  if (!row) return Response.json({ ok: true, ignored: "unknown order" });

  if (event.event === "payment.captured" || event.event === "order.paid") {
    // Amount and currency must match what we asked for — otherwise don't grant anything.
    if (pay && (pay.currency !== "INR" || Math.round(Number(row.total) * 100) !== Number(pay.amount))) {
      await exec("UPDATE sky_payments SET staff_note = 'Webhook amount mismatch — check in Razorpay' WHERE id = ?", [row.id]);
      return Response.json({ ok: true, ignored: "amount mismatch" });
    }
    await markPaid(row.id, pay?.id ?? null);
  } else if (event.event === "payment.failed") {
    const failed = await exec("UPDATE sky_payments SET status = 'failed' WHERE id = ? AND status = 'created'", [row.id]);
    if (failed.affectedRows) {
      await notifyPaymentFailed(row.id);
      const p = await one<{ purpose: string; payer_role: string; payer_id: number }>("SELECT purpose, payer_role, payer_id FROM sky_payments WHERE id = ?", [row.id]);
      await emitEvent("payment.failed", { paymentId: row.id, purpose: p?.purpose, amount: Number(row.total), ...(p ? { userRole: p.payer_role, userId: p.payer_id } : {}) }, null); // AU
    }
  }
  return Response.json({ ok: true });
}

"use server";

import { revalidatePath } from "next/cache";
import { exec, one, query } from "@/lib/db";
import { slugify, toNumber } from "@/lib/format";
import { planAtLeast } from "@/features/home/planRank";
import { engineUid, fail, ok, type ActionResult } from "@/features/engine/shared/context";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import type { Plan } from "./engine/types";
import { quoteBill } from "./engine/bill";
import { M } from "./engine/messages/en";
import { parsePlan, placeMember, post, processOrder } from "./engine/persist";
import { validatePlan } from "./engine/evaluate";
import { draftSchema } from "./schema";
import { getProgram, type Program } from "./queries";
import { tx } from "./runtime";

/** The signed-in brand's programme (never trusts a programme id from the browser). */
async function mine(): Promise<{ uid: number; program: Program } | { error: string }> {
  const uid = await engineUid();
  const me = await getEntrepreneur(uid);
  if (!me || !planAtLeast(me.subscription_plan, "summit")) return { error: "The MLM builder opens on the Summit plan." };
  const program = await getProgram(uid);
  if (!program) return { error: "Start your programme first." };
  return { uid, program };
}
const done = () => revalidatePath("/engine/mlm");

export async function startProgramAction(): Promise<ActionResult> {
  const uid = await engineUid();
  const me = await getEntrepreneur(uid);
  if (!me || !planAtLeast(me.subscription_plan, "summit")) return fail("The MLM builder opens on the Summit plan.");
  if (await getProgram(uid)) return ok("Programme ready");
  const base = slugify(me.business_name || me.name || "my-network") || "my-network";
  let slug = base;
  for (let i = 0; i < 6 && (await one("SELECT id FROM mlmbiz_programs WHERE slug = ?", [slug])); i++) slug = `${base}-${Math.random().toString(36).slice(2, 5)}`;
  const { insertId } = await exec("INSERT INTO mlmbiz_programs (eb_vendor_id, slug, name) VALUES (?, ?, ?)", [uid, slug, `${me.business_name || me.name} network`]);
  done();
  return ok("Programme started", insertId);
}

export async function saveDraftAction(raw: unknown): Promise<ActionResult> {
  const m = await mine();
  if ("error" in m) return fail(m.error);
  const { program } = m;
  if (program.status === "live" || program.status === "paused" || program.status === "closed") return fail("This plan is live and locked. Talk to us to change it.");
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) return fail("Some values look wrong — " + (parsed.error.issues[0]?.message ?? "check the form") + ".");
  const d = parsed.data;
  const sets: string[] = [];
  const vals: unknown[] = [];
  const add = (col: string, v: unknown) => (sets.push(`${col} = ?`), vals.push(v));
  if (d.step) add("builder_step", d.step);
  if (d.name) add("name", d.name);
  if (d.tagline !== undefined) add("tagline", d.tagline || null);
  if (d.goal) add("goal", d.goal);
  if (d.capacity) add("member_capacity", d.capacity);
  if (d.features) add("features", d.features.join(","));
  if (d.templateSlug !== undefined) add("template_slug", d.templateSlug);
  if (d.intake) {
    add("intake_json", JSON.stringify(d.intake));
    if (!d.capacity) add("member_capacity", Math.max(10, d.intake.expectedMembers));
    add("min_withdraw", d.intake.payoutRules.minWithdrawal);
  }
  if (d.plan) {
    const errs = validatePlan(d.plan as unknown as Plan);
    if (errs.length && d.step && d.step >= 3) return fail(errs[0]!);
    add("plan_json", JSON.stringify(d.plan));
    if (d.plan.rules.payout && !d.intake) add("min_withdraw", d.plan.rules.payout.minWithdrawal);
  }
  if (d.plan?.offers) await syncOffers(program.id, d.plan.offers);
  if (d.plan || d.capacity || d.features) {
    // Any change invalidates a quote that was already made.
    await exec("UPDATE mlmbiz_bills SET status = 'cancelled' WHERE program_id = ? AND status = 'quote'", [program.id]);
    if (program.status !== "draft") add("status", "draft");
  }
  if (sets.length) await exec(`UPDATE mlmbiz_programs SET ${sets.join(", ")} WHERE id = ?`, [...vals, program.id]);
  done();
  return ok("Saved");
}

/** mlmbiz_offers mirrors plan_json.offers (members buy from this table; payouts_json = the per-offer overrides). */
async function syncOffers(programId: number, offers: NonNullable<ReturnType<typeof parsePlan>>["offers"]) {
  await exec("UPDATE mlmbiz_offers SET is_active = 0 WHERE program_id = ?", [programId]);
  let i = 0;
  for (const o of offers ?? []) {
    await exec(
      `INSERT INTO mlmbiz_offers (program_id, code, kind, name, price, pv, binary_value, cycle, min_amount, payouts_json, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE kind = VALUES(kind), name = VALUES(name), price = VALUES(price), pv = VALUES(pv), binary_value = VALUES(binary_value), cycle = VALUES(cycle), min_amount = VALUES(min_amount), payouts_json = VALUES(payouts_json), sort_order = VALUES(sort_order), is_active = 1`,
      [programId, o.id, o.kind, o.name, o.price, o.pv, o.binaryValue ?? null, o.cycle ?? null, o.minAmount ?? null, JSON.stringify(o.payouts ?? {}), (i += 10)],
    );
  }
}

export async function saveProductsAction(ids: number[]): Promise<ActionResult> {
  const m = await mine();
  if ("error" in m) return fail(m.error);
  const { uid, program } = m;
  const pick = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))].slice(0, 100);
  await exec("UPDATE mlmbiz_products SET is_active = 0 WHERE program_id = ? AND source = 'own'", [program.id]);
  if (pick.length) {
    const rows = await query<{ id: number; price: string }>("SELECT id, price FROM product_list WHERE eb_vendor_id = ? AND delete_flag = 0 AND id IN (?)", [uid, pick]);
    for (const r of rows) {
      const price = toNumber(r.price);
      await exec(
        `INSERT INTO mlmbiz_products (program_id, product_id, source, sell_price, pv, moq) VALUES (?, ?, 'own', ?, ?, 1)
         ON DUPLICATE KEY UPDATE is_active = 1, sell_price = VALUES(sell_price), pv = VALUES(pv)`,
        [program.id, r.id, price, Math.round(price * Number(program.pv_ratio) * 100) / 100],
      );
    }
  }
  done();
  return ok("Products saved");
}

export async function ackComplianceAction(value: boolean): Promise<ActionResult> {
  const m = await mine();
  if ("error" in m) return fail(m.error);
  await exec("UPDATE mlmbiz_programs SET compliance_ack = ?, compliance_ack_at = IF(?, NOW(), NULL) WHERE id = ?", [value ? 1 : 0, value ? 1 : 0, m.program.id]);
  return ok("Saved");
}

/** Prices the saved plan on the server, stores the bill and returns its id for PayButton (purpose mlm_plan, refId = bill id). */
export async function createBillAction(): Promise<{ ok?: boolean; error?: string; billId?: number; total?: number }> {
  const m = await mine();
  if ("error" in m) return { ok: false, error: m.error };
  const { program } = m;
  const plan = parsePlan(program.plan_json);
  if (!plan || validatePlan(plan).length) return { ok: false, error: "Finish your plan first — pick a structure." };
  if (!program.compliance_ack) return { ok: false, error: "Tick the compliance checklist before you pay." };
  if (program.status === "live") return { ok: false, error: "Already live." };
  const q = quoteBill(plan, program.member_capacity, (program.features ?? "").split(",").filter(Boolean));
  await exec("UPDATE mlmbiz_bills SET status = 'cancelled' WHERE program_id = ? AND status = 'quote'", [program.id]);
  const r = await exec(
    "INSERT INTO mlmbiz_bills (program_id, eb_vendor_id, tier, line_items, raw_total, subtotal, gst_percent, gst, total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [program.id, program.eb_vendor_id, q.tier, JSON.stringify(q.lines), q.raw, q.subtotal, q.gstPercent, q.gst, q.total],
  );
  await exec("UPDATE mlmbiz_programs SET status = 'awaiting_payment', builder_step = 9 WHERE id = ?", [program.id]);
  done();
  return { ok: true, billId: r.insertId, total: q.total };
}

export async function offlinePaymentNoticeAction(): Promise<ActionResult> {
  const m = await mine();
  if ("error" in m) return fail(m.error);
  await exec("UPDATE mlmbiz_programs SET status = 'pending_review' WHERE id = ? AND status = 'awaiting_payment'", [m.program.id]);
  done();
  return ok("Noted");
}

// ── running the programme ──────────────────────────────────────────────────────────────────────────────────────────
const liveMine = async () => {
  const m = await mine();
  return "error" in m ? m : m.program.status === "live" || m.program.status === "paused" ? m : { error: "Your programme isn't live yet." };
};

export async function markOrderPaidAction(orderId: number): Promise<ActionResult> {
  const m = await liveMine();
  if ("error" in m) return fail(m.error);
  const r = await tx(async (q) => {
    const u = await q.x("UPDATE mlmbiz_orders SET payment_status = 'paid', paid_at = NOW() WHERE id = ? AND program_id = ? AND payment_status = 'pending'", [orderId, m.program.id]);
    if (!u.affectedRows) return { ok: false, message: "That order is already paid or not yours." };
    return processOrder(q, orderId);
  });
  done();
  return r.ok ? ok(r.message) : fail(r.message);
}

export async function setOrderStatusAction(orderId: number, status: string): Promise<ActionResult> {
  const m = await liveMine();
  if ("error" in m) return fail(m.error);
  if (!["packed", "shipped", "delivered"].includes(status)) return fail("Unknown status.");
  await exec("UPDATE mlmbiz_orders SET status = ? WHERE id = ? AND program_id = ? AND status <> 'cancelled'", [status, orderId, m.program.id]);
  done();
  return ok("Order updated");
}

export async function cancelOrderAction(orderId: number): Promise<ActionResult> {
  const m = await liveMine();
  if ("error" in m) return fail(m.error);
  const r = await exec("UPDATE mlmbiz_orders SET status = 'cancelled', payment_status = 'cancelled' WHERE id = ? AND program_id = ? AND payment_status = 'pending'", [orderId, m.program.id]);
  done();
  return r.affectedRows ? ok("Order cancelled") : fail("Paid orders have already paid their commission — talk to us to reverse one.");
}

export async function placeMemberBrandAction(memberId: number, parentId: number, side: "L" | "M" | "R" | null): Promise<ActionResult> {
  const m = await liveMine();
  if ("error" in m) return fail(m.error);
  const r = await tx((q) => placeMember(q, m.program.id, memberId, { parentId, side }, { anyParent: true })).catch((e: { code?: string }) => ({ ok: false, error: e.code === "ER_DUP_ENTRY" ? "That slot was just taken." : "Couldn't place that member." }));
  done();
  return r.ok ? ok("Placed in the team") : fail(r.error ?? "Couldn't place that member.");
}

export async function settleWithdrawalAction(id: number, status: "approved" | "paid" | "rejected", reference?: string): Promise<ActionResult> {
  const m = await liveMine();
  if ("error" in m) return fail(m.error);
  const msg = await tx(async (q) => {
    const w = (await q.q<{ member_id: number; amount: number; status: string }>("SELECT member_id, amount, status FROM mlmbiz_withdrawals WHERE id = ? AND program_id = ? FOR UPDATE", [id, m.program.id]))[0];
    if (!w) return "Withdrawal not found.";
    if (w.status === "paid" || w.status === "rejected") return `Already ${w.status}.`;
    await q.x("UPDATE mlmbiz_withdrawals SET status = ?, reference = COALESCE(?, reference), processed_at = NOW() WHERE id = ?", [status, reference?.slice(0, 100) || null, id]);
    if (status === "paid") await q.x("UPDATE mlmbiz_wallets SET withdrawn = withdrawn + ? WHERE member_id = ?", [w.amount, w.member_id]);
    if (status === "rejected") await post(q, { programId: m.program.id, memberId: w.member_id, kind: "withdrawal_refund", amount: Number(w.amount), key: `wdr:${id}`, noteMsg: M("led.withdrawal_refund", { id }) });
    return `Withdrawal #${id} ${status}.`;
  });
  done();
  return ok(msg);
}

export async function addProgramProductAction(productId: number, sellPrice?: number): Promise<ActionResult> {
  const m = await mine();
  if ("error" in m) return fail(m.error);
  const { uid, program } = m;
  const p = await one<{ id: number; price: string; moq: number | null; eb: number | null }>(
    "SELECT p.id, p.price, pc.moq, p.eb_vendor_id AS eb FROM product_list p LEFT JOIN sky_product_channels pc ON pc.product_id = p.id WHERE p.id = ? AND p.delete_flag = 0 AND p.status = 1 AND (p.eb_vendor_id = ? OR pc.channel = 'b2b')",
    [productId, uid],
  );
  if (!p) return fail("That product can't be added.");
  const price = sellPrice && sellPrice > 0 ? sellPrice : toNumber(p.price);
  const src = p.eb === uid ? "own" : "b2b";
  await exec(
    `INSERT INTO mlmbiz_products (program_id, product_id, source, sell_price, pv, moq) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE is_active = 1, sell_price = VALUES(sell_price), pv = VALUES(pv), moq = VALUES(moq)`,
    [program.id, p.id, src, price, Math.round(price * Number(program.pv_ratio) * 100) / 100, src === "b2b" ? Math.max(1, p.moq ?? 1) : 1],
  );
  done();
  return ok("Added to your repurchase list");
}

export async function removeProgramProductAction(id: number): Promise<ActionResult> {
  const m = await mine();
  if ("error" in m) return fail(m.error);
  await exec("UPDATE mlmbiz_products SET is_active = 0 WHERE id = ? AND program_id = ?", [id, m.program.id]);
  done();
  return ok("Removed");
}

export async function setProgramPausedAction(paused: boolean): Promise<ActionResult> {
  const m = await liveMine();
  if ("error" in m) return fail(m.error);
  await exec("UPDATE mlmbiz_programs SET status = ? WHERE id = ? AND status IN ('live','paused')", [paused ? "paused" : "live", m.program.id]);
  done();
  return ok(paused ? "Programme paused" : "Programme live again");
}

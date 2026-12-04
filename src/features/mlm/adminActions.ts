"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { requireRole } from "@/lib/session";
import type { ActionResult } from "@/features/admin/types";
import { adjustWallet, runOrderCommission, settleWithdrawal } from "./engine";
import { findMemberByCode } from "./queries";

// Staff actions for /admin/mlm.
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (m: string) => {
  revalidatePath("/admin/mlm");
  return res(true, m);
};

export async function settleWithdrawalAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requireRole("admin");
  const v = z.object({ id: z.coerce.number().int().positive(), status: z.enum(["approved", "paid", "rejected"]), reference: z.string().trim().max(100).optional(), note: z.string().trim().max(255).optional() }).safeParse({
    id: fd.get("id"),
    status: fd.get("status"),
    reference: fd.get("reference") ?? undefined,
    note: fd.get("note") ?? undefined,
  });
  if (!v.success) return res(false, "Check the withdrawal details.");
  if (v.data.status === "paid" && !v.data.reference) return res(false, "Add the UTR / transaction reference before marking it paid.");
  if (v.data.status === "rejected" && !v.data.note) return res(false, "Tell the member why it was rejected.");
  return done(await settleWithdrawal(v.data.id, v.data.status, s.uid, v.data.reference, v.data.note));
}

export async function reviewMlmProductAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const v = z.object({ id: z.coerce.number().int().positive(), approved: z.enum(["1", "0"]) }).safeParse({ id: fd.get("id"), approved: fd.get("approved") });
  if (!v.success) return res(false, "Choose approve or hide.");
  const r = await exec("UPDATE sky_product_channels SET approved = ? WHERE product_id = ? AND channel = 'mlm_special'", [Number(v.data.approved), v.data.id]);
  return r.affectedRows ? done(v.data.approved === "1" ? "Approved — it's live in the MLM shop." : "Hidden from the MLM shop.") : res(false, "Product not found.");
}

/** Staff confirm an MLM order (e.g. cash collected) — this is when commission is paid out for COD orders. */
export async function confirmMlmOrderAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requireRole("admin");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) return res(false, "Order not found.");
  const o = await one<{ status: number }>("SELECT o.status FROM order_list o JOIN mlm_orders mo ON mo.order_id = o.id WHERE o.id = ?", [id]);
  if (!o) return res(false, "Not an MLM order.");
  if (Number(o.status) === 5 || Number(o.status) === 6) return res(false, "Cancelled or returned orders don't earn commission.");
  await exec("UPDATE order_list SET payment_status = 'paid', status = GREATEST(status, 1) WHERE id = ?", [id]);
  await exec("INSERT INTO order_status_log (order_id, status, notes, created_by) VALUES (?, '1', 'Payment confirmed by Sky team', ?)", [id, s.uid]);
  const r = await runOrderCommission(id);
  return done(r.message);
}

export async function updateServiceStepAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const v = z.object({ id: z.coerce.number().int().positive(), step: z.string().trim().min(2).max(160), status: z.enum(["pending", "in_progress", "done", "cancelled"]), note: z.string().trim().max(255).optional() }).safeParse({
    id: fd.get("id"),
    step: fd.get("step"),
    status: fd.get("status"),
    note: fd.get("note") ?? undefined,
  });
  if (!v.success) return res(false, "Describe the step.");
  await exec("UPDATE mlm_service_tracking SET step = ?, status = ?, note = ? WHERE id = ?", [v.data.step, v.data.status, v.data.note || null, v.data.id]);
  return done("Service progress updated — the member sees it on their order.");
}

export async function adjustWalletAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requireRole("admin");
  const v = z.object({ code: z.string().trim().min(2), amount: z.coerce.number().refine((n) => n !== 0, "Amount can't be 0").refine((n) => Math.abs(n) <= 1_000_000), note: z.string().trim().min(4, "Explain the adjustment").max(255) }).safeParse({
    code: fd.get("code"),
    amount: fd.get("amount"),
    note: fd.get("note"),
  });
  if (!v.success) return res(false, v.error.issues[0]?.message ?? "Check the adjustment.");
  const m = await findMemberByCode(v.data.code);
  if (!m) return res(false, "No member with that ID.");
  await adjustWallet(m.id, Math.round(v.data.amount * 100) / 100, v.data.note, s.uid);
  return done(`Wallet of ${m.name} adjusted by ₹${v.data.amount}.`);
}

const PlanInput = z.object({
  label: z.string().trim().min(3).max(80),
  plan_type: z.enum(["binary", "unilevel", "matrix", "hybrid"]),
  daily_cap: z.string().trim().optional(),
  cap_rule: z.enum(["carry", "flush"]),
  placement: z.enum(["auto", "manual"]),
  example_left: z.coerce.number().min(1).max(10_000_000),
  example_right: z.coerce.number().min(1).max(10_000_000),
});

/** Plan rules (mlm_plan_settings). The commission engine calculates binary 1:1 matching; caps, direct/spill eligibility and placement apply immediately. */
export async function savePlanAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const v = PlanInput.safeParse({
    label: fd.get("label"), plan_type: fd.get("plan_type"), daily_cap: fd.get("daily_cap") ?? "", cap_rule: fd.get("cap_rule"), placement: fd.get("placement"),
    example_left: fd.get("example_left"), example_right: fd.get("example_right"),
  });
  if (!v.success) return res(false, "Check the plan fields.");
  if (v.data.plan_type !== "binary") return res(false, "Only the binary plan is calculated today — the other types are reserved.");
  const cap = v.data.daily_cap ? Number(v.data.daily_cap) : null;
  if (cap !== null && (!Number.isFinite(cap) || cap <= 0)) return res(false, "Daily cap must be a positive amount, or empty for no cap.");
  await exec(
    `UPDATE mlm_plan_settings SET label = ?, plan_type = ?, daily_cap = ?, cap_rule = ?, direct_eligible = ?, spill_eligible = ?, placement = ?, example_left = ?, example_right = ?
     WHERE plan_key = 'sky_binary'`,
    [v.data.label, v.data.plan_type, cap, v.data.cap_rule, fd.get("direct_eligible") ? 1 : 0, fd.get("spill_eligible") ? 1 : 0, v.data.placement, v.data.example_left, v.data.example_right],
  );
  revalidatePath("/network", "layout");
  return done("Plan rules saved — new commissions use them straight away.");
}

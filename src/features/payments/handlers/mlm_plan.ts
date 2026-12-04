import "server-only";
import { exec, one } from "@/lib/db";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { ensureRoot } from "@/features/mlmbiz/engine/persist";
import { cycleKeyNow, parsePlan } from "@/features/mlmbiz/engine/persist";
import { tx } from "@/features/mlmbiz/runtime";
import type { PaidPayment, Quote } from "../types";

// purpose "mlm_plan": refId = mlmbiz_bills.id. The price is the stored bill (computed on the server from the saved plan).
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  if (payer.role !== "entrepreneur") return null;
  const b = await one<{ subtotal: number; gst_percent: number; status: string; name: string }>(
    "SELECT b.subtotal, b.gst_percent, b.status, p.name FROM mlmbiz_bills b JOIN mlmbiz_programs p ON p.id = b.program_id WHERE b.id = ? AND b.eb_vendor_id = ?",
    [Number(refId), payer.id],
  );
  if (!b || b.status !== "quote") return null;
  return { amount: Number(b.subtotal), gstPercent: Number(b.gst_percent), description: `MLM business plan setup — ${b.name}` };
}

/** Payment confirmed (online, or staff marking an offline payment paid): bill paid, programme goes live. Safe to run twice. */
export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  if (payment.payer_role !== "entrepreneur") return;
  const b = await one<{ id: number; program_id: number; status: string }>("SELECT id, program_id, status FROM mlmbiz_bills WHERE id = ? AND eb_vendor_id = ?", [Number(refId), payment.payer_id]);
  if (!b || b.status === "paid") return;
  await exec("UPDATE mlmbiz_bills SET status = 'paid', payment_id = ?, paid_at = NOW() WHERE id = ? AND status <> 'paid'", [payment.id, b.id]);
  const me = await getEntrepreneur(payment.payer_id);
  const p = await one<{ plan_json: string | null }>("SELECT plan_json FROM mlmbiz_programs WHERE id = ?", [b.program_id]);
  const plan = parsePlan(p?.plan_json);
  await tx(async (q) => {
    await ensureRoot(q, b.program_id, { name: me?.business_name || me?.name || "Brand", email: me?.email || "brand@sky.local" });
    await q.x("UPDATE mlmbiz_programs SET status = 'live', live_at = COALESCE(live_at, NOW()), cycle_key = ?, cycle_started_at = COALESCE(cycle_started_at, NOW()) WHERE id = ? AND status IN ('draft','awaiting_payment','pending_review')", [cycleKeyNow(plan?.rules.cycle ?? "monthly"), b.program_id]);
  });
}

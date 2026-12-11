"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { cycleKeyNow, ensureRoot, parsePlan } from "./engine/persist";
import { tx } from "./runtime";
import { requirePermission } from "@/features/admin/access";

const STATUSES = ["draft", "awaiting_payment", "pending_review", "live", "paused", "closed"] as const;

/** Staff override: set a programme's status (going live creates the brand's root member and opens the first cycle). */
export async function setProgramStatusAction(id: number, status: string, note?: string): Promise<{ ok: boolean; message: string }> {
  await requirePermission("network", "edit");
  if (!(STATUSES as readonly string[]).includes(status)) return { ok: false, message: "Unknown status." };
  const p = await one<{ id: number; eb_vendor_id: number; plan_json: string | null }>("SELECT id, eb_vendor_id, plan_json FROM mlmbiz_programs WHERE id = ?", [id]);
  if (!p) return { ok: false, message: "Programme not found." };
  if (status === "live") {
    const plan = parsePlan(p.plan_json);
    if (!plan) return { ok: false, message: "This programme has no plan yet." };
    const me = await getEntrepreneur(p.eb_vendor_id);
    await tx(async (q) => {
      await ensureRoot(q, id, { name: me?.business_name || me?.name || "Brand", email: me?.email || "brand@sky.local" });
      await q.x("UPDATE mlmbiz_programs SET live_at = COALESCE(live_at, NOW()), cycle_key = COALESCE(cycle_key, ?), cycle_started_at = COALESCE(cycle_started_at, NOW()) WHERE id = ?", [cycleKeyNow(plan.rules.cycle), id]);
    });
  }
  await exec("UPDATE mlmbiz_programs SET status = ?, staff_note = COALESCE(?, staff_note) WHERE id = ?", [status, note?.slice(0, 480) || null, id]);
  revalidatePath("/admin/mlm-programs");
  revalidatePath("/engine/mlm");
  return { ok: true, message: `Programme #${id} is now ${status}.` };
}

/** Staff: mark a bill paid (offline payment received) or waived. A paid/waived bill on a pending programme switches it on. */
export async function settleBillAction(billId: number, kind: "paid" | "waived"): Promise<{ ok: boolean; message: string }> {
  await requirePermission("network", "edit");
  const b = await one<{ id: number; program_id: number; status: string }>("SELECT id, program_id, status FROM mlmbiz_bills WHERE id = ?", [billId]);
  if (!b) return { ok: false, message: "Bill not found." };
  if (b.status === "paid" || b.status === "waived") return { ok: true, message: "Already settled." };
  await exec("UPDATE mlmbiz_bills SET status = ?, paid_at = NOW(), staff_note = 'Settled by staff' WHERE id = ?", [kind, billId]);
  revalidatePath("/admin/mlm-programs");
  return setProgramStatusAction(b.program_id, "live", "Bill settled by staff");
}

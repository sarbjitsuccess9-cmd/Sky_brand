"use server";

// Thin wrapper (fork K): saves the payout settings the new first step asks for into columns that already exist on the programme.
import { z } from "zod";
import { exec } from "@/lib/db";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { engineUid, fail, ok, type ActionResult } from "@/features/engine/shared/context";
import { planAtLeast } from "@/features/home/planRank";
import { getProgram } from "../queries";

const schema = z.object({ minWithdraw: z.number().min(0).max(1_000_000), pvRatio: z.number().min(0.01).max(100) });

export async function savePayoutSettingsAction(raw: unknown): Promise<ActionResult> {
  const uid = await engineUid();
  const me = await getEntrepreneur(uid);
  if (!me || !planAtLeast(me.subscription_plan, "summit")) return fail("The MLM builder opens on the Summit plan.");
  const program = await getProgram(uid);
  if (!program) return fail("Start your programme first.");
  if (program.status === "live" || program.status === "paused" || program.status === "closed") return fail("This plan is live and locked.");
  const p = schema.safeParse(raw);
  if (!p.success) return fail("Those payout settings look wrong.");
  await exec("UPDATE mlmbiz_programs SET min_withdraw = ?, pv_ratio = ? WHERE id = ? AND eb_vendor_id = ?", [p.data.minWithdraw, p.data.pvRatio, program.id, uid]);
  return ok("Saved");
}

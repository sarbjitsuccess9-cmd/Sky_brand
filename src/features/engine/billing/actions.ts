"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
import { formatINR } from "@/lib/format";
import { field } from "@/lib/utils";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { activateFree, getSalePlan } from "./plan";

/** Ignite / Ascend: start the plan's free months right away (once per plan). Payment is due when they end. */
export async function startFreePlanAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const me = await getEntrepreneur(uid);
  const plan = await getSalePlan(field(fd, "plan_id"));
  if (!me || !plan) return fail("Choose one of the plans.");
  const r = await activateFree(me, plan);
  if (!r.ok) return fail(r.error ?? "Couldn't start the free months.");
  await exec("INSERT INTO eb_messages (user_id, sender, body) VALUES (?, 'team', ?)", [
    uid,
    `${plan.plan_name} is active — free until ${r.until}. Your first payment of ${formatINR(plan.plan_price * 1.18)} (incl. GST) is due then; pay any time from Plan & billing.`,
  ]);
  revalidatePath("/engine", "layout");
  return ok(`${plan.plan_name} is on — free until ${r.until}`);
}

/** Kept for older links: records a plan request for the team (used when no online payment is wanted). */
export async function requestPlanAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const plan = await one<{ plan_id: string; plan_name: string; plan_price: number }>(
    "SELECT plan_id, plan_name, plan_price FROM subscription_plans WHERE plan_id = ? AND plan_type = 'eb_vendor' AND is_active = 1",
    [field(fd, "plan_id")],
  );
  if (!plan) return fail("Choose one of the plans.");
  await exec("INSERT INTO eb_messages (user_id, sender, body) VALUES (?, 'user', ?)", [
    uid,
    `Plan change request: ${plan.plan_name} [${plan.plan_id}] (${Number(plan.plan_price) ? `${formatINR(plan.plan_price)}/month` : "custom"}) requested from Billing.${env.razorpay.keyId ? "" : " Please call me to activate it."}`,
  ]);
  revalidatePath("/engine", "layout");
  return ok(`${plan.plan_name} requested — our team will call you within one working day`);
}

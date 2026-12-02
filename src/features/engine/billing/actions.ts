"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
import { formatINR } from "@/lib/format";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";

/**
 * Plan change request. Online plan payments aren't wired yet (no Razorpay subscription flow), so the request is
 * recorded as a message to the Sky team, who call back and activate the plan from the admin panel.
 */
export async function requestPlanAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const plan = await one<{ plan_id: string; plan_name: string; plan_price: number; plan_duration_months: number; free_months: number | null; contact_only: number | null }>(
    `SELECT s.plan_id, s.plan_name, s.plan_price, s.plan_duration_months, d.free_months, d.contact_only
     FROM subscription_plans s LEFT JOIN sky_plan_details d ON d.plan_id = s.plan_id
     WHERE s.plan_id = ? AND s.plan_type = 'eb_vendor' AND s.is_active = 1`,
    [field(fd, "plan_id")],
  );
  if (!plan) return fail("Choose one of the plans.");
  const free = Number(plan.free_months ?? 0);
  const price = plan.contact_only
    ? "custom pricing"
    : Number(plan.plan_price)
      ? `${formatINR(plan.plan_price)}/${plan.plan_duration_months > 1 ? `${plan.plan_duration_months} months` : "month"}${free ? `, first ${free} month${free > 1 ? "s" : ""} free` : ""}`
      : "free";
  await exec("INSERT INTO eb_messages (user_id, sender, body) VALUES (?, 'user', ?)", [
    uid,
    `Plan change request: ${plan.plan_name} [${plan.plan_id}] (${price}) requested from Billing.${env.razorpay.keyId ? "" : " Please call me to activate it."}`,
  ]);
  revalidatePath("/engine", "layout");
  return ok(`${plan.plan_name} requested — our team will call you within one working day to activate it`);
}

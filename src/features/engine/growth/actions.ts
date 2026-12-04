"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { AD_PLATFORMS } from "./queries";

export async function createCampaignAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const name = field(fd, "name").slice(0, 255);
  const platform = (AD_PLATFORMS as readonly string[]).includes(field(fd, "platform")) ? field(fd, "platform") : null;
  const budget = toNumber(field(fd, "budget"));
  if (!name) return fail("Name your campaign so you can find it later.");
  if (!platform) return fail("Pick where the ads should run.");
  if (budget < 500) return fail("Set a budget of at least ₹500.");
  const start = /^\d{4}-\d{2}-\d{2}$/.test(field(fd, "start_date")) ? field(fd, "start_date") : null;
  const end = /^\d{4}-\d{2}-\d{2}$/.test(field(fd, "end_date")) ? field(fd, "end_date") : null;
  if (start && end && end < start) return fail("The end date must be after the start date.");
  const targeting = JSON.stringify({ audience: field(fd, "audience").slice(0, 300), cities: field(fd, "cities").split(",").map((c) => c.trim()).filter(Boolean).slice(0, 20) });
  await exec("INSERT INTO ad_campaigns (user_id, name, platform, type, budget, status, targeting, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [
    uid,
    name,
    platform,
    field(fd, "type").slice(0, 50) || null,
    budget,
    field(fd, "launch") === "1" ? "active" : "draft",
    targeting,
    start,
    end,
  ]);
  revalidatePath("/engine/growth");
  return ok(field(fd, "launch") === "1" ? "Campaign is live" : "Campaign saved as draft");
}

export async function setCampaignStatusAction(fd: FormData) {
  const uid = await engineUid();
  const status = field(fd, "status");
  if (!["active", "paused", "completed", "cancelled"].includes(status)) return;
  await exec("UPDATE ad_campaigns SET status = ? WHERE id = ? AND user_id = ?", [status, Number(field(fd, "id")), uid]);
  revalidatePath("/engine/growth");
}

export async function applyFundingAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const f = await one<{ id: number; plan_name: string; min_amount: number | null; max_amount: number | null; tenure_months: number | null }>(
    "SELECT id, plan_name, min_amount, max_amount, tenure_months FROM funding_options WHERE id = ? AND is_active = 1",
    [Number(field(fd, "funding_option_id"))],
  );
  if (!f) return fail("Choose a funding option.");
  const amount = toNumber(field(fd, "amount"));
  if (f.min_amount && amount < Number(f.min_amount)) return fail(`${f.plan_name} starts at ₹${Number(f.min_amount).toLocaleString("en-IN")}.`);
  if (f.max_amount && amount > Number(f.max_amount)) return fail(`${f.plan_name} goes up to ₹${Number(f.max_amount).toLocaleString("en-IN")}.`);
  const dup = await one("SELECT id FROM user_funding WHERE user_id = ? AND funding_option_id = ? AND status = 'pending'", [uid, f.id]);
  if (dup) return fail(`You already have a ${f.plan_name} application in review.`);
  const tenure = Math.round(toNumber(field(fd, "tenure"))) || f.tenure_months;
  await exec("INSERT INTO user_funding (user_id, funding_option_id, amount, tenure, status, notes) VALUES (?, ?, ?, ?, 'pending', ?)", [uid, f.id, amount, tenure, field(fd, "notes").slice(0, 1000) || null]);
  revalidatePath("/engine/growth");
  return ok(`${f.plan_name} application sent — our funding desk will call you`);
}

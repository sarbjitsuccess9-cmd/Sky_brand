import "server-only";
import { emitEvent } from "@/features/automation/emit"; // AU: user.registered
import { recordMembership } from "@/features/programs/queries";
import { randomBytes } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import { exec, one } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { freeTrialMonths, getSetting } from "@/lib/settings";
import { legacyPlanEnum } from "@/features/home/plans";

// Entrepreneur accounts = eb_vendor_list. New accounts start on a free trial
// (settings.trial_plan for settings.free_trial_months months — default Ignite for 2 months).

export type Entrepreneur = {
  id: number;
  user_id: string;
  name: string;
  email: string;
  mobile: string;
  password: string;
  google_id: string | null;
  profile_image: string | null;
  business_name: string | null;
  business_category: string | null;
  business_city: string | null;
  business_state: string | null;
  business_country: string | null;
  /** Current plan id — getEntrepreneur() fills this from sky_plan (new plans) and falls back to the legacy enum. */
  subscription_plan: string;
  sky_plan?: string | null;
  subscription_id: string | null;
  subscription_start_date: string | null;
  subscription_end_date: string | null;
  is_active: number;
  is_verified: number;
  profile_completion_percentage: number;
};

export async function findEntrepreneurByEmail(email: string) {
  return one<Entrepreneur>("SELECT * FROM eb_vendor_list WHERE email = ? LIMIT 1", [email.toLowerCase()]);
}
export async function findEntrepreneurByGoogle(googleId: string) {
  return one<Entrepreneur>("SELECT * FROM eb_vendor_list WHERE google_id = ? LIMIT 1", [googleId]);
}
export async function getEntrepreneur(id: number) {
  const row = await one<Entrepreneur>("SELECT * FROM eb_vendor_list WHERE id = ? LIMIT 1", [id]);
  if (row?.sky_plan) row.subscription_plan = row.sky_plan;
  return row;
}

export type NewEntrepreneur = {
  name: string;
  email: string;
  mobile?: string;
  password?: string | null; // plain text; omitted for Google-only accounts
  googleId?: string | null;
  profileImage?: string | null;
  businessName?: string | null;
};

/** Creates the account with a trial subscription and returns the new eb_vendor_list.id. */
export async function createEntrepreneur(input: NewEntrepreneur, conn?: PoolConnection): Promise<number> {
  const months = await freeTrialMonths();
  const plan = (await getSetting("trial_plan", "ignite")) || "ignite";
  const pass = await hashPassword(input.password || randomBytes(24).toString("hex"));
  const tmp = `TMP-${randomBytes(8).toString("hex")}`;
  const { insertId } = await exec(
    `INSERT INTO eb_vendor_list
       (user_id, password, name, mobile, email, google_id, profile_image, business_name,
        subscription_plan, sky_plan, subscription_id, subscription_start_date, subscription_end_date, is_active, registration_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), CURDATE() + INTERVAL ? MONTH, 1, NOW())`,
    [
      tmp,
      pass,
      input.name.trim(),
      (input.mobile ?? "").trim(),
      input.email.trim().toLowerCase(),
      input.googleId ?? null,
      input.profileImage ?? null,
      input.businessName ?? null,
      legacyPlanEnum(plan),
      plan,
      "TRIAL",
      months,
    ],
    conn,
  );
  await exec("UPDATE eb_vendor_list SET user_id = ?, subscription_id = ? WHERE id = ?", [`EBUS${insertId}`, `TRIAL-EBUS${insertId}`, insertId], conn);
  await recordMembership({ role: "entrepreneur", accountId: insertId, email: input.email, mobile: input.mobile }, conn);
  await emitEvent("user.registered", { userRole: "entrepreneur", userId: insertId, name: String(input.name).trim().split(" ")[0], source: input.googleId ? "google" : "email" }, { role: "entrepreneur", id: insertId });
  return insertId;
}

/** Days left on the current plan (negative = expired). */
export function planDaysLeft(e: Pick<Entrepreneur, "subscription_end_date">): number | null {
  if (!e.subscription_end_date) return null;
  const end = new Date(`${e.subscription_end_date}T23:59:59`);
  return Math.ceil((end.getTime() - Date.now()) / 86_400_000);
}

export function isOnTrial(e: Pick<Entrepreneur, "subscription_id">): boolean {
  return Boolean(e.subscription_id?.startsWith("TRIAL"));
}

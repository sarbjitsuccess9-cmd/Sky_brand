import "server-only";
import { randomBytes } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import { exec, one } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { freeTrialMonths, getSetting } from "@/lib/settings";

// Entrepreneur accounts = eb_vendor_list. New accounts start on a free trial
// (settings.trial_plan for settings.free_trial_months months — default Growth for 3 months).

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
  subscription_plan: "starter" | "growth" | "accelerator" | "enterprise";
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
  return one<Entrepreneur>("SELECT * FROM eb_vendor_list WHERE id = ? LIMIT 1", [id]);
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
  const plan = (await getSetting("trial_plan", "growth")) || "growth";
  const pass = await hashPassword(input.password || randomBytes(24).toString("hex"));
  const tmp = `TMP-${randomBytes(8).toString("hex")}`;
  const { insertId } = await exec(
    `INSERT INTO eb_vendor_list
       (user_id, password, name, mobile, email, google_id, profile_image, business_name,
        subscription_plan, subscription_id, subscription_start_date, subscription_end_date, is_active, registration_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), CURDATE() + INTERVAL ? MONTH, 1, NOW())`,
    [
      tmp,
      pass,
      input.name.trim(),
      (input.mobile ?? "").trim(),
      input.email.trim().toLowerCase(),
      input.googleId ?? null,
      input.profileImage ?? null,
      input.businessName ?? null,
      plan,
      "TRIAL",
      months,
    ],
    conn,
  );
  await exec("UPDATE eb_vendor_list SET user_id = ?, subscription_id = ? WHERE id = ?", [`EBUS${insertId}`, `TRIAL-EBUS${insertId}`, insertId], conn);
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

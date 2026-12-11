import "server-only";
import { emitEvent } from "@/features/automation/emit"; // AU: user.registered
import { recordMembership } from "@/features/programs/queries";
import { randomBytes } from "node:crypto";
import { exec, one } from "@/lib/db";
import { hashPassword } from "@/lib/password";

// B2C retail sellers = b_vendor_list (PHP vendor_retail/). user_id codes look like BVEN12.

export const RETAIL_BUSINESS_TYPES = ["manufacturer", "wholesaler", "distributor", "retailer", "importer", "exporter", "other"] as const;
export type RetailBusinessType = (typeof RETAIL_BUSINESS_TYPES)[number];

export type Retailer = {
  id: number;
  user_id: string;
  name: string;
  mobile: string;
  email: string;
  profile_image: string | null;
  company_name: string | null;
  company_city: string | null;
  company_state: string | null;
  business_type: RetailBusinessType | null;
  business_category: string | null;
  gst_number: string | null;
  subscription_type: string | null;
  is_verified: number;
  is_active: number;
  google_id: string | null;
  registration_date: string;
};

export async function getRetailer(id: number) {
  return one<Retailer>("SELECT * FROM b_vendor_list WHERE id = ? LIMIT 1", [id]);
}

export async function retailerEmailTaken(email: string) {
  return Boolean(await one("SELECT id FROM b_vendor_list WHERE email = ? LIMIT 1", [email]));
}

export type NewRetailer = {
  name: string;
  email: string;
  mobile?: string;
  password?: string | null;
  companyName?: string | null;
  businessType?: RetailBusinessType | null;
  city?: string | null;
  googleId?: string | null;
  avatar?: string | null;
};

export async function createRetailer(input: NewRetailer): Promise<number> {
  const pass = await hashPassword(input.password || randomBytes(24).toString("hex"));
  const { insertId } = await exec(
    `INSERT INTO b_vendor_list
       (user_id, password, name, mobile, email, profile_image, company_name, company_city, business_type, google_id, is_active, registration_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
    [
      `TMP-${randomBytes(8).toString("hex")}`,
      pass,
      input.name.trim(),
      (input.mobile ?? "").trim(),
      input.email.trim().toLowerCase(),
      input.avatar ?? null,
      input.companyName?.trim() || null,
      input.city?.trim() || null,
      input.businessType ?? "retailer",
      input.googleId ?? null,
    ],
  );
  await exec("UPDATE b_vendor_list SET user_id = ? WHERE id = ?", [`BVEN${insertId}`, insertId]);
  await recordMembership({ role: "retailer", accountId: insertId, email: input.email, mobile: input.mobile });
  await emitEvent("user.registered", { userRole: "retailer", userId: insertId, name: String(input.name).trim().split(" ")[0], source: input.googleId ? "google" : "email" }, { role: "retailer", id: insertId });
  return insertId;
}

import "server-only";
import { emitEvent } from "@/features/automation/emit"; // AU: user.registered
import { recordMembership } from "@/features/programs/queries";
import { randomBytes } from "node:crypto";
import { exec, one } from "@/lib/db";
import { hashPassword } from "@/lib/password";

// Franchise owners = f_distributor_list (PHP franchise/). New applications start with approval_status = 'pending';
// Sky staff approve them (franchisee_id / franchisee_code / agreement are filled in by the PHP admin).

export type Franchise = {
  id: number;
  user_id: string;
  franchisee_id: string | null;
  franchisee_code: string | null;
  name: string;
  mobile: string;
  alternate_mobile: string | null;
  email: string;
  profile_image: string | null;
  franchise_name: string;
  franchise_type: string | null;
  franchise_category: string | null;
  franchise_territory: string | null;
  gst_number: string | null;
  pan_number: string | null;
  aadhaar_number: string | null;
  franchise_agreement_number: string | null;
  agreement_valid_from: string | null;
  agreement_valid_until: string | null;
  initial_investment: number | null;
  royalty_percentage: number | null;
  minimum_monthly_target: number | null;
  security_deposit: number | null;
  territory_pincodes: string | null;
  territory_cities: string | null;
  territory_states: string | null;
  outlet_type: string | null;
  outlet_area_sqft: number | null;
  outlet_address: string;
  outlet_city: string;
  outlet_state: string;
  outlet_pincode: string;
  outlet_timings: string | null;
  staff_count: number | null;
  manager_name: string | null;
  manager_contact: string | null;
  credit_limit: number | null;
  outstanding_balance: number | null;
  subscription_plan: string | null;
  subscription_end: string | null;
  business_license_number: string | null;
  shop_establishment_license: string | null;
  fssai_license_number: string | null;
  trade_license_number: string | null;
  fire_safety_certificate: string | null;
  is_verified: number;
  is_operational: number;
  is_active: number;
  approval_status: "pending" | "approved" | "rejected" | "suspended";
  rejection_reason: string | null;
  registration_date: string;
  google_id: string | null;
};

export async function getFranchise(id: number) {
  return one<Franchise>("SELECT * FROM f_distributor_list WHERE id = ? LIMIT 1", [id]);
}

export async function franchiseEmailTaken(email: string) {
  return Boolean(await one("SELECT id FROM f_distributor_list WHERE email = ? LIMIT 1", [email]));
}

export type NewFranchise = {
  name: string;
  email: string;
  mobile?: string;
  password?: string | null;
  franchiseName?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  address?: string | null;
  googleId?: string | null;
  avatar?: string | null;
};

export async function createFranchise(input: NewFranchise): Promise<number> {
  const pass = await hashPassword(input.password || randomBytes(24).toString("hex"));
  const { insertId } = await exec(
    `INSERT INTO f_distributor_list
       (user_id, password, name, mobile, email, profile_image, franchise_name,
        outlet_address, outlet_city, outlet_state, outlet_pincode, google_id, is_active, approval_status, registration_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending', NOW())`,
    [
      `TMP-${randomBytes(8).toString("hex")}`,
      pass,
      input.name.trim(),
      (input.mobile ?? "").trim(),
      input.email.trim().toLowerCase(),
      input.avatar ?? null,
      (input.franchiseName || `${input.name.trim()} franchise`).trim(),
      (input.address ?? "").trim(),
      (input.city ?? "").trim(),
      (input.state ?? "").trim(),
      (input.pincode ?? "").trim(),
      input.googleId ?? null,
    ],
  );
  await exec("UPDATE f_distributor_list SET user_id = ? WHERE id = ?", [`FRAN${insertId}`, insertId]);
  await recordMembership({ role: "franchise", accountId: insertId, email: input.email, mobile: input.mobile });
  await emitEvent("user.registered", { userRole: "franchise", userId: insertId, name: String(input.name).trim().split(" ")[0], source: input.googleId ? "google" : "email" }, { role: "franchise", id: insertId });
  return insertId;
}

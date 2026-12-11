import "server-only";
import { emitEvent } from "@/features/automation/emit"; // AU: user.registered
import { recordMembership } from "@/features/programs/queries";
import { randomBytes } from "node:crypto";
import { exec, one } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { ensureNode } from "@/features/mlm/engine";

// MLM network members = m_vendor_list (PHP distributor/). user_id is the member ID people share as a referral code
// (looks like MNET25). The PHP counters (left_id / right_id / available_balance …) are left alone; the new app's
// binary tree, legs and wallet live in the mlm_* tables (src/features/mlm, docs/modules/mlm.md).

export type NetworkMember = {
  id: number;
  user_id: string;
  name: string;
  mobile: string;
  email: string | null;
  profile_image: string | null;
  sponsor_id: string | null;
  parent_id: string | null;
  position_id: "left" | "right" | "root" | null;
  mlm_level: number;
  total_left_count: number;
  total_right_count: number;
  total_team_count: number;
  direct_referrals: number;
  total_earnings: number;
  available_balance: number;
  withdrawn_amount: number;
  rank_name: string | null;
  achievement_date: string | null;
  pan_number: string | null;
  aadhaar_number: string | null;
  bank_account_number: string | null;
  upi_id: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  is_kyc_verified: number;
  is_active: number;
  is_blocked: number;
  block_reason: string | null;
  registration_date: string;
  google_id: string | null;
};

export async function getNetworkMember(id: number) {
  return one<NetworkMember>("SELECT * FROM m_vendor_list WHERE id = ? LIMIT 1", [id]);
}

export async function findSponsor(code: string) {
  return one<{ id: number; user_id: string; name: string }>(
    "SELECT id, user_id, name FROM m_vendor_list WHERE user_id = ? AND is_active = 1 AND is_blocked = 0 LIMIT 1",
    [code.trim()],
  );
}

export async function networkEmailTaken(email: string) {
  return Boolean(await one("SELECT id FROM m_vendor_list WHERE email = ? LIMIT 1", [email]));
}

export type NewNetworkMember = {
  name: string;
  email: string;
  mobile?: string;
  password?: string | null;
  sponsorCode?: string | null; // must already be validated with findSponsor
  position?: "left" | "right";
  city?: string | null;
  googleId?: string | null;
  avatar?: string | null;
};

export async function createNetworkMember(input: NewNetworkMember): Promise<number> {
  const pass = await hashPassword(input.password || randomBytes(24).toString("hex"));
  const { insertId } = await exec(
    `INSERT INTO m_vendor_list
       (user_id, password, name, mobile, email, profile_image, sponsor_id, position_id, city, google_id, is_active, registration_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
    [
      `TMP-${randomBytes(8).toString("hex")}`,
      pass,
      input.name.trim(),
      (input.mobile ?? "").trim(),
      input.email.trim().toLowerCase(),
      input.avatar ?? null,
      input.sponsorCode?.trim() || null,
      input.position ?? "left",
      input.city?.trim() || null,
      input.googleId ?? null,
    ],
  );
  await exec("UPDATE m_vendor_list SET user_id = ? WHERE id = ?", [`MNET${insertId}`, insertId]);
  // Place them in the binary tree under their sponsor (outermost free slot on the chosen side).
  try {
    await ensureNode(insertId, undefined, 0, { deferIfManual: true });
  } catch (e) {
    console.error("[mlm] placement failed for member", insertId, e); // signup still succeeds; ensureNode retries on first visit
  }
  await recordMembership({ role: "network", accountId: insertId, email: input.email, mobile: input.mobile });
  await emitEvent("user.registered", { userRole: "network", userId: insertId, name: String(input.name).trim().split(" ")[0], source: input.googleId ? "google" : "email" }, { role: "network", id: insertId });
  return insertId;
}

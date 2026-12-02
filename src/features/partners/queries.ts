import "server-only";
import { query } from "@/lib/db";

export type Referral = { id: number; user_id: string; name: string; city: string | null; position_id: string | null; is_active: number; registration_date: string };

/** People who joined with this member's ID as sponsor (m_vendor_list.sponsor_id = member user_id). */
export async function directReferrals(memberCode: string, limit = 8) {
  return query<Referral>(
    `SELECT id, user_id, name, city, position_id, is_active, registration_date
       FROM m_vendor_list WHERE sponsor_id = ? ORDER BY registration_date DESC LIMIT ?`,
    [memberCode, limit],
  );
}

export async function directReferralCount(memberCode: string) {
  const rows = await query<{ n: number }>("SELECT COUNT(*) AS n FROM m_vendor_list WHERE sponsor_id = ?", [memberCode]);
  return Number(rows[0]?.n ?? 0);
}

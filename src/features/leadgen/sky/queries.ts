import "server-only";
import { exec, one, query } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import type { Member } from "../member";

// Member side of admin-generated leads. Every query is filtered by the signed-in member (member_role, member_id).
// Privacy: before a claim only the FIRST name, need, city and budget are selected — phone, e-mail, full name and admin notes are never read here.
export type SkyOffer = {
  id: number;
  state: "offered" | "claimed" | "declined" | "expired" | "withdrawn";
  kind: "open" | "assigned";
  offered_at: string;
  expires_at: string | null;
  lead_code: string;
  first_name: string;
  need_text: string | null;
  category: string | null;
  city: string | null;
  lead_state: string | null;
  budget: string | null;
  brief: string | null;
  batch_title: string;
  contact_policy: "on_claim" | "masked";
  max_claims: number;
  claims_count: number;
  lead_status: string;
  has_phone: number;
  has_email: number;
  member_lead_id: number | null;
  intro_requested_at: string | null;
  // only when claimed (from the member's own pipeline row; masked by policy at claim time)
  name: string | null;
  phone: string | null;
  email: string | null;
  pipeline_status: "new" | "contacted" | "qualified" | "won" | "lost" | null;
  notes: string | null;
};

export async function skyLeadsEnabled(): Promise<boolean> {
  return flag("leadgen_admin_leads", true);
}

export async function skyOffers(m: Member): Promise<SkyOffer[]> {
  return query<SkyOffer>(
    `SELECT o.id, o.state, o.kind, o.offered_at, o.expires_at, l.code AS lead_code, SUBSTRING_INDEX(TRIM(l.full_name), ' ', 1) AS first_name, l.need_text, l.category, l.city, l.state AS lead_state,
            l.budget, l.brief, b.title AS batch_title, b.contact_policy, l.max_claims, l.claims_count, l.status AS lead_status,
            (l.phone IS NOT NULL) AS has_phone, (l.email IS NOT NULL) AS has_email, o.member_lead_id, o.intro_requested_at,
            IF(o.state = 'claimed', g.name, NULL) AS name, IF(o.state = 'claimed', g.phone, NULL) AS phone, IF(o.state = 'claimed', g.email, NULL) AS email,
            IF(o.state = 'claimed', g.status, NULL) AS pipeline_status, IF(o.state = 'claimed', g.notes, NULL) AS notes
     FROM sky_lg_offers o
     JOIN sky_lg_leads l ON l.id = o.lead_id
     JOIN sky_lg_batches b ON b.id = o.batch_id
     LEFT JOIN leadgen_leads g ON g.id = o.member_lead_id AND g.user_role = o.member_role AND g.user_id = o.member_id
     WHERE o.member_role = ? AND o.member_id = ? AND (o.state IN ('offered','claimed') OR o.offered_at >= NOW() - INTERVAL 14 DAY)
     ORDER BY (o.state = 'offered') DESC, o.id DESC LIMIT 200`,
    [m.role, m.id],
  );
}

/** Waiting leads, for the tab badge. */
export async function skyWaiting(m: Member): Promise<number> {
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sky_lg_offers o JOIN sky_lg_leads l ON l.id = o.lead_id
     WHERE o.member_role = ? AND o.member_id = ? AND o.state = 'offered' AND l.status = 'open' AND (o.expires_at IS NULL OR o.expires_at > NOW())`,
    [m.role, m.id],
  );
  return Number(r?.n) || 0;
}

export async function markSeen(m: Member): Promise<void> {
  await exec("UPDATE sky_lg_offers SET seen_at = NOW() WHERE member_role = ? AND member_id = ? AND state = 'offered' AND seen_at IS NULL", [m.role, m.id]).catch(() => undefined);
}

export type SkyStats = { received: number; claimed: number; won: number };
export async function skyStats(m: Member): Promise<SkyStats> {
  const r = await one<{ received: number; claimed: number; won: number }>(
    "SELECT COUNT(*) AS received, SUM(state = 'claimed') AS claimed, SUM(converted_at IS NOT NULL) AS won FROM sky_lg_offers WHERE member_role = ? AND member_id = ?",
    [m.role, m.id],
  );
  return { received: Number(r?.received) || 0, claimed: Number(r?.claimed) || 0, won: Number(r?.won) || 0 };
}

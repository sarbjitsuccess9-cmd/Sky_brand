import "server-only";
import { query } from "@/lib/db";
import type { Member } from "./member";

// Every query is filtered by (user_role, user_id) of the signed-in member.

export type Platform = {
  slug: string;
  name: string;
  kind: string;
  domains: string;
  color: string | null;
  blurb: string | null;
  status: "connected" | "setup_requested" | "none";
  store_url: string | null;
  connected_at: string | null;
};

/** Selling platforms + this member's connection. Entrepreneurs' older connections (user_marketplace) count as connected too. */
export async function listPlatforms(m: Member): Promise<Platform[]> {
  const legacy = m.role === "entrepreneur";
  return query<Platform>(
    `SELECT p.slug, p.name, p.kind, p.domains, p.color, p.blurb,
            CASE WHEN c.status IN ('connected','setup_requested') THEN c.status
                 ${legacy ? "WHEN um.is_connected = 1 AND c.id IS NULL THEN 'connected'" : ""}
                 ELSE 'none' END AS status,
            ${legacy ? "COALESCE(c.store_url, um.store_url)" : "c.store_url"} AS store_url,
            ${legacy ? "COALESCE(c.connected_at, um.connected_at)" : "c.connected_at"} AS connected_at
     FROM sky_platforms p
     LEFT JOIN sky_platform_connections c ON c.platform = p.slug AND c.user_role = ? AND c.user_id = ?
     ${legacy ? "LEFT JOIN marketplace_integrations mi ON mi.code = p.legacy_code LEFT JOIN user_marketplace um ON um.marketplace_id = mi.id AND um.user_id = ?" : ""}
     WHERE p.is_active = 1 AND p.kind <> 'ads'
     ORDER BY (CASE WHEN c.status = 'connected' ${legacy ? "OR um.is_connected = 1" : ""} THEN 0 ELSE 1 END), p.sort_order`,
    legacy ? [m.role, m.id, m.id] : [m.role, m.id],
  );
}

export type AdAccount = {
  id: number;
  platform: string;
  account_ref: string | null;
  has_profile: number;
  status: "linked" | "setup_requested" | "setup_paid" | "active";
  request_id: number | null;
  req_payment: string | null;
};
export type AdDay = { stat_date: string; impressions: number; reach: number; clicks: number; spend: number; conversions: number; sales: number };

export async function listAdAccounts(m: Member): Promise<AdAccount[]> {
  return query<AdAccount>(
    `SELECT a.id, a.platform, a.account_ref, a.has_profile, a.status, a.request_id, r.payment_status AS req_payment
     FROM ad_platform_accounts a LEFT JOIN sky_service_requests r ON r.id = a.request_id
     WHERE a.user_role = ? AND a.user_id = ?`,
    [m.role, m.id],
  );
}

/** Daily rows for the last `days` days, per account id (ownership checked in SQL). */
export async function adHistory(m: Member, days = 30): Promise<Record<number, AdDay[]>> {
  const rows = await query<AdDay & { account_id: number }>(
    `SELECT s.account_id, DATE_FORMAT(s.stat_date, '%Y-%m-%d') AS stat_date, s.impressions, s.reach, s.clicks, s.spend, s.conversions, s.sales
     FROM ad_platform_stats s JOIN ad_platform_accounts a ON a.id = s.account_id
     WHERE a.user_role = ? AND a.user_id = ? AND s.stat_date >= CURDATE() - INTERVAL ? DAY
     ORDER BY s.stat_date`,
    [m.role, m.id, days],
  );
  const out: Record<number, AdDay[]> = {};
  for (const r of rows) (out[r.account_id] ??= []).push({ ...r, impressions: +r.impressions, reach: +r.reach, clicks: +r.clicks, spend: +r.spend, conversions: +r.conversions, sales: +r.sales });
  return out;
}

export type Lead = { id: number; platform: string; campaign: string | null; name: string; phone: string | null; email: string | null; city: string | null; interest: string | null; status: "new" | "contacted" | "qualified" | "won" | "lost"; notes: string | null; created_at: string };
export async function listLeads(m: Member, limit = 300): Promise<Lead[]> {
  return query<Lead>(
    "SELECT id, platform, campaign, name, phone, email, city, interest, status, notes, created_at FROM leadgen_leads WHERE user_role = ? AND user_id = ? ORDER BY created_at DESC LIMIT ?",
    [m.role, m.id, limit],
  );
}

export type PlatformSummary = { platform: string; leads: number; won: number; impressions: number; clicks: number; spend: number };
/** Last-30-day impressions (from the ad tracker) and leads per source platform. */
export async function impressionSummary(m: Member): Promise<PlatformSummary[]> {
  const leads = await query<{ platform: string; leads: number; won: number }>(
    "SELECT platform, COUNT(*) AS leads, SUM(status = 'won') AS won FROM leadgen_leads WHERE user_role = ? AND user_id = ? GROUP BY platform",
    [m.role, m.id],
  );
  const ads = await query<{ platform: string; impressions: number; clicks: number; spend: number }>(
    `SELECT a.platform, SUM(s.impressions) AS impressions, SUM(s.clicks) AS clicks, SUM(s.spend) AS spend
     FROM ad_platform_stats s JOIN ad_platform_accounts a ON a.id = s.account_id
     WHERE a.user_role = ? AND a.user_id = ? AND s.stat_date >= CURDATE() - INTERVAL 30 DAY GROUP BY a.platform`,
    [m.role, m.id],
  );
  // Lead sources use short names (instagram, facebook, whatsapp → meta; youtube, google → google_ads).
  const group = (p: string) => (["instagram", "facebook", "whatsapp", "meta"].includes(p) ? "meta" : ["youtube", "google", "google_ads"].includes(p) ? "google_ads" : p === "amazon" ? "amazon_ads" : p);
  const map = new Map<string, PlatformSummary>();
  const get = (p: string) => map.get(p) ?? (map.set(p, { platform: p, leads: 0, won: 0, impressions: 0, clicks: 0, spend: 0 }), map.get(p)!);
  for (const l of leads) {
    const s = get(group(l.platform));
    s.leads += +l.leads;
    s.won += +l.won;
  }
  for (const a of ads) {
    const s = get(a.platform);
    s.impressions += +a.impressions;
    s.clicks += +a.clicks;
    s.spend += +a.spend;
  }
  return [...map.values()];
}

export type Pack = { id: number; slug: string; name: string; impressions: number; est_leads: number; price: number; per_lead: number | null; is_featured: number };
export async function listPacks(): Promise<Pack[]> {
  return query<Pack>("SELECT id, slug, name, impressions, est_leads, price, per_lead, is_featured FROM leadgen_packs WHERE is_active = 1 ORDER BY sort_order");
}
export type PackOrder = { id: number; name: string; impressions: number; amount: number; status: string; created_at: string };
export async function myPackOrders(m: Member): Promise<PackOrder[]> {
  return query<PackOrder>(
    `SELECT o.id, p.name, o.impressions, o.amount, o.status, o.created_at
     FROM leadgen_pack_orders o JOIN leadgen_packs p ON p.id = o.pack_id WHERE o.user_role = ? AND o.user_id = ? ORDER BY o.id DESC LIMIT 10`,
    [m.role, m.id],
  );
}

export type Domain = { id: number; fqdn: string; type: "sky" | "own"; status: string };
export async function myDomains(m: Member): Promise<Domain[]> {
  return query<Domain>("SELECT id, fqdn, type, status FROM sky_domains WHERE owner_role = ? AND owner_id = ? AND status <> 'released' ORDER BY id DESC", [m.role, m.id]);
}

export type ServiceRequest = { id: number; kind: string; subject: string | null; free_by_plan: number; price: number | null; payment_status: string; status: string; assigned_agent: string | null; staff_notes: string | null; rated: number; created_at: string };
export async function myRequests(m: Member): Promise<ServiceRequest[]> {
  return query<ServiceRequest>(
    `SELECT id, kind, subject, free_by_plan, price, payment_status, status, assigned_agent, staff_notes, rated, created_at
     FROM sky_service_requests WHERE requester_role = ? AND requester_id = ? ORDER BY id DESC LIMIT 20`,
    [m.role, m.id],
  );
}

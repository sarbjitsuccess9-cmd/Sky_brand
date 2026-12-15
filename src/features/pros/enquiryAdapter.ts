import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { redactContacts } from "@/features/privacy/redact";
import * as engine from "@/features/enquiries";
import { getAccount } from "@/features/accounts/registry";
import type { PublicRole } from "@/features/auth/userTypes";
import { notifyTemplate } from "@/features/notifications/notify";
import { effectivePlan, getPro, getType, listPlans, parseJson, stagesOf } from "./queries";

/**
 * ADAPTER between the partner network and LD's enquiry engine (src/features/enquiries · sky_enquiries / _offers / _picks / _quota / _partners).
 *
 * Writes go through LD's public API: createEnquiry (anonymise + CRM lead + auto-offer), pick, release, decline. This file adds what is specific to
 * professionals: the partner row (who may be offered what), monthly credits that follow the plan, the privacy-safe offer cards, and the case that opens
 * on a pick. Cases are created by `syncPickedCases`, which also catches enquiries that STAFF assigned from the enquiry desk (no hook needed).
 *
 * PRIVACY: a professional only ever receives first name + need + city/state + budget band + urgency. full_name / phone / email / details never leave
 * this file — the SELECTs below name their columns on purpose.
 */
const ROLE = "pro";
const period = () => new Date().toISOString().slice(0, 7);

export type OfferCard = {
  enquiry_id: number; code: string; category: string; category_label: string; need_text: string; first_name: string; city: string | null; state: string | null;
  budget_band: string | null; urgency: string | null; credits: number; offered_at: string; expires_at: string | null; state_of_offer: string; direct: boolean;
};

/* ── Partner row the engine reads to decide who may see an enquiry ───────────────────── */
export async function upsertPartner(proId: number): Promise<void> {
  const p = await getPro(proId);
  if (!p) return;
  const plan = await effectivePlan(p);
  const lc = (s: string | null) => (s ?? "").trim().toLowerCase();
  const active = p.status === "verified" && p.accepting === 1 ? 1 : 0;
  await exec(
    `INSERT INTO sky_enquiry_partners (partner_role, partner_id, display_name, partner_type, categories, states, cities, plan_key, rating, max_open, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), partner_type = VALUES(partner_type), categories = VALUES(categories), states = VALUES(states),
       cities = VALUES(cities), plan_key = VALUES(plan_key), rating = VALUES(rating), max_open = VALUES(max_open), is_active = VALUES(is_active)`,
    [ROLE, p.id, (p.business_name || p.name).slice(0, 120), p.type_key, p.categories, p.service_area === "india" ? "" : lc(p.state), p.service_area === "city" ? lc(p.city) : "", plan?.plan_key ?? "free", p.rating, Math.min(p.max_open, plan?.max_open ?? p.max_open), active],
  );
}

/** Mirror plan limits into the engine's quota table (called when staff save a plan). */
export async function syncPlanQuota(): Promise<void> {
  for (const pl of await listPlans(false)) {
    await exec(
      `INSERT INTO sky_enquiry_plan_quota (plan_key, label, monthly_picks, priority, sort_order) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE label = VALUES(label), monthly_picks = VALUES(monthly_picks), priority = VALUES(priority), sort_order = VALUES(sort_order)`,
      [pl.plan_key, pl.label, pl.monthly_picks, pl.priority, pl.sort_order],
    );
  }
}

/* ── Credits ─────────────────────────────────────────────────────────────────────────── */
export type Credits = { quota: number; extra: number; used: number; left: number; period: string };

/** This month's row for a professional: plan quota + extra credits (bought or gifted; unused extras carry into the next month). */
export async function creditsFor(proId: number, conn?: PoolConnection): Promise<Credits> {
  const p = await getPro(proId);
  const plan = p ? await effectivePlan(p) : null;
  const quota = plan?.monthly_picks ?? 0;
  const per = period();
  const prev = await one<{ quota: number; extra: number; used: number }>("SELECT quota, extra, used FROM sky_enquiry_quota WHERE partner_role = ? AND partner_id = ? AND period < ? ORDER BY period DESC LIMIT 1", [ROLE, proId, per], conn);
  const carry = prev ? Math.max(0, prev.extra - Math.max(0, prev.used - prev.quota)) : 0;
  await exec(
    "INSERT IGNORE INTO sky_enquiry_quota (partner_role, partner_id, period, quota, extra, used) VALUES (?, ?, ?, ?, ?, 0)",
    [ROLE, proId, per, quota, carry],
    conn,
  );
  await exec("UPDATE sky_enquiry_quota SET quota = ? WHERE partner_role = ? AND partner_id = ? AND period = ?", [quota, ROLE, proId, per], conn); // plan changed mid-month
  const q = (await one<{ quota: number; extra: number; used: number }>("SELECT quota, extra, used FROM sky_enquiry_quota WHERE partner_role = ? AND partner_id = ? AND period = ?", [ROLE, proId, per], conn))!;
  return { quota: q.quota, extra: q.extra, used: q.used, left: Math.max(0, q.quota + q.extra - q.used), period: per };
}
export async function addExtraCredits(proId: number, credits: number): Promise<void> {
  await creditsFor(proId);
  await exec("UPDATE sky_enquiry_quota SET extra = GREATEST(0, extra + ?) WHERE partner_role = ? AND partner_id = ? AND period = ?", [credits, ROLE, proId, period()]);
}

/* ── Offers ──────────────────────────────────────────────────────────────────────────── */
const CARD_SQL = `SELECT e.id AS enquiry_id, e.code, e.category, COALESCE(c.label, e.category) AS category_label, e.need_text, e.first_name, e.city, e.state,
    e.budget_band, e.urgency, COALESCE(c.pick_credits, 1) AS credits, o.offered_at, o.expires_at, o.state AS state_of_offer, (e.direct_role = 'pro') AS direct
  FROM sky_enquiry_offers o JOIN sky_enquiries e ON e.id = o.enquiry_id LEFT JOIN sky_enquiry_categories c ON c.cat_key = e.category`;

/** Open enquiries offered to this professional (nothing else is visible to them). */
export async function listOffers(proId: number, limit = 50): Promise<OfferCard[]> {
  return query<OfferCard>(
    `${CARD_SQL} WHERE o.partner_role = ? AND o.partner_id = ? AND o.state IN ('offered','viewed') AND e.status = 'open' AND e.picks_count < e.max_picks
       AND (o.expires_at IS NULL OR o.expires_at > NOW()) ORDER BY o.score DESC, o.offered_at DESC LIMIT ?`,
    [ROLE, proId, limit],
  ).then((r) => r.map((x) => ({ ...x, direct: Boolean(x.direct), need_text: redactContacts(x.need_text).text })));
}
export async function getOffer(proId: number, enquiryId: number): Promise<OfferCard | null> {
  const r = await one<OfferCard>(`${CARD_SQL} WHERE o.partner_role = ? AND o.partner_id = ? AND e.id = ?`, [ROLE, proId, enquiryId]);
  if (!r) return null;
  await exec("UPDATE sky_enquiry_offers SET state = 'viewed', viewed_at = COALESCE(viewed_at, NOW()) WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state = 'offered'", [enquiryId, ROLE, proId]);
  return { ...r, direct: Boolean(r.direct), need_text: redactContacts(r.need_text).text };
}
export async function countOffers(proId: number): Promise<number> {
  return (await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sky_enquiry_offers o JOIN sky_enquiries e ON e.id = o.enquiry_id
     WHERE o.partner_role = ? AND o.partner_id = ? AND o.state IN ('offered','viewed') AND e.status = 'open' AND (o.expires_at IS NULL OR o.expires_at > NOW())`, [ROLE, proId]))?.n ?? 0;
}

export async function declineOffer(proId: number, enquiryId: number): Promise<void> {
  await engine.decline({ role: ROLE, id: proId }, enquiryId);
}

/** Create an anonymised enquiry (profile-card "Ask this professional" and staff-approved referrals) through the engine. Contact details never reach the professional. */
export async function createEnquiry(i: {
  category: string; need: string; firstName: string; fullName?: string | null; phone?: string | null; email?: string | null; city?: string | null; state?: string | null;
  budgetBand?: string | null; urgency?: string | null; ownerRole?: string | null; ownerId?: number | null; source?: string; sourceRef?: string | null; directProId?: number | null;
}): Promise<{ id: number; code: string }> {
  let email = i.email ?? null;
  if (!i.phone && !email && i.ownerRole && i.ownerId) {
    try { email = (await getAccount(i.ownerRole as PublicRole, i.ownerId))?.email ?? null; } catch { /* guests and unknown roles have no account */ }
  }
  const r = await engine.createEnquiry({
    source: i.source ?? "pro_enquiry", sourceRef: i.sourceRef ?? null, category: i.category, need: i.need, name: i.fullName || i.firstName, phone: i.phone ?? null, email,
    owner: i.ownerRole && i.ownerId ? { role: i.ownerRole, id: i.ownerId } : null, city: i.city ?? null, state: i.state ?? null, budgetBand: i.budgetBand ?? null, urgency: i.urgency ?? null,
    partnerRole: ROLE, directTo: i.directProId ? { role: ROLE, id: i.directProId } : null,
  });
  if (!r.ok) throw new Error(r.error);
  return { id: r.id, code: r.code };
}

/* ── Pick / release ──────────────────────────────────────────────────────────────────── */
export type PickResult = { ok: true; caseId: number; enquiryId: number; credits: number; threadId: number | null } | { ok: false; error: string };

export async function pickEnquiry(proId: number, enquiryId: number): Promise<PickResult> {
  const pro = await getPro(proId);
  if (!pro) return { ok: false, error: "We couldn't find your account." };
  if (pro.status !== "verified") return { ok: false, error: "You can pick enquiries once Sky has verified your profile." };
  if (!pro.accepting) return { ok: false, error: "You've switched new enquiries off. Turn them back on in your profile." };
  const plan = await effectivePlan(pro);
  const open = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_pro_cases WHERE pro_id = ? AND status = 'open'", [proId]))?.n ?? 0;
  if (open >= Math.min(pro.max_open, plan?.max_open ?? pro.max_open)) return { ok: false, error: `You already carry ${open} open cases — close one first or move to a bigger plan.` };
  await creditsFor(proId); // brings this month's quota in line with the current plan before the engine charges credits
  const r = await engine.pick(enquiryId, { role: ROLE, id: proId });
  if (!r.ok) return { ok: false, error: r.error };
  const caseId = await ensureCase(proId, enquiryId);
  if (!caseId) return { ok: false, error: "It's yours, but the case couldn't be opened — refresh and open it from My cases." };
  return { ok: true, caseId, enquiryId, credits: r.credits, threadId: r.threadId };
}

/** The case for an enquiry this professional holds (created once; checklist comes from the professional type). Returns the case id. */
export async function ensureCase(proId: number, enquiryId: number): Promise<number | null> {
  const have = await one<{ id: number }>("SELECT id FROM sky_pro_cases WHERE pro_id = ? AND enquiry_id = ?", [proId, enquiryId]);
  if (have) return have.id;
  const pro = await getPro(proId);
  const e = await one<{ id: number; code: string; category: string; need_text: string; first_name: string; city: string | null; state: string | null; owner_role: string | null; owner_id: number | null }>(
    "SELECT id, code, category, need_text, first_name, city, state, owner_role, owner_id FROM sky_enquiries WHERE id = ?", [enquiryId]);
  const pk = await one<{ credits: number; thread_id: number | null }>("SELECT credits, thread_id FROM sky_enquiry_picks WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state = 'active'", [enquiryId, ROLE, proId]);
  if (!pro || !e || !pk) return null;
  const type = await getType(pro.type_key);
  const stages = stagesOf(type);
  const ccode = `PC${Date.now().toString(36).toUpperCase().slice(-5)}${enquiryId}`;
  let caseId = 0;
  try {
    caseId = await transaction(async (conn) => {
      const r = await exec(
        `INSERT INTO sky_pro_cases (code, pro_id, type_key, enquiry_id, category, title, first_name, need_text, city, state, client_role, client_id, stage, credits, thread_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [ccode, proId, pro.type_key, enquiryId, e.category, `${e.first_name}'s ${e.category.replace(/_/g, " ")} enquiry`.slice(0, 160), e.first_name, redactContacts(e.need_text).text, e.city, e.state, e.owner_role, e.owner_id, stages[0]!.key, pk.credits, pk.thread_id], conn);
      const lists = parseJson<Record<string, string[]>>(type?.checklists, {});
      let n = 0;
      for (const t of [...(lists["*"] ?? []), ...(lists[e.category] ?? [])]) await exec("INSERT INTO sky_pro_case_tasks (case_id, label, sort_order) VALUES (?, ?, ?)", [r.insertId, t, n++], conn);
      return r.insertId;
    });
  } catch {
    return (await one<{ id: number }>("SELECT id FROM sky_pro_cases WHERE pro_id = ? AND enquiry_id = ?", [proId, enquiryId]))?.id ?? null; // raced with another request
  }
  await notifyTemplate("pro.lead_picked", { role: "pro", id: proId }, { first_name: e.first_name, credits: pk.credits, link: `/pro/cases/${caseId}` });
  return caseId;
}

/** Opens a case for every enquiry this professional holds but has no case for yet (e.g. staff assigned it from the enquiry desk). Cheap; called on each panel request. */
export async function syncPickedCases(proId: number): Promise<void> {
  const rows = await query<{ enquiry_id: number }>(
    `SELECT k.enquiry_id FROM sky_enquiry_picks k WHERE k.partner_role = ? AND k.partner_id = ? AND k.state = 'active'
       AND NOT EXISTS (SELECT 1 FROM sky_pro_cases c WHERE c.pro_id = k.partner_id AND c.enquiry_id = k.enquiry_id) LIMIT 20`, [ROLE, proId]);
  for (const r of rows) await ensureCase(proId, r.enquiry_id);
}

export async function releaseEnquiry(proId: number, caseId: number, reason: string): Promise<{ ok: boolean; error?: string; refunded?: boolean }> {
  const c = await one<{ id: number; enquiry_id: number | null; status: string }>("SELECT id, enquiry_id, status FROM sky_pro_cases WHERE id = ? AND pro_id = ?", [caseId, proId]);
  if (!c || !c.enquiry_id) return { ok: false, error: "Case not found." };
  if (c.status !== "open") return { ok: false, error: "Only open cases can be handed back." };
  const r = await engine.release(c.enquiry_id, { role: ROLE, id: proId }, reason.slice(0, 200));
  if (!r.ok) return { ok: false, error: r.error };
  await exec("UPDATE sky_pro_cases SET status = 'released', closed_at = NOW() WHERE id = ?", [caseId]);
  return { ok: true, refunded: r.refunded };
}

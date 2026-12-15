import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { redactContacts } from "@/features/privacy/redact";
import { notifyTemplate } from "@/features/notifications/notify";
import { emitEvent } from "@/features/automation/emit";
import { effectivePlan, getPro, getType, listPlans, parseJson, stagesOf } from "./queries";

/**
 * ADAPTER between the partner network and the enquiry engine (workstream LD: sky_enquiries / _offers / _picks / _quota / _partners).
 *
 * TODO(LD): LD documents a stable API in src/features/enquiries (`createEnquiry`, `offerTo`, `pick`, `release`, `listFor(partner)`) and
 * docs/modules/enquiries.md. That module did not exist when this was written, so everything below talks to LD's tables (migration 087)
 * directly with the same rules (eligibility, one pick = category.pick_credits, quota per month, refund window). When LD's functions land,
 * replace the bodies of `offerEligible`, `pickEnquiry`, `releaseEnquiry` and `listOffers` with calls to them and delete the SQL here.
 * Nothing else in src/features/pros touches the enquiry tables. Partner role in the engine is always "pro".
 *
 * PRIVACY: a professional only ever receives first name + need + city/state + budget band + urgency. full_name / phone / email /
 * details never leave this file — the SELECTs below name their columns on purpose.
 */
const ROLE = "pro";
const period = () => new Date().toISOString().slice(0, 7);

export type OfferCard = {
  enquiry_id: number; code: string; category: string; category_label: string; need_text: string; first_name: string; city: string | null; state: string | null;
  budget_band: string | null; urgency: string | null; credits: number; offered_at: string; expires_at: string | null; state_of_offer: string; direct: boolean;
};

async function engineSetting(key: string, fallback: number): Promise<number> {
  const r = await one<{ setting_value: string }>("SELECT setting_value FROM sky_enquiry_settings WHERE setting_key = ?", [key]);
  const n = Number(r?.setting_value);
  return r && Number.isFinite(n) ? n : fallback;
}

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
  await exec("UPDATE sky_enquiry_offers SET state = 'declined', decided_at = NOW() WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state IN ('offered','viewed')", [enquiryId, ROLE, proId]);
  await exec("INSERT INTO sky_enquiry_events (enquiry_id, kind, actor_role, actor_id, detail) VALUES (?, 'declined', ?, ?, NULL)", [enquiryId, ROLE, proId]);
}

/** Who may see this enquiry: active verified partner of an allowed type, in the area, under their open-case limit. Offers the best `offer_to` of them. */
export async function offerEligible(enquiryId: number): Promise<number> {
  const e = await one<{ id: number; category: string; city: string | null; state: string | null; direct_role: string | null; direct_id: number | null; partner_role: string }>(
    "SELECT id, category, city, state, direct_role, direct_id, partner_role FROM sky_enquiries WHERE id = ? AND status = 'open'", [enquiryId]);
  if (!e || e.partner_role !== ROLE) return 0;
  const cat = await one<{ partner_types: string }>("SELECT partner_types FROM sky_enquiry_categories WHERE cat_key = ?", [e.category]);
  const types = (cat?.partner_types ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const hours = await engineSetting("offer_hours", 48);
  const minRating = await engineSetting("min_rating", 0);
  const take = e.direct_role === ROLE && e.direct_id ? 1 : await engineSetting("offer_to", 5);
  const lc = (s: string | null) => (s ?? "").trim().toLowerCase();
  const partners = await query<{ partner_id: number; categories: string; states: string; cities: string; priority: number; rating: number; open_n: number; max_open: number; partner_type: string }>(
    `SELECT ep.partner_id, ep.categories, ep.states, ep.cities, COALESCE(q.priority, 0) AS priority, ep.rating, ep.max_open, ep.partner_type,
       (SELECT COUNT(*) FROM sky_pro_cases c WHERE c.pro_id = ep.partner_id AND c.status = 'open') AS open_n
     FROM sky_enquiry_partners ep LEFT JOIN sky_enquiry_plan_quota q ON q.plan_key = ep.plan_key WHERE ep.partner_role = ? AND ep.is_active = 1`, [ROLE]);
  const ranked = partners
    .filter((p) => (e.direct_role === ROLE ? p.partner_id === e.direct_id : true))
    .filter((p) => !types.length || types.includes(p.partner_type))
    .filter((p) => !p.categories || p.categories.split(",").includes(e.category))
    .filter((p) => !p.states || p.states.split(",").includes(lc(e.state)))
    .filter((p) => !p.cities || p.cities.split(",").includes(lc(e.city)))
    .filter((p) => p.rating >= minRating && p.open_n < p.max_open)
    .sort((a, b) => b.priority - a.priority || b.rating - a.rating || a.open_n - b.open_n)
    .slice(0, take);
  for (const p of ranked) {
    await exec(
      `INSERT IGNORE INTO sky_enquiry_offers (enquiry_id, partner_role, partner_id, score, reason, expires_at) VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))`,
      [e.id, ROLE, p.partner_id, p.priority * 10 + p.rating, e.direct_role === ROLE ? "Asked for you by name" : `Matches ${p.partner_type}`, hours],
    );
    await exec("INSERT INTO sky_enquiry_events (enquiry_id, kind, actor_role, actor_id, detail) VALUES (?, 'offered', ?, ?, NULL)", [e.id, ROLE, p.partner_id]);
    const d = await one<{ first_name: string; label: string | null }>("SELECT e.first_name, c.label FROM sky_enquiries e LEFT JOIN sky_enquiry_categories c ON c.cat_key = e.category WHERE e.id = ?", [e.id]);
    await notifyTemplate("pro.lead_offered", { role: "pro", id: p.partner_id }, { category: d?.label ?? e.category, city: e.city ?? "your area", first_name: d?.first_name ?? "A client" }, { dedupe: `pro-offer:${e.id}:${p.partner_id}` });
  }
  if (ranked.length) await emitEvent("enquiry.offered", { enquiryId: e.id, partners: ranked.length, category: e.category }, null);
  return ranked.length;
}

/** Create an anonymised enquiry (profile-card "Ask this professional" and staff-approved referrals). Contact details never go into need_text. */
export async function createEnquiry(i: {
  category: string; need: string; firstName: string; fullName?: string | null; phone?: string | null; email?: string | null; city?: string | null; state?: string | null;
  budgetBand?: string | null; urgency?: string | null; ownerRole?: string | null; ownerId?: number | null; source?: string; sourceRef?: string | null; directProId?: number | null;
}): Promise<{ id: number; code: string }> {
  const need = redactContacts(i.need.trim()).text.slice(0, 1500);
  const code = `ENQ${Date.now().toString(36).toUpperCase().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const days = await engineSetting("enquiry_days", 7);
  const r = await exec(
    `INSERT INTO sky_enquiries (code, source_key, source_ref, category, need_text, first_name, full_name, phone, email, owner_role, owner_id, city, state, budget_band, urgency,
       partner_role, direct_role, direct_id, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pro', ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`,
    [code, i.source ?? "pro", i.sourceRef ?? null, i.category, need, i.firstName.trim().split(/\s+/)[0]!.slice(0, 60), i.fullName ?? null, i.phone ?? null, i.email ?? null, i.ownerRole ?? null, i.ownerId ?? null,
      i.city ?? null, i.state ?? null, i.budgetBand ?? null, i.urgency ?? null, i.directProId ? ROLE : null, i.directProId ?? null, days],
  );
  await exec("INSERT INTO sky_enquiry_events (enquiry_id, kind, actor_role, actor_id, detail) VALUES (?, 'created', ?, ?, ?)", [r.insertId, i.ownerRole ?? null, i.ownerId ?? null, i.source ?? "pro"]);
  await offerEligible(r.insertId);
  return { id: r.insertId, code };
}

/* ── Pick / release ──────────────────────────────────────────────────────────────────── */
export type PickResult = { ok: true; caseId: number; enquiryId: number; credits: number } | { ok: false; error: string };

export async function pickEnquiry(proId: number, enquiryId: number): Promise<PickResult> {
  const pro = await getPro(proId);
  if (!pro) return { ok: false, error: "We couldn't find your account." };
  if (pro.status !== "verified") return { ok: false, error: "You can pick enquiries once Sky has verified your profile." };
  if (!pro.accepting) return { ok: false, error: "You've switched new enquiries off. Turn them back on in your profile." };
  const type = await getType(pro.type_key);
  const plan = await effectivePlan(pro);
  try {
    return await transaction<PickResult>(async (conn) => {
      const e = await one<{ id: number; code: string; category: string; need_text: string; first_name: string; city: string | null; state: string | null; owner_role: string | null; owner_id: number | null; status: string; max_picks: number; picks_count: number }>(
        "SELECT id, code, category, need_text, first_name, city, state, owner_role, owner_id, status, max_picks, picks_count FROM sky_enquiries WHERE id = ? FOR UPDATE", [enquiryId], conn);
      if (!e) return { ok: false, error: "That enquiry isn't there any more." };
      const offer = await one<{ state: string; expires_at: string | null }>("SELECT state, expires_at FROM sky_enquiry_offers WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? FOR UPDATE", [enquiryId, ROLE, proId], conn);
      if (!offer || !["offered", "viewed"].includes(offer.state)) return { ok: false, error: "This enquiry wasn't offered to you." };
      if (offer.expires_at && new Date(offer.expires_at.replace(" ", "T")).getTime() < Date.now()) return { ok: false, error: "This offer has expired." };
      if (e.status !== "open" || e.picks_count >= e.max_picks) return { ok: false, error: "Someone else just picked this one." };
      const open = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_pro_cases WHERE pro_id = ? AND status = 'open'", [proId], conn))?.n ?? 0;
      if (open >= Math.min(pro.max_open, plan?.max_open ?? pro.max_open)) return { ok: false, error: `You already carry ${open} open cases — close one first or move to a bigger plan.` };
      const cat = await one<{ pick_credits: number }>("SELECT pick_credits FROM sky_enquiry_categories WHERE cat_key = ?", [e.category], conn);
      const credits = cat?.pick_credits ?? 1;
      const c = await creditsFor(proId, conn);
      if (c.left < credits) return { ok: false, error: `This one needs ${credits} credit${credits > 1 ? "s" : ""} and you have ${c.left}. Buy a credit pack or upgrade your plan.` };

      await exec("INSERT INTO sky_enquiry_picks (enquiry_id, partner_role, partner_id, credits, period) VALUES (?, ?, ?, ?, ?)", [enquiryId, ROLE, proId, credits, c.period], conn);
      await exec("UPDATE sky_enquiry_quota SET used = used + ? WHERE partner_role = ? AND partner_id = ? AND period = ?", [credits, ROLE, proId, c.period], conn);
      await exec("UPDATE sky_enquiry_offers SET state = 'picked', decided_at = NOW() WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ?", [enquiryId, ROLE, proId], conn);
      const full = e.picks_count + 1 >= e.max_picks;
      await exec(
        `UPDATE sky_enquiries SET picks_count = picks_count + 1, status = ?, assigned_role = COALESCE(assigned_role, ?), assigned_id = COALESCE(assigned_id, ?), assigned_at = COALESCE(assigned_at, NOW()) WHERE id = ?`,
        [full ? "assigned" : "open", ROLE, proId, enquiryId], conn);
      if (full) await exec("UPDATE sky_enquiry_offers SET state = 'expired', decided_at = NOW() WHERE enquiry_id = ? AND state IN ('offered','viewed')", [enquiryId], conn);
      await exec("INSERT INTO sky_enquiry_events (enquiry_id, kind, actor_role, actor_id, detail) VALUES (?, 'picked', ?, ?, ?)", [enquiryId, ROLE, proId, `${credits} credit(s)`], conn);

      const stages = stagesOf(type);
      const ccode = `PC${Date.now().toString(36).toUpperCase().slice(-5)}${enquiryId}`;
      const r = await exec(
        `INSERT INTO sky_pro_cases (code, pro_id, type_key, enquiry_id, category, title, first_name, need_text, city, state, client_role, client_id, stage, credits)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [ccode, proId, pro.type_key, enquiryId, e.category, `${e.first_name}'s ${e.category.replace(/_/g, " ")} enquiry`.slice(0, 160), e.first_name, e.need_text, e.city, e.state, e.owner_role, e.owner_id, stages[0]!.key, credits], conn);
      const lists = parseJson<Record<string, string[]>>(type?.checklists, {});
      const tasks = [...(lists["*"] ?? []), ...(lists[e.category] ?? [])];
      let n = 0;
      for (const t of tasks) await exec("INSERT INTO sky_pro_case_tasks (case_id, label, sort_order) VALUES (?, ?, ?)", [r.insertId, t, n++], conn);
      return { ok: true, caseId: r.insertId, enquiryId, credits };
    });
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") return { ok: false, error: "You've already picked this enquiry." };
    throw err;
  }
}

export async function releaseEnquiry(proId: number, caseId: number, reason: string): Promise<{ ok: boolean; error?: string; refunded?: boolean }> {
  const c = await one<{ id: number; enquiry_id: number | null; status: string; credits: number }>("SELECT id, enquiry_id, status, credits FROM sky_pro_cases WHERE id = ? AND pro_id = ?", [caseId, proId]);
  if (!c || !c.enquiry_id) return { ok: false, error: "Case not found." };
  if (c.status !== "open") return { ok: false, error: "Only open cases can be handed back." };
  const pick = await one<{ id: number; picked_at: string; period: string; credits: number }>("SELECT id, picked_at, period, credits FROM sky_enquiry_picks WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state = 'active'", [c.enquiry_id, ROLE, proId]);
  const refundOn = (await engineSetting("release_refund", 1)) === 1;
  const hours = await engineSetting("refund_hours", 24);
  const within = pick ? Date.now() - new Date(pick.picked_at.replace(" ", "T")).getTime() < hours * 3_600_000 : false;
  const refund = Boolean(pick && refundOn && within);
  await transaction(async (conn) => {
    if (pick) {
      await exec("UPDATE sky_enquiry_picks SET state = 'released', released_at = NOW(), release_reason = ?, refunded = ? WHERE id = ?", [reason.slice(0, 200), refund ? 1 : 0, pick.id], conn);
      if (refund) await exec("UPDATE sky_enquiry_quota SET used = GREATEST(0, used - ?) WHERE partner_role = ? AND partner_id = ? AND period = ?", [pick.credits, ROLE, proId, pick.period], conn);
    }
    await exec("UPDATE sky_pro_cases SET status = 'released', closed_at = NOW() WHERE id = ?", [caseId], conn);
    await exec("UPDATE sky_enquiry_offers SET state = 'withdrawn', decided_at = NOW() WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ?", [c.enquiry_id, ROLE, proId], conn);
    await exec(
      `UPDATE sky_enquiries SET picks_count = GREATEST(0, picks_count - 1), status = 'open',
         assigned_role = IF(assigned_id = ? AND assigned_role = ?, NULL, assigned_role), assigned_id = IF(assigned_id = ? AND assigned_role = ?, NULL, assigned_id) WHERE id = ? AND status IN ('open','assigned')`,
      [proId, ROLE, proId, ROLE, c.enquiry_id], conn);
    await exec("UPDATE sky_enquiry_offers SET state = 'offered' WHERE enquiry_id = ? AND state = 'expired' AND (expires_at IS NULL OR expires_at > NOW())", [c.enquiry_id], conn);
    await exec("INSERT INTO sky_enquiry_events (enquiry_id, kind, actor_role, actor_id, detail) VALUES (?, 'released', ?, ?, ?)", [c.enquiry_id, ROLE, proId, reason.slice(0, 200)], conn);
  });
  return { ok: true, refunded: refund };
}


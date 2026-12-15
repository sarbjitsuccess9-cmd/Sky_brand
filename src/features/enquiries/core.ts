import "server-only";
import { randomBytes } from "node:crypto";
import { exec, one, query, transaction } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { emitEvent } from "@/features/automation/emit";
import { captureLeadSafe, logActivity, moveLead } from "@/features/leads/core";
import { notify, notifyStaff } from "@/features/notifications/notify";
import { budgetLabel, firstNameOf, scrubDetails, scrubText, urgencyLabel, type PartnerCard } from "./anonymise";

/**
 * ENQUIRY ENGINE — anonymise → offer → pick → assign. Docs: docs/modules/leads.md (contract) · docs/modules/enquiries.md
 *
 *   createEnquiry(input)            a visitor/member states a need → anonymised, a CRM lead is opened, eligible partners are offered it
 *   offerTo(enquiryId, partner)     offer to one partner by hand (staff) — or autoOffer(enquiryId) to let the rules choose
 *   listFor(partner)                what a partner may see: first name + need + city + budget band. NEVER phone / e-mail / surname.
 *   pick(enquiryId, partner)        the partner takes it (quota/credits charged). Only now is it assigned; contact opens in the recorded chat.
 *   release(enquiryId, partner)     give it back (credit refunded inside the refund window); it is offered to others again
 *
 * Partner = `{ role: "pro", id }` (any role string works; PR registers its professionals with upsertPartner()).
 */
export type Partner = { role: string; id: number };
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export const periodKey = (d = new Date()) => d.toISOString().slice(0, 7);
const code = () => `ENQ-${randomBytes(4).toString("hex").slice(0, 5).toUpperCase()}`;
const csv = (v: string | null | undefined) => String(v ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
const clip = (v: unknown, n: number) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, n) : null;
};

export async function setting(key: string, fallback: number): Promise<number> {
  const r = await one<{ v: string }>("SELECT setting_value AS v FROM sky_enquiry_settings WHERE setting_key = ?", [key]);
  const n = Number(r?.v);
  return r && Number.isFinite(n) ? n : fallback;
}

export async function logEvent(enquiryId: number, kind: string, actor: Partner | null, detail?: string) {
  await exec("INSERT INTO sky_enquiry_events (enquiry_id, kind, actor_role, actor_id, detail) VALUES (?, ?, ?, ?, ?)", [enquiryId, kind, actor?.role ?? null, actor?.id ?? null, detail?.slice(0, 500) ?? null]).catch(() => undefined);
}

/* ── Partners & quota ─────────────────────────────────────────────────────────────────────── */
export type PartnerProfile = { role: string; id: number; name: string; type: string; categories?: string[]; states?: string[]; cities?: string[]; planKey?: string; rating?: number; maxOpen?: number; active?: boolean };

/** PR calls this whenever a professional registers, changes plan, gets rated or is suspended. */
export async function upsertPartner(p: PartnerProfile): Promise<void> {
  await exec(
    `INSERT INTO sky_enquiry_partners (partner_role, partner_id, display_name, partner_type, categories, states, cities, plan_key, rating, max_open, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), partner_type = VALUES(partner_type), categories = VALUES(categories), states = VALUES(states), cities = VALUES(cities),
       plan_key = VALUES(plan_key), rating = VALUES(rating), max_open = VALUES(max_open), is_active = VALUES(is_active)`,
    [p.role, p.id, p.name.slice(0, 120), p.type.slice(0, 40), (p.categories ?? []).join(",").toLowerCase().slice(0, 255), (p.states ?? []).join(",").toLowerCase().slice(0, 255), (p.cities ?? []).join(",").toLowerCase().slice(0, 255), p.planKey ?? "free", p.rating ?? 0, p.maxOpen ?? 10, p.active === false ? 0 : 1],
  );
}

type QuotaRow = { quota: number; extra: number; used: number };
export type Credits = { period: string; quota: number; extra: number; used: number; remaining: number };

/** This month's credits for a partner (creates the row from the partner's plan the first time). */
export async function creditsFor(p: Partner, conn?: Parameters<typeof query>[2]): Promise<Credits> {
  const period = periodKey();
  const plan = await one<{ monthly_picks: number }>(
    "SELECT q.monthly_picks FROM sky_enquiry_partners e JOIN sky_enquiry_plan_quota q ON q.plan_key = e.plan_key WHERE e.partner_role = ? AND e.partner_id = ?",
    [p.role, p.id], conn,
  );
  await exec("INSERT IGNORE INTO sky_enquiry_quota (partner_role, partner_id, period, quota) VALUES (?, ?, ?, ?)", [p.role, p.id, period, plan?.monthly_picks ?? 0], conn);
  const q = (await one<QuotaRow>("SELECT quota, extra, used FROM sky_enquiry_quota WHERE partner_role = ? AND partner_id = ? AND period = ?", [p.role, p.id, period], conn)) ?? { quota: 0, extra: 0, used: 0 };
  return { period, quota: q.quota, extra: q.extra, used: q.used, remaining: Math.max(0, q.quota + q.extra - q.used) };
}

/** Gift or sell extra credits (this month). */
export async function grantCredits(p: Partner, n: number): Promise<void> {
  const c = await creditsFor(p);
  await exec("UPDATE sky_enquiry_quota SET extra = GREATEST(0, extra + ?) WHERE partner_role = ? AND partner_id = ? AND period = ?", [Math.round(n), p.role, p.id, c.period]);
}

async function openLoad(p: Partner): Promise<number> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_enquiry_picks k JOIN sky_enquiries e ON e.id = k.enquiry_id WHERE k.partner_role = ? AND k.partner_id = ? AND k.state = 'active' AND e.status <> 'closed'", [p.role, p.id]);
  return Number(r?.n ?? 0);
}

/* ── Eligibility ──────────────────────────────────────────────────────────────────────────── */
type EnqRow = {
  id: number; code: string; source_key: string; source_ref: string | null; category: string; need_text: string; first_name: string; full_name: string | null; phone: string | null; email: string | null;
  owner_role: string | null; owner_id: number | null; city: string | null; state: string | null; budget_band: string | null; urgency: string | null; details: string | null; partner_role: string;
  direct_role: string | null; direct_id: number | null; status: string; max_picks: number; picks_count: number; assigned_role: string | null; assigned_id: number | null; assigned_at: string | null;
  thread_id: number | null; lead_id: number | null; expires_at: string | null; created_at: string;
};
type PartnerRow = { partner_role: string; partner_id: number; display_name: string; partner_type: string; categories: string; states: string; cities: string; plan_key: string; rating: number; max_open: number; plan_priority: number | null };
export type Candidate = { partner: Partner; name: string; type: string; score: number; reason: string; remaining: number };

/**
 * Who may be offered this enquiry, best first. Rules: partner is active · right kind of account · their type is allowed for the category ·
 * they take the category · they serve the city/state (empty list = anywhere) · rating ≥ minimum · below their open-case limit · credits left.
 * Score = plan priority ×10 + rating ×2 + city match 5 − load share ×5.
 */
export async function eligiblePartners(e: Pick<EnqRow, "category" | "city" | "state" | "partner_role" | "direct_id">, exclude: Partner[] = []): Promise<Candidate[]> {
  const cat = await one<{ partner_types: string }>("SELECT partner_types FROM sky_enquiry_categories WHERE cat_key = ?", [e.category]);
  const types = csv(cat?.partner_types);
  const minRating = await setting("min_rating", 0);
  const rows = await query<PartnerRow>(
    `SELECT p.partner_role, p.partner_id, p.display_name, p.partner_type, p.categories, p.states, p.cities, p.plan_key, p.rating, p.max_open, q.priority AS plan_priority
     FROM sky_enquiry_partners p LEFT JOIN sky_enquiry_plan_quota q ON q.plan_key = p.plan_key
     WHERE p.is_active = 1 AND p.partner_role = ?${e.direct_id ? " AND p.partner_id = ?" : ""}`,
    e.direct_id ? [e.partner_role, e.direct_id] : [e.partner_role],
  );
  const city = (e.city ?? "").trim().toLowerCase();
  const state = (e.state ?? "").trim().toLowerCase();
  const out: Candidate[] = [];
  for (const r of rows) {
    const me = { role: r.partner_role, id: r.partner_id };
    if (exclude.some((x) => x.role === me.role && x.id === me.id)) continue;
    if (types.length && !types.includes(r.partner_type.toLowerCase())) continue;
    const cats = csv(r.categories);
    if (cats.length && !cats.includes(e.category)) continue;
    const cities = csv(r.cities);
    const states = csv(r.states);
    const anywhere = !cities.length && !states.length;
    const cityHit = Boolean(city) && cities.includes(city);
    const stateHit = Boolean(state) && states.includes(state);
    if (!anywhere && !cityHit && !stateHit && (city || state)) continue;
    if (Number(r.rating) < minRating) continue;
    const load = await openLoad(me);
    if (load >= r.max_open) continue;
    const c = await creditsFor(me);
    if (c.remaining <= 0) continue;
    const score = (r.plan_priority ?? 0) * 10 + Number(r.rating) * 2 + (cityHit ? 5 : 0) - (load / Math.max(1, r.max_open)) * 5;
    out.push({ partner: me, name: r.display_name, type: r.partner_type, score: Math.round(score * 100) / 100, reason: [cityHit ? "serves the city" : stateHit ? "serves the state" : "works anywhere", `plan ${r.plan_key}`, `rating ${Number(r.rating).toFixed(1)}`].join(" · "), remaining: c.remaining });
  }
  return out.sort((a, b) => b.score - a.score || a.partner.id - b.partner.id);
}

/* ── Create ───────────────────────────────────────────────────────────────────────────────── */
export type NewEnquiry = {
  source?: string; // lead source key: enquiry | product_enquiry | store_enquiry | pro_enquiry | venture_enquiry …
  sourceRef?: string | null; // "venture:drone-delivery", "product:12"
  category: string;
  need: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  owner?: { role: string; id: number } | null;
  city?: string | null;
  state?: string | null;
  budgetBand?: string | null;
  urgency?: string | null;
  details?: Record<string, unknown> | null;
  partnerRole?: string; // default "pro"
  directTo?: Partner | null; // "ask this CA" — only that partner is offered it
  maxPicks?: number;
  autoOffer?: boolean;
};

export async function createEnquiry(i: NewEnquiry): Promise<Result<{ id: number; code: string; offered: number }>> {
  const cat = await one<{ cat_key: string; label: string }>("SELECT cat_key, label FROM sky_enquiry_categories WHERE cat_key = ? AND is_active = 1", [i.category]);
  if (!cat) return { ok: false, error: "Pick what you need help with." };
  const need = scrubText(i.need, 1000);
  if (need.replace(/\[contact hidden\]/g, "").trim().length < 10) return { ok: false, error: "Tell us a little more about what you need — at least a sentence." };
  const name = clip(i.name, 120);
  if (!name) return { ok: false, error: "Tell us your name." };
  if (!clip(i.phone, 30) && !clip(i.email, 160)) return { ok: false, error: "Leave a phone number or e-mail so we can reach you if needed. Professionals never see it." };
  const days = await setting("enquiry_days", 7);
  let c = code();
  for (let n = 0; n < 5 && (await one("SELECT id FROM sky_enquiries WHERE code = ?", [c])); n++) c = code();
  const details = i.details ? JSON.stringify(scrubDetails(i.details)).slice(0, 20000) : null;
  const r = await exec(
    `INSERT INTO sky_enquiries (code, source_key, source_ref, category, need_text, first_name, full_name, phone, email, owner_role, owner_id, city, state, budget_band, urgency, details, partner_role, direct_role, direct_id, max_picks, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`,
    [c, clip(i.source, 30) ?? "enquiry", clip(i.sourceRef, 60), cat.cat_key, need, firstNameOf(name), name, clip(i.phone, 30), clip(i.email, 160)?.toLowerCase() ?? null, i.owner?.role ?? null, i.owner?.id ?? null,
      clip(i.city, 80), clip(i.state, 80), clip(i.budgetBand, 30), clip(i.urgency, 20), details, i.partnerRole ?? "pro", i.directTo?.role ?? null, i.directTo?.id ?? null, Math.max(1, Math.min(5, i.maxPicks ?? 1)), days],
  );
  const id = r.insertId;
  await logEvent(id, "created", null, `${cat.label}${i.city ? ` · ${i.city}` : ""}`);
  // staff see it in the CRM (full contact there; partners never do)
  const lead = await captureLeadSafe({ source: i.source && i.source !== "enquiry" ? i.source : "enquiry", sourceRef: `enquiry:${id}`, interest: cat.cat_key, name, email: i.email, phone: i.phone, city: i.city, state: i.state, message: `${cat.label}: ${need}`, memberRole: i.owner?.role ?? null, memberId: i.owner?.id ?? null, enquiryId: id, tags: ["enquiry", cat.cat_key] });
  if (lead) await exec("UPDATE sky_enquiries SET lead_id = ? WHERE id = ?", [lead.id, id]);
  let offered = 0;
  if (i.autoOffer !== false && (await flag("enquiry_auto_offer", true))) offered = await autoOffer(id);
  await emitEvent("enquiry.posted", { enquiryId: id, code: c, category: cat.cat_key, city: i.city ?? null, offered, userRole: i.owner?.role, userId: i.owner?.id }, i.owner ?? null);
  if (i.owner) await notify({ to: { role: i.owner.role, id: i.owner.id }, topic: "leads", title: "We're finding the right professional", body: `Your request ${c} (${cat.label}) is out. Someone will pick it up and message you here — your phone and e-mail stay private.`, link: "", dedupe: `enq-posted:${id}`, kind: "enquiry" });
  if (!offered) await notifyStaff({ topic: "leads", title: `Enquiry ${c} has nobody to offer it to`, body: `${cat.label}${i.city ? ` in ${i.city}` : ""}. Check eligible partners or offer it by hand.`, link: `/admin/enquiries/${id}`, dedupe: `enq-nobody:${id}`, kind: "enquiry" });
  return { ok: true, id, code: c, offered };
}

/* ── Offer ────────────────────────────────────────────────────────────────────────────────── */
async function offerRow(enquiryId: number, p: Partner, score: number, reason: string, hours: number): Promise<boolean> {
  const r = await exec(
    `INSERT INTO sky_enquiry_offers (enquiry_id, partner_role, partner_id, score, reason, expires_at) VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))
     ON DUPLICATE KEY UPDATE state = IF(state IN ('declined','picked','withdrawn'), state, 'offered'), expires_at = IF(state IN ('declined','picked','withdrawn'), expires_at, VALUES(expires_at)), score = VALUES(score), reason = VALUES(reason)`,
    [enquiryId, p.role, p.id, score, reason.slice(0, 200), hours],
  );
  return r.affectedRows > 0;
}

/** Offer to the best eligible partners (as many as the "offer_to" setting minus those already holding a live offer). Returns how many new offers went out. */
export async function autoOffer(enquiryId: number, limit?: number): Promise<number> {
  const e = await one<EnqRow>("SELECT * FROM sky_enquiries WHERE id = ?", [enquiryId]);
  if (!e || e.status !== "open") return 0;
  const want = limit ?? (await setting("offer_to", 5));
  const live = await query<{ partner_role: string; partner_id: number; state: string }>("SELECT partner_role, partner_id, state FROM sky_enquiry_offers WHERE enquiry_id = ?", [enquiryId]);
  const liveCount = live.filter((o) => o.state === "offered" || o.state === "viewed").length;
  const room = Math.max(0, want - liveCount);
  if (!room) return 0;
  const cands = await eligiblePartners(e, live.map((o) => ({ role: o.partner_role, id: o.partner_id })));
  const hours = await setting("offer_hours", 48);
  let n = 0;
  for (const c of cands.slice(0, room)) {
    if (await offerRow(enquiryId, c.partner, c.score, c.reason, hours)) {
      n++;
      await logEvent(enquiryId, "offered", c.partner, c.reason);
      await notify({ to: { role: c.partner.role, id: c.partner.id }, topic: "leads", title: `New enquiry: ${await categoryLabel(e.category)}${e.city ? ` in ${e.city}` : ""}`, body: `${e.first_name} needs help. Pick it before someone else does.`, link: "/pro/leads", dedupe: `enq-offer:${enquiryId}`, kind: "enquiry" });
    }
  }
  if (n) await emitEvent("enquiry.offered", { enquiryId, code: e.code, offered: n });
  return n;
}

/** Offer to one named partner (staff action, or a direct "ask this professional"). Skips the eligibility rules. */
export async function offerTo(enquiryId: number, p: Partner, by: number | null = null): Promise<Result> {
  const e = await one<EnqRow>("SELECT * FROM sky_enquiries WHERE id = ?", [enquiryId]);
  if (!e) return { ok: false, error: "Enquiry not found." };
  if (e.status !== "open") return { ok: false, error: "This enquiry is no longer open." };
  const part = await one<{ is_active: number }>("SELECT is_active FROM sky_enquiry_partners WHERE partner_role = ? AND partner_id = ?", [p.role, p.id]);
  if (!part || !part.is_active) return { ok: false, error: "That partner isn't registered for enquiries (or is suspended)." };
  await offerRow(enquiryId, p, 0, by ? "offered by staff" : "offered directly", await setting("offer_hours", 48));
  await exec("UPDATE sky_enquiry_offers SET state = 'offered' WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state IN ('declined','expired','withdrawn')", [enquiryId, p.role, p.id]);
  await logEvent(enquiryId, "offered", p, by ? `by staff #${by}` : "direct");
  await notify({ to: { role: p.role, id: p.id }, topic: "leads", title: `New enquiry: ${await categoryLabel(e.category)}${e.city ? ` in ${e.city}` : ""}`, body: `${e.first_name} needs help. Pick it to take it on.`, link: "/pro/leads", dedupe: `enq-offer:${enquiryId}`, kind: "enquiry" });
  await emitEvent("enquiry.offered", { enquiryId, code: e.code, offered: 1 });
  return { ok: true };
}

async function categoryLabel(k: string) {
  return (await one<{ label: string }>("SELECT label FROM sky_enquiry_categories WHERE cat_key = ?", [k]))?.label ?? k;
}

/* ── What a partner sees ──────────────────────────────────────────────────────────────────── */
type ListRow = EnqRow & { o_state: string | null; o_offered_at: string | null; o_expires_at: string | null; k_state: string | null; k_thread: number | null; credits: number | null; cat_label: string | null };

async function toCard(r: ListRow, p: Partner, c: Credits, load: number, maxOpen: number): Promise<PartnerCard> {
  const mine = r.k_state === "active";
  const credits = r.credits ?? 1;
  const taken = r.status !== "open" || r.picks_count >= r.max_picks;
  let status: PartnerCard["status"] = mine ? "picked" : r.k_state === "released" ? "released" : taken || !(r.o_state === "offered" || r.o_state === "viewed") ? "closed" : "offered";
  if (status === "offered" && r.o_expires_at && new Date(r.o_expires_at.replace(" ", "T")).getTime() < Date.now()) status = "closed";
  let blocked: string | null = null;
  if (status === "offered") {
    if (c.remaining < credits) blocked = "You've used this month's credits. Buy more or upgrade your plan to pick this.";
    else if (load >= maxOpen) blocked = "You're at your open-case limit. Finish or release a case first.";
  }
  let details: Record<string, unknown> | null = null;
  if (mine && r.details) {
    try { details = JSON.parse(r.details) as Record<string, unknown>; } catch { details = null; }
  }
  void p;
  return {
    enquiryId: r.id, code: r.code, firstName: r.first_name, need: r.need_text, category: r.category, categoryLabel: r.cat_label ?? r.category, city: r.city, state: r.state,
    budget: budgetLabel(r.budget_band), urgency: urgencyLabel(r.urgency), postedAt: r.created_at, offeredAt: r.o_offered_at, expiresAt: r.o_expires_at, credits,
    status, canPick: status === "offered" && !blocked, blockedReason: blocked, threadId: mine ? r.k_thread : null, details,
  };
}

const LIST_SQL = `SELECT e.id, e.code, e.source_key, e.source_ref, e.category, e.need_text, e.first_name, e.city, e.state, e.budget_band, e.urgency, e.details, e.partner_role, e.status, e.max_picks, e.picks_count,
    e.thread_id, e.lead_id, e.expires_at, e.created_at, NULL AS full_name, NULL AS phone, NULL AS email, NULL AS owner_role, NULL AS owner_id, e.direct_role, e.direct_id, e.assigned_role, e.assigned_id, e.assigned_at,
    o.state AS o_state, o.offered_at AS o_offered_at, o.expires_at AS o_expires_at, k.state AS k_state, k.thread_id AS k_thread, c.pick_credits AS credits, c.label AS cat_label
  FROM sky_enquiries e
  LEFT JOIN sky_enquiry_offers o ON o.enquiry_id = e.id AND o.partner_role = ? AND o.partner_id = ?
  LEFT JOIN sky_enquiry_picks k ON k.enquiry_id = e.id AND k.partner_role = ? AND k.partner_id = ?
  LEFT JOIN sky_enquiry_categories c ON c.cat_key = e.category`;
// NB: full_name / phone / e-mail / owner are selected as NULL on purpose — the partner-facing queries cannot leak them.

export type ListScope = "offered" | "picked" | "all";
/** The partner's marketplace: open offers (anonymised) and the cases they picked. */
export async function listFor(p: Partner, scope: ListScope = "all"): Promise<PartnerCard[]> {
  const [c, load, prof] = await Promise.all([creditsFor(p), openLoad(p), one<{ max_open: number }>("SELECT max_open FROM sky_enquiry_partners WHERE partner_role = ? AND partner_id = ?", [p.role, p.id])]);
  const rows = await query<ListRow>(`${LIST_SQL} WHERE (o.state IS NOT NULL OR k.state IS NOT NULL) ORDER BY (k.state = 'active') DESC, e.created_at DESC LIMIT 200`, [p.role, p.id, p.role, p.id]);
  const cards = await Promise.all(rows.map((r) => toCard(r, p, c, load, prof?.max_open ?? 10)));
  const visible = cards.filter((x) => x.status !== "closed" || scope === "all");
  return scope === "offered" ? visible.filter((x) => x.status === "offered") : scope === "picked" ? visible.filter((x) => x.status === "picked") : cards.filter((x) => x.status !== "closed" || x.postedAt > new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10));
}

/** One card — only if it was offered to / picked by this partner (so ids cannot be guessed). Marks the offer as viewed. */
export async function getFor(p: Partner, enquiryId: number): Promise<PartnerCard | null> {
  const [c, load, prof] = await Promise.all([creditsFor(p), openLoad(p), one<{ max_open: number }>("SELECT max_open FROM sky_enquiry_partners WHERE partner_role = ? AND partner_id = ?", [p.role, p.id])]);
  const r = await one<ListRow>(`${LIST_SQL} WHERE e.id = ? AND (o.state IS NOT NULL OR k.state IS NOT NULL)`, [p.role, p.id, p.role, p.id, enquiryId]);
  if (!r) return null;
  if (r.o_state === "offered") await exec("UPDATE sky_enquiry_offers SET state = 'viewed', viewed_at = NOW() WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state = 'offered'", [enquiryId, p.role, p.id]);
  return toCard(r, p, c, load, prof?.max_open ?? 10);
}

export async function decline(p: Partner, enquiryId: number): Promise<Result> {
  const r = await exec("UPDATE sky_enquiry_offers SET state = 'declined', decided_at = NOW() WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state IN ('offered','viewed')", [enquiryId, p.role, p.id]);
  if (!r.affectedRows) return { ok: false, error: "There's nothing to pass on." };
  await logEvent(enquiryId, "declined", p);
  await autoOffer(enquiryId, 1); // keep the number of live offers topped up
  return { ok: true };
}

/* ── Pick (claim / assign) ────────────────────────────────────────────────────────────────── */
export type AssignHook = (a: { enquiryId: number; code: string; partner: Partner; requester: { role: string; id: number } | null; category: string }) => Promise<{ threadId?: number | null } | void>;
const hooks: AssignHook[] = [];
/** PR can register extra work on assignment (create a case, open its own chat). Hooks never break the pick. */
export const onAssigned = (h: AssignHook) => void hooks.push(h);

export async function pick(enquiryId: number, p: Partner, opts: { force?: boolean; by?: number | null } = {}): Promise<Result<{ threadId: number | null; credits: number }>> {
  const outcome = await transaction(async (conn) => {
    const e = await one<EnqRow>("SELECT * FROM sky_enquiries WHERE id = ? FOR UPDATE", [enquiryId], conn);
    if (!e) return { ok: false as const, error: "Enquiry not found." };
    if (e.status !== "open" || e.picks_count >= e.max_picks) return { ok: false as const, error: e.status === "closed" || e.status === "expired" || e.status === "cancelled" ? "This enquiry is closed." : "Someone else already picked this enquiry." };
    if (e.partner_role !== p.role) return { ok: false as const, error: "This enquiry isn't for your kind of account." };
    const part = await one<{ is_active: number; max_open: number }>("SELECT is_active, max_open FROM sky_enquiry_partners WHERE partner_role = ? AND partner_id = ?", [p.role, p.id], conn);
    if (!part || !part.is_active) return { ok: false as const, error: "Your profile isn't active for enquiries." };
    const offer = await one<{ state: string; expires_at: string | null }>("SELECT state, expires_at FROM sky_enquiry_offers WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? FOR UPDATE", [enquiryId, p.role, p.id], conn);
    if (!opts.force) {
      if (!offer || !["offered", "viewed"].includes(offer.state)) return { ok: false as const, error: "This enquiry wasn't offered to you." };
      if (offer.expires_at && new Date(offer.expires_at.replace(" ", "T")).getTime() < Date.now()) return { ok: false as const, error: "Your offer for this enquiry has expired." };
    }
    const prior = await one<{ state: string }>("SELECT state FROM sky_enquiry_picks WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ?", [enquiryId, p.role, p.id], conn);
    if (prior?.state === "released" && !opts.force) return { ok: false as const, error: "You released this enquiry earlier." };
    const credits = (await one<{ pick_credits: number }>("SELECT pick_credits FROM sky_enquiry_categories WHERE cat_key = ?", [e.category], conn))?.pick_credits ?? 1;
    const load = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_enquiry_picks k JOIN sky_enquiries x ON x.id = k.enquiry_id WHERE k.partner_role = ? AND k.partner_id = ? AND k.state = 'active' AND x.status <> 'closed'", [p.role, p.id], conn);
    if (!opts.force && Number(load?.n) >= part.max_open) return { ok: false as const, error: "You're at your open-case limit. Finish or release a case first." };
    const c = await creditsFor(p, conn);
    const charge = opts.force ? 0 : credits;
    if (c.remaining < charge) return { ok: false as const, error: "You don't have enough credits this month. Buy more or upgrade your plan." };
    await exec("UPDATE sky_enquiry_quota SET used = used + ? WHERE partner_role = ? AND partner_id = ? AND period = ?", [charge, p.role, p.id, c.period], conn);
    await exec(
      `INSERT INTO sky_enquiry_picks (enquiry_id, partner_role, partner_id, credits, period, state) VALUES (?, ?, ?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE state = 'active', credits = VALUES(credits), period = VALUES(period), released_at = NULL, release_reason = NULL, refunded = 0, picked_at = NOW()`,
      [enquiryId, p.role, p.id, charge, c.period], conn,
    );
    await exec(
      `INSERT INTO sky_enquiry_offers (enquiry_id, partner_role, partner_id, state, decided_at) VALUES (?, ?, ?, 'picked', NOW()) ON DUPLICATE KEY UPDATE state = 'picked', decided_at = NOW()`,
      [enquiryId, p.role, p.id], conn,
    );
    const count = e.picks_count + 1;
    const full = count >= e.max_picks;
    await exec(
      `UPDATE sky_enquiries SET picks_count = ?, status = ?, assigned_role = COALESCE(assigned_role, ?), assigned_id = COALESCE(assigned_id, ?), assigned_at = COALESCE(assigned_at, NOW()) WHERE id = ?`,
      [count, full ? "assigned" : "open", p.role, p.id, enquiryId], conn,
    );
    if (full) await exec("UPDATE sky_enquiry_offers SET state = 'withdrawn', decided_at = NOW() WHERE enquiry_id = ? AND state IN ('offered','viewed')", [enquiryId], conn);
    return { ok: true as const, e, credits: charge, name: (await one<{ display_name: string }>("SELECT display_name FROM sky_enquiry_partners WHERE partner_role = ? AND partner_id = ?", [p.role, p.id], conn))?.display_name ?? "A professional" };
  });
  if (!outcome.ok) return outcome;
  const { e, name } = outcome;
  await logEvent(enquiryId, "picked", p, `${name}${opts.by ? ` (assigned by staff #${opts.by})` : ""}`);

  // contact opens only now, and only through the recorded chat (requester → partner). Guests have no account: staff mediate.
  let threadId: number | null = null;
  const requester = e.owner_role && e.owner_id ? { role: e.owner_role, id: e.owner_id } : null;
  if (requester) {
    try {
      const { openBusinessThread, isChatRole } = await import("@/features/messaging/service");
      if (isChatRole(requester.role) && isChatRole(p.role)) {
        const t = await openBusinessThread({ me: { role: requester.role, id: requester.id }, target: { role: p.role, id: p.id }, contextType: "enquiry", contextRef: e.code, contextLabel: `Enquiry ${e.code}` });
        if (t.ok) threadId = t.threadId;
      }
    } catch (err) {
      console.error("[enquiries] chat open failed", err);
    }
  }
  for (const h of hooks) {
    try {
      const r = await h({ enquiryId, code: e.code, partner: p, requester, category: e.category });
      if (r && r.threadId) threadId = r.threadId;
    } catch (err) {
      console.error("[enquiries] assign hook failed", err);
    }
  }
  if (threadId) await exec("UPDATE sky_enquiries SET thread_id = COALESCE(thread_id, ?) WHERE id = ?", [threadId, enquiryId]).then(() => exec("UPDATE sky_enquiry_picks SET thread_id = ? WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ?", [threadId, enquiryId, p.role, p.id]));

  if (e.lead_id) {
    await logActivity(e.lead_id, "system", opts.by ?? null, `Picked by ${name}${opts.by ? " (assigned by staff)" : ""}`);
    await moveLead(e.lead_id, "qualified", null).catch(() => undefined);
  }
  if (requester) await notify({ to: requester, topic: "leads", title: "A professional picked up your request", body: `${name} will message you here about ${e.code}. Your phone and e-mail stay private.`, link: threadId ? `/account/messages?t=${threadId}` : "", dedupe: `enq-picked:${enquiryId}`, kind: "enquiry" });
  await emitEvent("enquiry.picked", { enquiryId, code: e.code, partnerRole: p.role, partnerId: p.id, category: e.category, userRole: requester?.role, userId: requester?.id }, p);
  return { ok: true, threadId, credits: outcome.credits };
}
export const claim = pick;

/* ── Release ──────────────────────────────────────────────────────────────────────────────── */
export async function release(enquiryId: number, p: Partner, reason = "Released by the partner", opts: { by?: number | null } = {}): Promise<Result<{ refunded: boolean }>> {
  const r = await transaction(async (conn) => {
    const e = await one<EnqRow>("SELECT * FROM sky_enquiries WHERE id = ? FOR UPDATE", [enquiryId], conn);
    const k = await one<{ credits: number; period: string; picked_at: string; refunded: number }>("SELECT credits, period, picked_at, refunded FROM sky_enquiry_picks WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ? AND state = 'active' FOR UPDATE", [enquiryId, p.role, p.id], conn);
    if (!e || !k) return { ok: false as const, error: "You haven't picked this enquiry." };
    const refundOn = (await setting("release_refund", 1)) === 1;
    const hours = await setting("refund_hours", 24);
    const within = Date.now() - new Date(k.picked_at.replace(" ", "T")).getTime() < hours * 3600_000;
    const refund = (refundOn && within) || Boolean(opts.by);
    if (refund && k.credits > 0) await exec("UPDATE sky_enquiry_quota SET used = GREATEST(0, used - ?) WHERE partner_role = ? AND partner_id = ? AND period = ?", [k.credits, p.role, p.id, k.period], conn);
    await exec("UPDATE sky_enquiry_picks SET state = 'released', released_at = NOW(), release_reason = ?, refunded = ? WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ?", [reason.slice(0, 200), refund ? 1 : 0, enquiryId, p.role, p.id], conn);
    await exec("UPDATE sky_enquiry_offers SET state = 'withdrawn', decided_at = NOW() WHERE enquiry_id = ? AND partner_role = ? AND partner_id = ?", [enquiryId, p.role, p.id], conn);
    const count = Math.max(0, e.picks_count - 1);
    const mine = e.assigned_role === p.role && e.assigned_id === p.id;
    await exec(
      `UPDATE sky_enquiries SET picks_count = ?, status = IF(status = 'assigned', 'open', status), assigned_role = IF(?, NULL, assigned_role), assigned_id = IF(?, NULL, assigned_id), assigned_at = IF(?, NULL, assigned_at),
         expires_at = GREATEST(COALESCE(expires_at, NOW()), DATE_ADD(NOW(), INTERVAL 3 DAY)) WHERE id = ?`,
      [count, mine ? 1 : 0, mine ? 1 : 0, mine ? 1 : 0, enquiryId], conn,
    );
    return { ok: true as const, e, refunded: refund };
  });
  if (!r.ok) return r;
  await logEvent(enquiryId, "released", p, reason);
  try {
    if (r.e.thread_id) await exec("UPDATE biz_threads SET status = 'closed' WHERE id = ? AND context_type = 'enquiry'", [r.e.thread_id]);
  } catch { /* chat may not exist */ }
  if (r.e.lead_id) await logActivity(r.e.lead_id, "system", opts.by ?? null, `Released by the partner: ${reason}`);
  await emitEvent("enquiry.released", { enquiryId, code: r.e.code, partnerRole: p.role, partnerId: p.id, reason });
  await autoOffer(enquiryId);
  return { ok: true, refunded: r.refunded };
}

/* ── Close / expire ───────────────────────────────────────────────────────────────────────── */
export async function closeEnquiry(enquiryId: number, status: "closed" | "cancelled" | "expired", reason: string, by: number | null = null): Promise<Result> {
  const e = await one<{ code: string; owner_role: string | null; owner_id: number | null; lead_id: number | null; status: string }>("SELECT code, owner_role, owner_id, lead_id, status FROM sky_enquiries WHERE id = ?", [enquiryId]);
  if (!e) return { ok: false, error: "Enquiry not found." };
  await exec("UPDATE sky_enquiries SET status = ?, close_reason = ?, closed_at = NOW() WHERE id = ?", [status, reason.slice(0, 200), enquiryId]);
  await exec("UPDATE sky_enquiry_offers SET state = IF(? = 'expired', 'expired', 'withdrawn'), decided_at = NOW() WHERE enquiry_id = ? AND state IN ('offered','viewed')", [status, enquiryId]);
  await logEvent(enquiryId, status === "expired" ? "expired" : "closed", null, reason);
  if (e.lead_id) await logActivity(e.lead_id, "system", by, `Enquiry ${status}: ${reason}`);
  if (status === "expired" && e.owner_role && e.owner_id)
    await notify({ to: { role: e.owner_role, id: e.owner_id }, topic: "leads", title: `Request ${e.code} didn't find a match`, body: "No professional picked it up in time. Post it again, or ask our team to help.", link: "/support#talk", dedupe: `enq-expired:${enquiryId}`, kind: "enquiry" });
  return { ok: true };
}

/** Run by the scheduler: expire stale offers and enquiries, top up offers on enquiries with none live. */
export async function runEnquirySweepCore(): Promise<{ offersExpired: number; enquiriesExpired: number; reoffered: number }> {
  const o = await exec("UPDATE sky_enquiry_offers SET state = 'expired', decided_at = NOW() WHERE state IN ('offered','viewed') AND expires_at < NOW()");
  const old = await query<{ id: number }>("SELECT id FROM sky_enquiries WHERE status = 'open' AND picks_count = 0 AND expires_at < NOW() LIMIT 100");
  for (const e of old) await closeEnquiry(e.id, "expired", "Nobody picked it up in time");
  const need = await query<{ id: number }>(
    "SELECT e.id FROM sky_enquiries e WHERE e.status = 'open' AND e.picks_count < e.max_picks AND NOT EXISTS (SELECT 1 FROM sky_enquiry_offers o WHERE o.enquiry_id = e.id AND o.state IN ('offered','viewed')) AND e.created_at > NOW() - INTERVAL 14 DAY LIMIT 50",
  );
  let reoffered = 0;
  for (const e of need) reoffered += await autoOffer(e.id);
  return { offersExpired: o.affectedRows, enquiriesExpired: old.length, reoffered };
}

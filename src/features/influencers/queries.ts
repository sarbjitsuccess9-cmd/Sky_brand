import "server-only";
import { one, query } from "@/lib/db";
import { csv } from "./config";

// Reads for the influencer programme. Rules: public reads only return approved creators and never contact details;
// creator reads filter by influencer_id (resolved from the session); brand reads filter by (brand_role, brand_id).

export type Settings = { fee_percent: number; brand_gst_percent: number; min_budget: number; max_revisions: number; max_creators_per_brief: number };
export async function getInfluencerSettings(): Promise<Settings> {
  const rows = await query<{ skey: string; svalue: string }>("SELECT skey, svalue FROM sky_influencer_settings");
  const m = Object.fromEntries(rows.map((r) => [r.skey, Number(r.svalue)]));
  const n = (k: string, d: number) => (Number.isFinite(m[k]) ? (m[k] as number) : d);
  return { fee_percent: n("fee_percent", 15), brand_gst_percent: n("brand_gst_percent", 0), min_budget: n("min_budget", 1000), max_revisions: n("max_revisions", 2), max_creators_per_brief: n("max_creators_per_brief", 5) };
}

export type Channel = { platform: string; handle: string; url: string; followers: number };
export type Rate = { deliverable: string; price: number };
export type Sample = { id: number; kind: "link" | "upload"; title: string | null; url: string };

export type CreatorCard = {
  id: number;
  slug: string;
  display_name: string;
  headline: string | null;
  avatar_url: string | null;
  city: string | null;
  state: string | null;
  niches: string[];
  languages: string[];
  followers_total: number;
  followers_band: string;
  is_verified: boolean;
  is_promoted: boolean;
  rating_avg: number;
  rating_count: number;
  campaigns_done: number;
  channels: Channel[];
  rates: Rate[];
};

type CardRow = Omit<CreatorCard, "niches" | "languages" | "is_verified" | "is_promoted" | "channels" | "rates"> & { niches: string; languages: string; is_verified: number; is_promoted: number };

const CARD_COLS = `i.id, i.slug, i.display_name, i.headline, i.avatar_url, i.city, i.state, i.niches, i.languages, i.followers_total, i.followers_band,
  i.is_verified, i.is_promoted, i.rating_avg, i.rating_count, i.campaigns_done`;

async function hydrate(rows: CardRow[]): Promise<CreatorCard[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [channels, rates] = await Promise.all([
    query<Channel & { influencer_id: number }>("SELECT influencer_id, platform, handle, url, followers FROM sky_influencer_channels WHERE influencer_id IN (?) ORDER BY followers DESC", [ids]),
    query<Rate & { influencer_id: number }>("SELECT influencer_id, deliverable, price FROM sky_influencer_rates WHERE influencer_id IN (?) ORDER BY price", [ids]),
  ]);
  return rows.map((r) => ({
    ...r,
    niches: csv(r.niches),
    languages: csv(r.languages),
    is_verified: !!r.is_verified,
    is_promoted: !!r.is_promoted,
    rating_avg: Number(r.rating_avg),
    channels: channels.filter((c) => c.influencer_id === r.id).map(({ platform, handle, url, followers }) => ({ platform, handle, url, followers })),
    rates: rates.filter((c) => c.influencer_id === r.id).map(({ deliverable, price }) => ({ deliverable, price: Number(price) })),
  }));
}

export type DirectoryFilter = { q?: string; platform?: string; niche?: string; language?: string; band?: string; state?: string; verified?: boolean; sort?: string; limit?: number };

/** Public directory: approved creators only. Promoted creators float up (is_promoted, promo_weight), then the chosen sort. */
export async function directory(f: DirectoryFilter = {}): Promise<CreatorCard[]> {
  const where = ["i.status = 'approved'"];
  const p: unknown[] = [];
  if (f.q) {
    where.push("(i.display_name LIKE ? OR i.headline LIKE ? OR i.city LIKE ?)");
    const like = `%${f.q.replace(/[%_]/g, "")}%`;
    p.push(like, like, like);
  }
  if (f.platform) { where.push("EXISTS (SELECT 1 FROM sky_influencer_channels c WHERE c.influencer_id = i.id AND c.platform = ?)"); p.push(f.platform); }
  if (f.niche) { where.push("FIND_IN_SET(?, i.niches) > 0"); p.push(f.niche); }
  if (f.language) { where.push("FIND_IN_SET(?, i.languages) > 0"); p.push(f.language); }
  if (f.band) { where.push("i.followers_band = ?"); p.push(f.band); }
  if (f.state) { where.push("i.state = ?"); p.push(f.state); }
  if (f.verified) where.push("i.is_verified = 1");
  const order =
    f.sort === "followers" ? "i.followers_total DESC" : f.sort === "price" ? "(SELECT MIN(r.price) FROM sky_influencer_rates r WHERE r.influencer_id = i.id) ASC" : "i.rating_avg DESC, i.rating_count DESC";
  const rows = await query<CardRow>(
    `SELECT ${CARD_COLS} FROM sky_influencers i WHERE ${where.join(" AND ")}
     ORDER BY i.is_promoted DESC, i.promo_weight DESC, ${order}, i.id LIMIT ?`,
    [...p, Math.min(f.limit ?? 48, 100)],
  );
  return hydrate(rows);
}

export async function featuredCreators(limit = 6): Promise<CreatorCard[]> {
  const rows = await query<CardRow>(`SELECT ${CARD_COLS} FROM sky_influencers i WHERE i.status = 'approved' AND i.is_promoted = 1 ORDER BY i.promo_weight DESC, i.rating_avg DESC LIMIT ?`, [limit]);
  return hydrate(rows);
}

export async function directoryStates(): Promise<string[]> {
  const rows = await query<{ state: string }>("SELECT DISTINCT state FROM sky_influencers WHERE status = 'approved' AND state IS NOT NULL AND state <> '' ORDER BY state");
  return rows.map((r) => r.state);
}

export async function programmeStats() {
  const r = await one<{ creators: number; campaigns: number; paid: number }>(
    `SELECT (SELECT COUNT(*) FROM sky_influencers WHERE status = 'approved') AS creators,
            (SELECT COUNT(*) FROM sky_influencer_campaigns) AS campaigns,
            (SELECT COALESCE(SUM(net_amount), 0) FROM sky_influencer_ledger WHERE status = 'paid') AS paid`,
  );
  return { creators: Number(r?.creators ?? 0), campaigns: Number(r?.campaigns ?? 0), paid: Number(r?.paid ?? 0) };
}

export type PublicCreator = CreatorCard & { bio: string | null; samples: Sample[]; reviews: { rating: number; comment: string | null; brand_name: string | null; created_at: string }[] };
export async function creatorBySlug(slug: string): Promise<PublicCreator | null> {
  const rows = await query<CardRow & { bio: string | null }>(`SELECT ${CARD_COLS}, i.bio FROM sky_influencers i WHERE i.slug = ? AND i.status = 'approved'`, [slug]);
  const [c] = await hydrate(rows);
  if (!c) return null;
  const [samples, reviews] = await Promise.all([
    query<Sample>("SELECT id, kind, title, url FROM sky_influencer_samples WHERE influencer_id = ? ORDER BY id", [c.id]),
    query<{ rating: number; comment: string | null; brand_name: string | null; created_at: string }>(
      `SELECT r.rating, r.comment, camp.brand_name, r.created_at FROM sky_influencer_reviews r
       JOIN sky_influencer_engagements e ON e.id = r.engagement_id JOIN sky_influencer_campaigns camp ON camp.id = e.campaign_id
       WHERE r.influencer_id = ? ORDER BY r.id DESC LIMIT 6`,
      [c.id],
    ),
  ]);
  return { ...c, bio: rows[0]?.bio ?? null, samples, reviews };
}

/* ── The signed-in creator (every read filters by their own id) ──────────────────────────────── */
export type MyCreator = {
  id: number; owner_role: string; owner_id: number; slug: string; display_name: string; headline: string | null; bio: string | null; avatar_url: string | null;
  city: string | null; state: string | null; niches: string[]; languages: string[]; followers_total: number; followers_band: string;
  contact_email: string | null; contact_phone: string | null;
  status: "pending" | "approved" | "rejected" | "suspended"; is_verified: boolean; is_promoted: boolean; admin_note: string | null; decided_at: string | null;
  rating_avg: number; rating_count: number; campaigns_done: number; payout_method: "upi" | "bank" | null; payout_hint: string | null; applied_at: string;
  channels: Channel[]; rates: Rate[]; samples: Sample[];
};
export async function myCreator(role: string, uid: number): Promise<MyCreator | null> {
  const r = await one<Record<string, unknown>>("SELECT * FROM sky_influencers WHERE owner_role = ? AND owner_id = ?", [role, uid]);
  if (!r) return null;
  const id = Number(r.id);
  const [channels, rates, samples] = await Promise.all([
    query<Channel>("SELECT platform, handle, url, followers FROM sky_influencer_channels WHERE influencer_id = ? ORDER BY followers DESC", [id]),
    query<Rate>("SELECT deliverable, price FROM sky_influencer_rates WHERE influencer_id = ? ORDER BY price", [id]),
    query<Sample>("SELECT id, kind, title, url FROM sky_influencer_samples WHERE influencer_id = ? ORDER BY id", [id]),
  ]);
  return {
    ...(r as unknown as MyCreator),
    niches: csv(String(r.niches ?? "")),
    languages: csv(String(r.languages ?? "")),
    is_verified: !!r.is_verified,
    is_promoted: !!r.is_promoted,
    rating_avg: Number(r.rating_avg),
    channels,
    rates: rates.map((x) => ({ ...x, price: Number(x.price) })),
    samples,
  };
}

export type EngagementRow = {
  id: number; campaign_id: number; influencer_id: number; status: string; offer_amount: number; quote_amount: number | null; quote_note: string | null; quote_days: number | null;
  agreed_amount: number | null; fee_percent: number; funded: number; funded_at: string | null; approved_at: string | null; declined_reason: string | null; track_code: string; created_at: string; updated_at: string;
  title: string; brand_name: string; goal: string; product_link: string | null; deliverables: string; platforms: string; budget: number; deadline: string | null; usage_rights: string;
  pay_model: string; commission_pct: number; per_lead_amount: number; brief_text: string | null; brief_file_url: string | null;
  creator_name: string; creator_slug: string; creator_avatar: string | null; creator_rating: number; creator_rating_count: number; creator_verified: number; creator_followers: number;
  brand_role: string; brand_id: number; open_dispute: number; reviewed: number;
};
const ENG_SELECT = `e.id, e.campaign_id, e.influencer_id, e.status, e.offer_amount, e.quote_amount, e.quote_note, e.quote_days, e.agreed_amount, e.fee_percent, e.funded, e.funded_at,
  e.approved_at, e.declined_reason, e.track_code, e.created_at, e.updated_at, e.brand_role, e.brand_id,
  c.title, c.brand_name, c.goal, c.product_link, c.deliverables, c.platforms, c.budget, c.deadline, c.usage_rights, c.pay_model, c.commission_pct, c.per_lead_amount, c.brief_text, c.brief_file_url,
  i.display_name AS creator_name, i.slug AS creator_slug, i.avatar_url AS creator_avatar, i.rating_avg AS creator_rating, i.rating_count AS creator_rating_count, i.is_verified AS creator_verified, i.followers_total AS creator_followers,
  (SELECT COUNT(*) FROM sky_influencer_disputes d WHERE d.engagement_id = e.id AND d.status = 'open') AS open_dispute,
  (SELECT COUNT(*) FROM sky_influencer_reviews rv WHERE rv.engagement_id = e.id) AS reviewed`;
const ENG_FROM = "FROM sky_influencer_engagements e JOIN sky_influencer_campaigns c ON c.id = e.campaign_id JOIN sky_influencers i ON i.id = e.influencer_id";

const eng = (r: EngagementRow): EngagementRow => ({ ...r, offer_amount: Number(r.offer_amount), budget: Number(r.budget), quote_amount: r.quote_amount == null ? null : Number(r.quote_amount), agreed_amount: r.agreed_amount == null ? null : Number(r.agreed_amount), fee_percent: Number(r.fee_percent), creator_rating: Number(r.creator_rating) });

export async function creatorEngagements(influencerId: number): Promise<EngagementRow[]> {
  return (await query<EngagementRow>(`SELECT ${ENG_SELECT} ${ENG_FROM} WHERE e.influencer_id = ? ORDER BY e.updated_at DESC`, [influencerId])).map(eng);
}
export async function creatorEngagement(id: number, influencerId: number): Promise<EngagementRow | null> {
  const r = await one<EngagementRow>(`SELECT ${ENG_SELECT} ${ENG_FROM} WHERE e.id = ? AND e.influencer_id = ?`, [id, influencerId]);
  return r && eng(r);
}
export type BrandKey = { role: string; id: number };
export async function brandEngagement(id: number, b: BrandKey): Promise<EngagementRow | null> {
  const r = await one<EngagementRow>(`SELECT ${ENG_SELECT} ${ENG_FROM} WHERE e.id = ? AND e.brand_role = ? AND e.brand_id = ?`, [id, b.role, b.id]);
  return r && eng(r);
}

export type Deliverable = { id: number; engagement_id: number; kind: string; platform: string | null; link_url: string | null; file_url: string | null; caption: string | null; round_no: number; status: string; brand_feedback: string | null; submitted_at: string; reviewed_at: string | null };
export async function deliverables(engagementId: number): Promise<Deliverable[]> {
  return query<Deliverable>("SELECT * FROM sky_influencer_deliverables WHERE engagement_id = ? ORDER BY round_no, id", [engagementId]);
}
export type TimelineEvent = { id: number; actor: string; kind: string; note: string | null; created_at: string };
export async function timeline(engagementId: number): Promise<TimelineEvent[]> {
  return query<TimelineEvent>("SELECT id, actor, kind, note, created_at FROM sky_influencer_events WHERE engagement_id = ? ORDER BY id", [engagementId]);
}
export async function engagementStats(engagementId: number) {
  const r = await one<{ clicks: number; sales: number; leads: number; value: number }>(
    `SELECT (SELECT COUNT(*) FROM sky_influencer_clicks WHERE engagement_id = ?) AS clicks,
            (SELECT COUNT(*) FROM sky_influencer_conversions WHERE engagement_id = ? AND kind = 'sale') AS sales,
            (SELECT COUNT(*) FROM sky_influencer_conversions WHERE engagement_id = ? AND kind = 'lead') AS leads,
            (SELECT COALESCE(SUM(order_value), 0) FROM sky_influencer_conversions WHERE engagement_id = ? AND kind = 'sale') AS value`,
    [engagementId, engagementId, engagementId, engagementId],
  );
  return { clicks: Number(r?.clicks ?? 0), sales: Number(r?.sales ?? 0), leads: Number(r?.leads ?? 0), value: Number(r?.value ?? 0) };
}
export async function engagementPayment(engagementId: number, brand: BrandKey) {
  return one<{ id: number; status: string; total: number; mode: string }>(
    "SELECT id, status, total, mode FROM sky_payments WHERE purpose = 'influencer_campaign' AND ref_id = ? AND payer_role = ? AND payer_id = ? ORDER BY id DESC LIMIT 1",
    [String(engagementId), brand.role, brand.id],
  );
}
export async function disputesFor(engagementId: number) {
  return query<{ id: number; raised_by: string; reason: string; status: string; outcome: string | null; resolution: string | null; created_at: string }>(
    "SELECT id, raised_by, reason, status, outcome, resolution, created_at FROM sky_influencer_disputes WHERE engagement_id = ? ORDER BY id DESC",
    [engagementId],
  );
}
export async function reviewFor(engagementId: number) {
  return one<{ rating: number; comment: string | null }>("SELECT rating, comment FROM sky_influencer_reviews WHERE engagement_id = ?", [engagementId]);
}

/* ── Creator earnings ───────────────────────────────────────────────────────────────────────── */
export type LedgerRow = { id: number; engagement_id: number | null; kind: string; gross_amount: number; fee_amount: number; net_amount: number; status: "pending" | "approved" | "paid" | "void"; note: string | null; payout_ref: string | null; paid_at: string | null; created_at: string; title: string | null };
export async function creatorLedger(influencerId: number): Promise<{ rows: LedgerRow[]; pending: number; approved: number; paid: number }> {
  const rows = (
    await query<LedgerRow>(
      `SELECT l.id, l.engagement_id, l.kind, l.gross_amount, l.fee_amount, l.net_amount, l.status, l.note, l.payout_ref, l.paid_at, l.created_at, c.title
       FROM sky_influencer_ledger l LEFT JOIN sky_influencer_engagements e ON e.id = l.engagement_id LEFT JOIN sky_influencer_campaigns c ON c.id = e.campaign_id
       WHERE l.influencer_id = ? ORDER BY l.id DESC LIMIT 200`,
      [influencerId],
    )
  ).map((r) => ({ ...r, gross_amount: Number(r.gross_amount), fee_amount: Number(r.fee_amount), net_amount: Number(r.net_amount) }));
  const sum = (s: string) => rows.filter((r) => r.status === s).reduce((n, r) => n + r.net_amount, 0);
  return { rows, pending: sum("pending"), approved: sum("approved"), paid: sum("paid") };
}

/* ── Brand side ─────────────────────────────────────────────────────────────────────────────── */
export type BrandCampaign = { id: number; title: string; goal: string; budget: number; deadline: string | null; status: string; pay_model: string; created_at: string; creators: number; quoted: number; hired: number; funded: number; done: number };
export async function brandCampaigns(b: BrandKey): Promise<BrandCampaign[]> {
  const rows = await query<BrandCampaign>(
    `SELECT c.id, c.title, c.goal, c.budget, c.deadline, c.status, c.pay_model, c.created_at,
       COUNT(e.id) AS creators,
       COALESCE(SUM(e.status = 'quoted'), 0) AS quoted,
       COALESCE(SUM(e.status IN ('accepted','in_review','revision','approved','completed')), 0) AS hired,
       COALESCE(SUM(e.funded), 0) AS funded,
       COALESCE(SUM(e.status IN ('approved','completed')), 0) AS done
     FROM sky_influencer_campaigns c LEFT JOIN sky_influencer_engagements e ON e.campaign_id = c.id
     WHERE c.brand_role = ? AND c.brand_id = ? GROUP BY c.id ORDER BY c.id DESC`,
    [b.role, b.id],
  );
  return rows.map((r) => ({ ...r, budget: Number(r.budget), creators: Number(r.creators), quoted: Number(r.quoted), hired: Number(r.hired), funded: Number(r.funded), done: Number(r.done) }));
}
export async function brandCampaign(id: number, b: BrandKey) {
  const c = await one<{ id: number; title: string; goal: string; brand_name: string; product_link: string | null; deliverables: string; platforms: string; budget: number; deadline: string | null; usage_rights: string; pay_model: string; commission_pct: number; per_lead_amount: number; brief_text: string | null; brief_file_url: string | null; status: string; created_at: string }>(
    "SELECT id, title, goal, brand_name, product_link, deliverables, platforms, budget, deadline, usage_rights, pay_model, commission_pct, per_lead_amount, brief_text, brief_file_url, status, created_at FROM sky_influencer_campaigns WHERE id = ? AND brand_role = ? AND brand_id = ?",
    [id, b.role, b.id],
  );
  if (!c) return null;
  const engagements = (await query<EngagementRow>(`SELECT ${ENG_SELECT} ${ENG_FROM} WHERE e.campaign_id = ? AND e.brand_role = ? AND e.brand_id = ? ORDER BY e.id`, [id, b.role, b.id])).map(eng);
  return { ...c, budget: Number(c.budget), commission_pct: Number(c.commission_pct), per_lead_amount: Number(c.per_lead_amount), engagements };
}
export async function brandRequests(b: BrandKey) {
  return query<{ id: number; goal: string | null; budget: number | null; status: string; notes: string | null; created_at: string }>(
    "SELECT id, goal, budget, status, notes, created_at FROM sky_influencer_requests WHERE brand_role = ? AND brand_id = ? ORDER BY id DESC LIMIT 10",
    [b.role, b.id],
  );
}
/** For the brand's own "already briefed" markers. */
export async function brandedCreatorIds(b: BrandKey): Promise<number[]> {
  const rows = await query<{ influencer_id: number }>("SELECT DISTINCT influencer_id FROM sky_influencer_engagements WHERE brand_role = ? AND brand_id = ? AND status NOT IN ('declined','cancelled')", [b.role, b.id]);
  return rows.map((r) => r.influencer_id);
}

/* ── Admin ──────────────────────────────────────────────────────────────────────────────────── */
export type AdminCreator = CreatorCard & { owner_role: string; owner_id: number; status: string; admin_note: string | null; contact_email: string | null; applied_at: string; bio: string | null; promo_weight: number; consent_at: string | null; payout_hint: string | null; samples: Sample[]; consent_ok: boolean };
export async function adminCreators(status?: string): Promise<AdminCreator[]> {
  const rows = await query<CardRow & { owner_role: string; owner_id: number; status: string; admin_note: string | null; contact_email: string | null; applied_at: string; bio: string | null; promo_weight: number; consent_at: string | null; payout_hint: string | null }>(
    `SELECT ${CARD_COLS}, i.owner_role, i.owner_id, i.status, i.admin_note, i.contact_email, i.applied_at, i.bio, i.promo_weight, i.consent_at, i.payout_hint
     FROM sky_influencers i ${status ? "WHERE i.status = ?" : ""} ORDER BY i.applied_at DESC LIMIT 300`,
    status ? [status] : [],
  );
  const cards = await hydrate(rows);
  const samples = rows.length ? await query<Sample & { influencer_id: number }>("SELECT id, influencer_id, kind, title, url FROM sky_influencer_samples WHERE influencer_id IN (?)", [rows.map((r) => r.id)]) : [];
  return cards.map((c, i) => ({ ...c, ...pick(rows[i]!), promo_weight: Number(rows[i]!.promo_weight), samples: samples.filter((s) => s.influencer_id === c.id), consent_ok: !!rows[i]!.consent_at }));
}
const pick = (r: { owner_role: string; owner_id: number; status: string; admin_note: string | null; contact_email: string | null; applied_at: string; bio: string | null; consent_at: string | null; payout_hint: string | null }) => ({
  owner_role: r.owner_role, owner_id: r.owner_id, status: r.status, admin_note: r.admin_note, contact_email: r.contact_email, applied_at: r.applied_at, bio: r.bio, consent_at: r.consent_at, payout_hint: r.payout_hint,
});
export async function adminCounts() {
  const r = await one<{ pending: number; disputes: number; payouts: number; requests: number }>(
    `SELECT (SELECT COUNT(*) FROM sky_influencers WHERE status = 'pending') AS pending,
            (SELECT COUNT(*) FROM sky_influencer_disputes WHERE status = 'open') AS disputes,
            (SELECT COUNT(DISTINCT influencer_id) FROM sky_influencer_ledger WHERE status = 'approved') AS payouts,
            (SELECT COUNT(*) FROM sky_influencer_requests WHERE status IN ('requested','assigned')) AS requests`,
  );
  return { pending: Number(r?.pending ?? 0), disputes: Number(r?.disputes ?? 0), payouts: Number(r?.payouts ?? 0), requests: Number(r?.requests ?? 0) };
}
export async function adminCampaigns() {
  return query<{ id: number; title: string; brand_name: string; brand_role: string; budget: number; pay_model: string; status: string; created_at: string; creators: number; funded: number; hired: number; done: number }>(
    `SELECT c.id, c.title, c.brand_name, c.brand_role, c.budget, c.pay_model, c.status, c.created_at, COUNT(e.id) AS creators, COALESCE(SUM(e.funded), 0) AS funded,
            COALESCE(SUM(e.status IN ('accepted','in_review','revision','approved','completed')), 0) AS hired, COALESCE(SUM(e.status IN ('approved','completed')), 0) AS done
     FROM sky_influencer_campaigns c LEFT JOIN sky_influencer_engagements e ON e.campaign_id = c.id GROUP BY c.id ORDER BY c.id DESC LIMIT 200`,
  );
}
export async function adminDisputes() {
  return query<{ id: number; engagement_id: number; raised_by: string; reason: string; status: string; outcome: string | null; resolution: string | null; created_at: string; title: string; brand_name: string; creator_name: string; agreed_amount: number | null }>(
    `SELECT d.id, d.engagement_id, d.raised_by, d.reason, d.status, d.outcome, d.resolution, d.created_at, c.title, c.brand_name, i.display_name AS creator_name, e.agreed_amount
     FROM sky_influencer_disputes d JOIN sky_influencer_engagements e ON e.id = d.engagement_id JOIN sky_influencer_campaigns c ON c.id = e.campaign_id JOIN sky_influencers i ON i.id = e.influencer_id
     ORDER BY d.status = 'open' DESC, d.id DESC LIMIT 100`,
  );
}
export type PayoutGroup = { influencer_id: number; display_name: string; payout_method: string | null; payout_hint: string | null; approved: number; pending: number; rows: number; held: number };
export async function adminPayouts(): Promise<PayoutGroup[]> {
  const rows = await query<PayoutGroup>(
    `SELECT i.id AS influencer_id, i.display_name, i.payout_method, i.payout_hint,
            COALESCE(SUM(CASE WHEN l.status = 'approved' THEN l.net_amount END), 0) AS approved,
            COALESCE(SUM(CASE WHEN l.status = 'pending' THEN l.net_amount END), 0) AS pending,
            COALESCE(SUM(l.status = 'approved'), 0) AS rows,
            (SELECT COUNT(*) FROM sky_influencer_disputes d JOIN sky_influencer_engagements e2 ON e2.id = d.engagement_id WHERE e2.influencer_id = i.id AND d.status = 'open') AS held
     FROM sky_influencers i JOIN sky_influencer_ledger l ON l.influencer_id = i.id AND l.status IN ('approved','pending')
     GROUP BY i.id HAVING approved > 0 OR pending > 0 ORDER BY approved DESC`,
  );
  return rows.map((r) => ({ ...r, approved: Number(r.approved), pending: Number(r.pending), rows: Number(r.rows), held: Number(r.held) }));
}
export async function adminPaidHistory() {
  return query<{ id: number; display_name: string; net_amount: number; payout_ref: string | null; paid_at: string | null; title: string | null }>(
    `SELECT l.id, i.display_name, l.net_amount, l.payout_ref, l.paid_at, c.title FROM sky_influencer_ledger l JOIN sky_influencers i ON i.id = l.influencer_id
     LEFT JOIN sky_influencer_engagements e ON e.id = l.engagement_id LEFT JOIN sky_influencer_campaigns c ON c.id = e.campaign_id
     WHERE l.status = 'paid' ORDER BY l.paid_at DESC LIMIT 40`,
  );
}
export async function adminRequests() {
  return query<{ id: number; brand_role: string; brand_name: string; goal: string | null; budget: number | null; niches: string; platforms: string; notes: string | null; phone: string | null; status: string; routed_ref: string | null; staff_note: string | null; created_at: string }>(
    "SELECT id, brand_role, brand_name, goal, budget, niches, platforms, notes, phone, status, routed_ref, staff_note, created_at FROM sky_influencer_requests ORDER BY status IN ('closed') , id DESC LIMIT 100",
  );
}

import "server-only";
import { createHash } from "node:crypto";
import { exec, one, query } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { allow } from "@/lib/rateLimit";
import { resolveImage } from "@/lib/media";
import { getServableAds, recordClick as recordSellerClick, recordImpressions as recordSellerImpressions } from "@/features/seller/ads/serve";
import type { AdPlacement } from "@/features/seller/ads/queries";
import { afterCharge, chargeCampaign, emitEvent, tellStaff, todayStr } from "./core";
import { getAdSettings } from "./settings";
import { parseTargeting, type AdFormat, type PriceModel, type Targeting } from "./types";

// Serving + tracking for Sky Ads.
//   const ads = await getAds("category_top", { categoryId: 12, query: "desk lamp", viewer: { role: "guest" }, visitor })
// Every ad is labelled "Sponsored". Sky Ads campaigns and Seller Hub CPC campaigns (src/features/seller/ads) are served from one place;
// brands/products that already hold a live highlight (src/features/visibility) in the matching place are not shown twice.
// Billing: cpm = rate/1000 per counted view, cpc = rate per valid click, flat_day = rate once on the first counted view of each day.
// The browser never sends a price: every charge is computed here from the stored campaign rate.

export type AdCtx = {
  query?: string;
  /** Extra page text for keyword targeting (e.g. a blog post title). */
  terms?: string;
  categoryId?: number;
  state?: string;
  city?: string;
  viewer?: { role: string; id?: number };
  visitor?: string;
  limit?: number;
};

export type ServedAd = {
  /** "n-12" = Sky Ads campaign, "s-5" = Seller Hub campaign. */
  ref: string;
  source: "sky" | "seller";
  format: AdFormat;
  headline: string;
  body: string;
  cta: string;
  image: string | null;
  video: string | null;
  advertiser: string;
  w: number;
  h: number;
  label: "Sponsored";
};

const LEGACY: Record<string, AdPlacement> = { home_hero: "home", home_rail: "home", category_top: "category", search_top: "search", panel_seller: "seller_corner" };

type Cand = {
  id: number; advertiser_id: number; name: string; slot_key: string; format: AdFormat; headline: string; body: string; cta_label: string; image_path: string | null; video_path: string | null;
  link_url: string; target_type: "none" | "brand" | "product"; target_role: string; target_id: number; price_model: PriceModel; rate: number; budget_total: number; daily_budget: number;
  freq_cap: number; targeting: string | null; spend: number; today_spend: number; adv_name: string; owner_role: string; owner_id: number;
};

export async function getAds(slotKey: string, ctx: AdCtx = {}): Promise<ServedAd[]> {
  try {
    if (!(await flag("advertising", true))) return [];
    const slot = await one<{ slot_key: string; max_ads: number; width: number; height: number; highlight_slot: string; formats: string }>("SELECT slot_key, max_ads, width, height, highlight_slot, formats FROM sky_ad_slots WHERE slot_key = ? AND is_active = 1", [slotKey]);
    if (!slot) return [];
    const want = Math.max(1, Math.min(ctx.limit ?? slot.max_ads, slot.max_ads));
    const s = await getAdSettings();

    const rows = await query<Cand>(
      `SELECT c.id, c.advertiser_id, c.name, c.slot_key, c.format, c.headline, c.body, c.cta_label, c.image_path, c.video_path, c.link_url, c.target_type, c.target_role, c.target_id,
              c.price_model, c.rate, c.budget_total, c.daily_budget, c.freq_cap, c.targeting, c.spend,
              COALESCE((SELECT d.spend FROM sky_ad_stats_daily d WHERE d.campaign_id = c.id AND d.day = CURDATE()), 0) AS today_spend,
              a.name AS adv_name, a.owner_role, a.owner_id
       FROM sky_ad_campaigns c JOIN sky_ad_advertisers a ON a.id = c.advertiser_id
       WHERE c.slot_key = ? AND c.status = 'approved' AND c.start_date <= CURDATE() AND (c.end_date IS NULL OR c.end_date >= CURDATE())
         AND c.spend < c.budget_total AND a.status = 'active' AND a.balance > 0
       ORDER BY c.id DESC LIMIT 120`,
      [slotKey],
    );

    let list = rows.filter((c) => Number(c.today_spend) < Number(c.daily_budget) && (c.price_model !== "flat_day" || Number(c.rate) <= Number(c.daily_budget)));
    const v = ctx.viewer ?? { role: "guest" };
    // never show a business its own ads
    list = list.filter((c) => !(v.id && c.owner_role === v.role && Number(c.owner_id) === v.id));

    // targeting: every dimension an advertiser filled in must match what we know about this page / viewer
    const text = `${ctx.query ?? ""} ${ctx.terms ?? ""}`.toLowerCase();
    let plan: string | null | undefined;
    const planOf = async () => {
      if (plan !== undefined) return plan;
      plan = v.role === "entrepreneur" && v.id ? (await one<{ p: string | null }>("SELECT LOWER(COALESCE(NULLIF(sky_plan, ''), subscription_plan)) AS p FROM eb_vendor_list WHERE id = ?", [v.id]))?.p ?? null : null;
      return plan;
    };
    const keep: Cand[] = [];
    for (const c of list) {
      const t: Targeting = parseTargeting(c.targeting);
      if (t.keywords?.length && !t.keywords.some((k) => text.includes(k))) continue;
      if (t.categories?.length && !(ctx.categoryId && t.categories.includes(ctx.categoryId))) continue;
      if (t.states?.length && !(ctx.state && t.states.includes(ctx.state.toLowerCase()))) continue;
      if (t.cities?.length && !(ctx.city && t.cities.includes(ctx.city.toLowerCase()))) continue;
      if (t.roles?.length && !t.roles.includes(v.role)) continue;
      if (t.plans?.length && !t.plans.includes((await planOf()) ?? "")) continue;
      keep.push(c);
    }
    list = keep;

    // do not double up on something that already holds a live highlight in the matching place
    if (s.skip_highlighted && slot.highlight_slot && list.some((c) => c.target_type !== "none")) {
      const hl = await query<{ target_type: string; target_role: string; target_id: number }>(
        `SELECT target_type, target_role, target_id FROM sky_highlights WHERE is_active = 1 AND target_type IN ('brand','product')
           AND (starts_at IS NULL OR starts_at <= NOW()) AND (ends_at IS NULL OR ends_at >= NOW()) AND (slot = ? OR slot = '')`,
        [slot.highlight_slot],
      ).catch(() => []);
      const hit = (c: Cand) => hl.some((h) => h.target_type === c.target_type && Number(h.target_id) === Number(c.target_id) && (c.target_type === "product" || h.target_role === c.target_role));
      list = list.filter((c) => c.target_type === "none" || !hit(c));
    }

    // frequency cap per visitor per day
    if (ctx.visitor && list.length) {
      const seen = await query<{ campaign_id: number; n: number }>("SELECT campaign_id, n FROM sky_ad_freq WHERE visitor = ? AND day = CURDATE() AND campaign_id IN (?)", [ctx.visitor, list.map((c) => c.id)]);
      const m = new Map(seen.map((x) => [x.campaign_id, Number(x.n)]));
      list = list.filter((c) => !c.freq_cap || (m.get(c.id) ?? 0) < c.freq_cap);
    }

    // weighted shuffle: a higher negotiated rate and an under-spent day both raise the chance of being shown
    const avg = list.length ? list.reduce((a, c) => a + Number(c.rate), 0) / list.length : 1;
    const scored = list.map((c) => ({ c, k: Math.random() * (0.5 + (avg ? Number(c.rate) / avg : 1)) * (0.5 + Math.max(0, 1 - Number(c.today_spend) / Math.max(1, Number(c.daily_budget)))) }));
    scored.sort((a, b) => b.k - a.k);
    const out: ServedAd[] = scored.slice(0, want).map(({ c }) => ({
      ref: `n-${c.id}`, source: "sky", format: c.format, headline: c.headline || c.name, body: c.body, cta: c.cta_label || "Learn more",
      image: c.format === "text" ? null : resolveImage(c.image_path), video: c.format === "video" ? c.video_path : null, advertiser: c.adv_name, w: slot.width, h: slot.height, label: "Sponsored",
    }));

    // Seller Hub CPC ads fill what is left (existing system, existing billing)
    const legacy = LEGACY[slotKey];
    if (s.legacy_seller_ads && legacy && out.length < want) {
      const extra = await getServableAds({ placement: legacy, limit: want - out.length, exclude: v.id && (v.role === "vendor" || v.role === "retailer") ? { role: v.role, id: v.id } : undefined }).catch(() => []);
      for (const a of extra)
        out.push({ ref: `s-${a.id}`, source: "seller", format: a.type === "video" ? "video" : "image", headline: a.headline, body: "", cta: "See it", image: a.image, video: a.video, advertiser: "", w: slot.width, h: slot.height, label: "Sponsored" });
    }
    return out;
  } catch {
    return []; // ads must never break a page
  }
}

/* ── Who is looking (hashed — no personal data is stored) ──────────────────────────────────────────── */
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|httpclient|monitor|scan/i;
export type Who = { ip: string; ua: string; vid: string; session?: { role: string; id: number } | null };
export const isBot = (ua: string) => !ua || BOT.test(ua);
export const visitorHash = (vid: string, ip: string, ua: string) => createHash("sha256").update(`ad|${vid}|${ip}|${ua}`).digest("hex").slice(0, 16);
const ipHash = (ip: string) => createHash("sha256").update(`adip|${ip}`).digest("hex").slice(0, 16);

const parseRef = (ref: string): { kind: "n" | "s"; id: number } | null => {
  const m = /^([ns])-(\d{1,9})$/.exec(ref);
  return m ? { kind: m[1] as "n" | "s", id: Number(m[2]) } : null;
};

/** Counts views the visitor really saw. Returns how many were counted. */
export async function recordImpressions(refs: string[], who: Who): Promise<number> {
  if (isBot(who.ua) || !allow(`adimp:${who.ip}`, 90, 60_000)) return 0;
  if (!(await flag("advertising", true))) return 0;
  const parsed = [...new Set(refs)].map(parseRef).filter((x): x is NonNullable<typeof x> => Boolean(x)).slice(0, 12);
  const visitor = visitorHash(who.vid, who.ip, who.ua);
  let counted = 0;
  const sellerIds: number[] = [];
  for (const p of parsed) {
    if (p.kind === "s") {
      if (allow(`adimps:${visitor}:${p.id}`, 1, 30 * 60_000)) sellerIds.push(p.id);
      continue;
    }
    const c = await one<{ id: number; advertiser_id: number; status: string; price_model: PriceModel; rate: number; freq_cap: number; owner_role: string; owner_id: number }>(
      `SELECT c.id, c.advertiser_id, c.status, c.price_model, c.rate, c.freq_cap, a.owner_role, a.owner_id
       FROM sky_ad_campaigns c JOIN sky_ad_advertisers a ON a.id = c.advertiser_id
       WHERE c.id = ? AND c.status = 'approved' AND c.start_date <= CURDATE() AND (c.end_date IS NULL OR c.end_date >= CURDATE()) AND c.spend < c.budget_total`,
      [p.id],
    );
    if (!c) continue;
    if (who.session && who.session.role === c.owner_role && who.session.id === Number(c.owner_id)) continue; // your own ad
    // never above the daily frequency cap, and no refresh storms
    const cap = c.freq_cap || 1000;
    const seen = await one<{ n: number }>("SELECT n FROM sky_ad_freq WHERE campaign_id = ? AND visitor = ? AND day = CURDATE()", [c.id, visitor]);
    if (Number(seen?.n ?? 0) >= cap) continue;
    if (!allow(`adimp1:${visitor}:${c.id}`, 1, 20_000)) continue;
    await exec("INSERT INTO sky_ad_freq (campaign_id, visitor, day, n) VALUES (?, ?, CURDATE(), 1) ON DUPLICATE KEY UPDATE n = n + 1", [c.id, visitor]);
    const day = todayStr();
    await exec("INSERT INTO sky_ad_stats_daily (campaign_id, day) VALUES (?, ?) ON DUPLICATE KEY UPDATE day = day", [c.id, day]);
    let cost = 0;
    if (c.price_model === "cpm") cost = Number(c.rate) / 1000;
    if (c.price_model === "flat_day") {
      const first = await exec("UPDATE sky_ad_stats_daily SET flat_charged = 1 WHERE campaign_id = ? AND day = ? AND flat_charged = 0", [c.id, day]);
      cost = first.affectedRows ? Number(c.rate) : 0;
      if (first.affectedRows && !(await chargeCampaign(c, cost, day))) {
        await exec("UPDATE sky_ad_stats_daily SET flat_charged = 0 WHERE campaign_id = ? AND day = ?", [c.id, day]);
        await afterCharge(c.id);
        continue;
      }
    } else if (cost > 0 && !(await chargeCampaign(c, cost, day))) {
      await afterCharge(c.id);
      continue;
    }
    await exec("UPDATE sky_ad_campaigns SET impressions = impressions + 1 WHERE id = ?", [c.id]);
    await exec("UPDATE sky_ad_stats_daily SET impressions = impressions + 1 WHERE campaign_id = ? AND day = ?", [c.id, day]);
    counted++;
    if (cost > 0) await afterCharge(c.id);
  }
  if (sellerIds.length) {
    await recordSellerImpressions(sellerIds).catch(() => undefined);
    counted += sellerIds.length;
  }
  return counted;
}

export type ClickResult = { dest: string; charged: number; valid: boolean; reason?: string };
const safeDest = (u: string | null | undefined) => (u && (/^\/(?!\/)/.test(u) || /^https:\/\/[^\s]+$/i.test(u)) ? u : "/");

/** A visitor clicked an ad. Always returns where to send them; only valid, de-duplicated clicks are charged. */
export async function recordClick(ref: string, who: Who): Promise<ClickResult> {
  const p = parseRef(ref);
  if (!p) return { dest: "/", charged: 0, valid: false, reason: "unknown" };
  const visitor = visitorHash(who.vid, who.ip, who.ua);
  if (p.kind === "s") {
    // Seller Hub campaigns bill through their own tracker; we only add the same bot / repeat-click protection.
    const bot = isBot(who.ua) || !allow(`adclks:${visitor}:${p.id}`, 1, 60 * 60_000);
    if (bot) {
      const c = await one<{ link_url: string | null; product_id: number | null }>("SELECT link_url, product_id FROM seller_ad_campaigns WHERE id = ?", [p.id]);
      return { dest: c?.link_url ? safeDest(c.link_url) : c?.product_id ? `/shop/p/${c.product_id}` : "/shop", charged: 0, valid: false, reason: "duplicate" };
    }
    return { dest: safeDest(await recordSellerClick(p.id)), charged: 0, valid: true };
  }
  const c = await one<{ id: number; advertiser_id: number; name: string; status: string; price_model: PriceModel; rate: number; link_url: string; clicks: number; impressions: number; owner_role: string; owner_id: number }>(
    `SELECT c.id, c.advertiser_id, c.name, c.status, c.price_model, c.rate, c.link_url, c.clicks, c.impressions, a.owner_role, a.owner_id
     FROM sky_ad_campaigns c JOIN sky_ad_advertisers a ON a.id = c.advertiser_id WHERE c.id = ?`,
    [p.id],
  );
  if (!c) return { dest: "/", charged: 0, valid: false, reason: "unknown" };
  const dest = safeDest(c.link_url);
  const log = (valid: boolean, reason: string | null, charged = 0) =>
    exec("INSERT INTO sky_ad_clicks (campaign_id, visitor, ip_hash, valid, reason, charged) VALUES (?, ?, ?, ?, ?, ?)", [c.id, visitor, ipHash(who.ip), valid ? 1 : 0, reason, charged]).catch(() => undefined);
  const reject = async (reason: string): Promise<ClickResult> => {
    await log(false, reason);
    await exec("INSERT INTO sky_ad_stats_daily (campaign_id, day, invalid_clicks) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE invalid_clicks = invalid_clicks + 1", [c.id, todayStr()]).catch(() => undefined);
    return { dest, charged: 0, valid: false, reason };
  };

  if (isBot(who.ua)) return reject("bot");
  if (c.status !== "approved") return { dest, charged: 0, valid: false, reason: "inactive" };
  if (who.session && who.session.role === c.owner_role && who.session.id === Number(c.owner_id)) return { dest, charged: 0, valid: false, reason: "self" };
  if (!(await flag("advertising", true))) return { dest, charged: 0, valid: false, reason: "off" };
  const s = await getAdSettings();
  const dup = await one<{ id: number }>("SELECT id FROM sky_ad_clicks WHERE campaign_id = ? AND visitor = ? AND valid = 1 AND created_at >= NOW() - INTERVAL ? MINUTE LIMIT 1", [c.id, visitor, Math.max(1, s.click_dedupe_minutes)]);
  if (dup) return reject("duplicate");
  const ip = ipHash(who.ip);
  const burst = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_ad_clicks WHERE campaign_id = ? AND ip_hash = ? AND created_at >= NOW() - INTERVAL 10 MINUTE", [c.id, ip]);
  if (Number(burst?.n ?? 0) >= s.click_burst_limit) {
    await raiseFlag({ campaignId: c.id, advertiserId: c.advertiser_id, kind: "click_burst", severity: "medium", detail: `${Number(burst?.n)}+ clicks from one network in 10 minutes on “${c.name}”`, dedupe: `burst:${c.id}:${ip}:${todayStr()}`, name: c.name });
    return reject("burst");
  }

  let charged = 0;
  if (c.price_model === "cpc") {
    charged = await chargeCampaign(c, Number(c.rate));
    if (!charged) {
      await afterCharge(c.id);
      return reject("no_balance");
    }
  }
  await log(true, null, charged);
  const day = todayStr();
  await exec("UPDATE sky_ad_campaigns SET clicks = clicks + 1 WHERE id = ?", [c.id]);
  await exec("INSERT INTO sky_ad_stats_daily (campaign_id, day, clicks) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE clicks = clicks + 1", [c.id, day]);
  if (charged) await afterCharge(c.id);
  if ((Number(c.clicks) + 1) % 25 === 0) await checkCtr(c.id).catch(() => undefined);
  return { dest, charged, valid: true };
}

/* ── Fraud flags ──────────────────────────────────────────────────────────────────────────────────── */
export async function raiseFlag(f: { campaignId: number | null; advertiserId: number | null; kind: string; severity: "low" | "medium" | "high"; detail: string; dedupe: string; name?: string }) {
  const r = await exec("INSERT IGNORE INTO sky_ad_flags (campaign_id, advertiser_id, kind, severity, detail, dedupe_key) VALUES (?, ?, ?, ?, ?, ?)", [f.campaignId, f.advertiserId, f.kind, f.severity, f.detail.slice(0, 255), f.dedupe.slice(0, 80)]);
  if (r.affectedRows) {
    await emitEvent("ad.fraud.flagged", { campaignId: f.campaignId, advertiserId: f.advertiserId, kind: f.kind, severity: f.severity });
    await tellStaff(`Ad flagged: ${f.name ?? `campaign #${f.campaignId}`}`, f.detail, "/admin/ads?tab=fraud", `adflag:${f.dedupe}`);
  }
  return r.affectedRows > 0;
}

/** A click-through rate that is too good to be true (needs 200+ views). */
export async function checkCtr(campaignId: number): Promise<boolean> {
  const s = await getAdSettings();
  const c = await one<{ id: number; advertiser_id: number; name: string; impressions: number; clicks: number }>("SELECT id, advertiser_id, name, impressions, clicks FROM sky_ad_campaigns WHERE id = ?", [campaignId]);
  if (!c || Number(c.impressions) < 200) return false;
  const rate = (Number(c.clicks) / Number(c.impressions)) * 100;
  if (rate <= s.ctr_flag_percent) return false;
  return raiseFlag({ campaignId: c.id, advertiserId: c.advertiser_id, kind: "high_ctr", severity: "high", detail: `Click-through rate is ${rate.toFixed(1)}% (${c.clicks} clicks on ${c.impressions} views) — normal is under ${s.ctr_flag_percent}%`, dedupe: `ctr:${c.id}:${Math.floor(Number(c.clicks) / 50)}`, name: c.name });
}

/** Housekeeping: purge old rows. Safe to call often (admin overview calls it). */
export async function purgeAdLogs() {
  await exec("DELETE FROM sky_ad_freq WHERE day < CURDATE() - INTERVAL 2 DAY").catch(() => undefined);
  await exec("DELETE FROM sky_ad_clicks WHERE created_at < NOW() - INTERVAL 60 DAY").catch(() => undefined);
}

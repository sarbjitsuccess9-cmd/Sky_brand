import "server-only";
import { exec, one } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { field } from "@/lib/utils";
import { AD_VIDEOS } from "@/features/seller/ads/queries";
import { getAdSettings } from "./settings";
import { todayStr } from "./core";
import { AD_FORMATS, containsContact, PRICE_MODELS, type AdFormat, type AdvertiserRow, type CampaignRow, type PriceModel, type SlotRow, type Targeting } from "./types";

// Reading + saving one campaign form. Shared by the advertiser portal (own advertiser) and Admin → Advertising (on behalf of anyone).

export type ParsedCampaign = {
  name: string; slot: SlotRow; format: AdFormat; headline: string; body: string; cta: string; link: string; image: string | null; video: string | null;
  targetType: "none" | "brand" | "product"; targetRole: string; targetId: number; model: PriceModel; rate: number;
  budget: number; daily: number; start: string; end: string | null; freq: number; targeting: Targeting;
};

const CTA_OK = /^[\p{L}\p{N} !?'’&+-]{2,30}$/u;
const list = (s: string, lower = true) => [...new Set(s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map((x) => (lower ? x.toLowerCase() : x)).map((x) => x.slice(0, 60)))].slice(0, 40);

async function ownsProduct(a: Pick<AdvertiserRow, "owner_role" | "owner_id">, id: number) {
  const col = a.owner_role === "entrepreneur" ? "eb_vendor_id" : a.owner_role === "vendor" ? "vendor_id" : a.owner_role === "retailer" ? "b_vendor_id" : null;
  if (!col) return null;
  return one<{ id: number; name: string; image_path: string | null }>(`SELECT id, name, image_path FROM product_list WHERE id = ? AND ${col} = ? AND delete_flag = 0`, [id, a.owner_id]);
}

export async function readCampaignForm(
  fd: FormData,
  o: { advertiser: AdvertiserRow; staff: boolean; slots: SlotRow[]; existing?: CampaignRow | null },
): Promise<{ ok: true; v: ParsedCampaign } | { ok: false; error: string }> {
  const s = await getAdSettings();
  const bad = (error: string) => ({ ok: false as const, error });
  const name = field(fd, "name").slice(0, 160);
  if (name.length < 3) return bad("Give the campaign a name (3+ characters).");
  const slot = o.slots.find((x) => x.slot_key === field(fd, "slot_key") && x.is_active) ?? null;
  if (!slot) return bad("Pick where the ad should appear.");
  const f = field(fd, "format");
  const format = (AD_FORMATS as readonly string[]).includes(f) ? (f as AdFormat) : "image";
  if (!slot.formats.split(",").includes(format)) return bad(`“${slot.label}” shows ${slot.formats.replace(/,/g, " / ")} ads — pick one of those.`);

  const headline = field(fd, "headline").slice(0, 120);
  const body = field(fd, "body").slice(0, 240);
  const cta = field(fd, "cta_label").slice(0, 30) || "Learn more";
  if (headline.length < 4) return bad("Write a headline (4+ characters) — it is the first thing people read.");
  if (!CTA_OK.test(cta)) return bad("The button text can only contain letters, numbers and simple punctuation.");
  const leak = containsContact(`${headline} ${body} ${cta}`);
  if (leak) return bad(`Ads can’t contain ${leak}. Customers reach you through Sky Brand chat, never directly — remove it and try again.`);
  if (headline.length > 12 && headline === headline.toUpperCase() && /[A-Z]{8}/.test(headline)) return bad("Please don’t write the headline in capital letters only.");

  // what is promoted
  let targetType: "none" | "brand" | "product" = "none";
  let targetRole = "";
  let targetId = 0;
  let productImage: string | null = null;
  const promote = field(fd, "promote");
  if (promote === "brand" && ["entrepreneur", "vendor", "retailer"].includes(o.advertiser.owner_role)) {
    targetType = "brand";
    targetRole = o.advertiser.owner_role;
    targetId = o.advertiser.owner_id;
  } else if (promote === "product") {
    const pid = Number(field(fd, "product_id")) || 0;
    if (o.staff && !["entrepreneur", "vendor", "retailer"].includes(o.advertiser.owner_role)) {
      if (pid && (await one("SELECT id FROM product_list WHERE id = ? AND delete_flag = 0", [pid]))) { targetType = "product"; targetId = pid; }
    } else {
      const p = pid ? await ownsProduct(o.advertiser, pid) : null;
      if (!p) return bad("Pick one of your own products to promote.");
      targetType = "product";
      targetId = p.id;
      productImage = p.image_path;
    }
  }

  // link
  let link = field(fd, "link_url").slice(0, 255);
  if (!link && targetType === "product") link = `/shop/p/${targetId}`;
  if (!link && targetType === "brand") {
    const site = await one<{ subdomain: string }>("SELECT subdomain FROM user_websites WHERE user_id = ? AND is_published = 1 ORDER BY id LIMIT 1", [targetId]);
    if (site) link = `/store/${site.subdomain}`;
  }
  if (!link) return bad("Say where the ad should lead: a Sky Brand page (starting with /) or a safe https:// link.");
  if (!(/^\/(?!\/)[^\s]*$/.test(link) || /^https:\/\/[^\s]+\.[^\s]+$/i.test(link))) return bad("The link must start with / (a Sky Brand page) or https://.");
  if (/^https:\/\/[^/]*(bit\.ly|tinyurl|t\.co|goo\.gl)\b/i.test(link)) return bad("Short links can’t be reviewed — please use the full address.");

  // creative
  let image: string | null = o.existing?.image_path ?? null;
  let video: string | null = null;
  try {
    const up = await saveUpload(fd.get("image") as File | null, `ads/${o.advertiser.id}`);
    if (up) image = up;
  } catch (e) {
    return bad(e instanceof UploadError ? e.message : "The image couldn't be uploaded.");
  }
  if (format === "image" && !image && productImage) image = productImage;
  if (format === "image" && !image) return bad("Upload an image for the ad (or promote one of your products to use its photo).");
  if (format === "video") {
    video = field(fd, "video_path");
    const okClip = AD_VIDEOS.some((x) => x.path === video) || (o.staff && /^\/(media|uploads)\/[\w./-]+\.(mp4|webm)$/i.test(video));
    if (!okClip) return bad("Choose a clip for the video ad.");
    if (!image) image = AD_VIDEOS.find((x) => x.path === video)?.poster ?? null;
  }
  if (format === "text") image = null;

  // money + schedule
  const model = o.staff && (PRICE_MODELS as readonly string[]).includes(field(fd, "price_model")) ? (field(fd, "price_model") as PriceModel) : slot.price_model;
  let rate = slot.price_model === model ? Number(slot.price) : model === "cpm" ? Number(slot.price) : Number(slot.price);
  if (o.staff && field(fd, "rate") !== "") {
    const r = Number(field(fd, "rate"));
    if (!Number.isFinite(r) || r <= 0 || r > 1_000_000) return bad("The rate must be a positive number.");
    rate = r;
  } else if (o.existing && o.existing.slot_key === slot.slot_key && o.existing.price_model === model && !o.staff) {
    rate = Number(o.existing.rate) > 0 && Number(o.existing.rate) <= Number(slot.price) ? Number(o.existing.rate) : Number(slot.price); // never silently raise a negotiated rate
  }
  const budget = Number(field(fd, "budget_total"));
  const daily = Number(field(fd, "daily_budget"));
  if (!Number.isFinite(budget) || budget < s.min_campaign_budget) return bad(`The smallest total budget is ₹${s.min_campaign_budget}.`);
  if (!Number.isFinite(daily) || daily < s.min_daily_budget) return bad(`The smallest daily budget is ₹${s.min_daily_budget}.`);
  if (daily > budget) return bad("The daily budget can’t be more than the total budget.");
  if (model === "flat_day" && rate > daily) return bad(`This place costs ₹${rate} a day, so the daily budget must be at least that.`);
  if (model === "cpc" && rate > daily) return bad("The daily budget must cover at least one click.");
  const start = field(fd, "start_date") || todayStr();
  const end = field(fd, "end_date") || null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || (end && !/^\d{4}-\d{2}-\d{2}$/.test(end))) return bad("Pick valid dates.");
  if (!o.existing && start < todayStr()) return bad("Start today or later.");
  if (end && end < start) return bad("The end date must be after the start date.");
  const freq = Math.min(20, Math.max(0, Math.round(Number(field(fd, "freq_cap") || 3))));

  const targeting: Targeting = {
    keywords: list(field(fd, "t_keywords")),
    categories: fd.getAll("t_categories").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 40),
    states: list(field(fd, "t_states")),
    cities: list(field(fd, "t_cities")),
    roles: fd.getAll("t_roles").map(String).slice(0, 10),
    plans: fd.getAll("t_plans").map(String).slice(0, 10),
  };
  return { ok: true, v: { name, slot, format, headline, body, cta, link, image, video, targetType, targetRole, targetId, model, rate, budget, daily, start, end, freq, targeting } };
}

export async function insertCampaign(advertiserId: number, v: ParsedCampaign, status: "draft" | "pending" | "approved", staffId: number | null): Promise<number> {
  const r = await exec(
    `INSERT INTO sky_ad_campaigns (advertiser_id, name, slot_key, format, headline, body, cta_label, image_path, video_path, link_url, target_type, target_role, target_id,
       price_model, rate, budget_total, daily_budget, start_date, end_date, freq_cap, targeting, status, submitted_at, reviewed_by, reviewed_at, created_by_staff)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [advertiserId, v.name, v.slot.slot_key, v.format, v.headline, v.body, v.cta, v.image, v.video, v.link, v.targetType, v.targetRole, v.targetId, v.model, v.rate, v.budget, v.daily, v.start, v.end, v.freq, JSON.stringify(v.targeting), status,
      status === "draft" ? null : new Date(), status === "approved" ? staffId : null, status === "approved" ? new Date() : null, staffId],
  );
  return r.insertId;
}

export async function updateCampaignRow(id: number, v: ParsedCampaign, status: "draft" | "pending" | "approved", staffId: number | null) {
  await exec(
    `UPDATE sky_ad_campaigns SET name = ?, slot_key = ?, format = ?, headline = ?, body = ?, cta_label = ?, image_path = ?, video_path = ?, link_url = ?, target_type = ?, target_role = ?, target_id = ?,
       price_model = ?, rate = ?, budget_total = ?, daily_budget = ?, start_date = ?, end_date = ?, freq_cap = ?, targeting = ?, status = ?, pause_reason = NULL, reject_reason = NULL,
       submitted_at = IF(? = 'draft', submitted_at, NOW()), reviewed_by = IF(? = 'approved', ?, NULL), reviewed_at = IF(? = 'approved', NOW(), NULL)
     WHERE id = ?`,
    [v.name, v.slot.slot_key, v.format, v.headline, v.body, v.cta, v.image, v.video, v.link, v.targetType, v.targetRole, v.targetId, v.model, v.rate, v.budget, v.daily, v.start, v.end, v.freq, JSON.stringify(v.targeting), status, status, status, staffId, status, id],
  );
}

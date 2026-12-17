"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, query, transaction } from "@/lib/db";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { createSession, getSession } from "@/lib/session";
import { saveUpload, UploadError } from "@/lib/storage";
import { createCustomer, findCustomerByEmail } from "@/features/accounts/customers";
import { encryptSensitive } from "@/features/funding/crypto";
import { createRequest } from "@/features/support/requests-core";
import { tx } from "@/features/support/server";
import { bandFor, CREATOR_ROLES, DELIVERABLE_SLUGS, FOLLOWER_FIELDS, GOALS, LANGUAGES, MAX_SAMPLES, NICHES, PAY_MODELS, PLATFORM_SLUGS, RIGHTS, deliverableLabel } from "./config";
import { approvedCreator, feeOf, logEvent, promoteEarning, saveCreatorMedia, sessionBrand, sessionCreator, uniqueSlug, UploadError as MediaError } from "./core";
import { brandEngagement, creatorEngagement, getInfluencerSettings } from "./queries";
import { fail, ok, type ActionResult } from "./types";

// Every action re-reads the creator / brand from the session. Ids sent by the browser are only used after an ownership check in SQL.
const MIN = 60_000;
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Please check the form.";
const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");
const all = (fd: FormData, k: string) => fd.getAll(k).filter((v): v is string => typeof v === "string" && v.trim() !== "").map((v) => v.trim());
const httpUrl = z.string().trim().max(255).regex(/^https?:\/\/[^\s]+\.[^\s]+$/i, "Paste a full link starting with https://");
const money = z.coerce.number().min(0).max(10_000_000);
const slugIn = (list: { slug: string }[]) => (v: string[]) => v.filter((x) => list.some((l) => l.slug === x));
const refresh = (...paths: string[]) => paths.forEach((p) => revalidatePath(p));
const refreshCampaign = () => ["/engine/influencers", "/seller/influencers", "/creator", "/admin/influencers"].forEach((p) => revalidatePath(p, "layout"));

/* ── Profile parsing, shared by apply + edit ──────────────────────────────────────────────── */
const Profile = z.object({
  display_name: z.string().trim().min(2, "What should brands call you?").max(100),
  headline: z.string().trim().max(160).optional().default(""),
  bio: z.string().trim().max(1500).optional().default(""),
  city: z.string().trim().min(2, "Which city are you in?").max(60),
  state: z.string().trim().min(2, "Which state are you in?").max(60),
});
type Chan = { platform: string; handle: string; url: string; followers: number };
function parseChannels(fd: FormData): { channels: Chan[]; error?: string } {
  const out: Chan[] = [];
  for (let i = 0; i < FOLLOWER_FIELDS; i++) {
    const platform = str(fd, `ch_platform_${i}`), handle = str(fd, `ch_handle_${i}`), url = str(fd, `ch_url_${i}`), f = str(fd, `ch_followers_${i}`);
    if (!platform && !handle && !url && !f) continue;
    if (!PLATFORM_SLUGS.includes(platform)) return { channels: [], error: "Pick a platform for each channel." };
    const u = httpUrl.safeParse(url);
    if (!u.success) return { channels: [], error: `Add the public profile link for ${platform}.` };
    const followers = Math.round(Number(f.replace(/[, ]/g, "")));
    if (!handle || !Number.isFinite(followers) || followers < 0 || followers > 500_000_000) return { channels: [], error: `Add your handle and follower count for ${platform}.` };
    if (out.some((c) => c.platform === platform)) return { channels: [], error: "List each platform once." };
    out.push({ platform, handle: handle.slice(0, 80), url: u.data, followers });
  }
  return { channels: out };
}
function parseRates(fd: FormData): { rates: [string, number][]; error?: string } {
  const rates: [string, number][] = [];
  for (const d of DELIVERABLE_SLUGS) {
    const raw = str(fd, `rate_${d}`);
    if (!raw) continue;
    const n = Number(raw.replace(/[, ₹]/g, ""));
    if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return { rates, error: `Check your price for ${deliverableLabel(d)}.` };
    if (n > 0) rates.push([d, Math.round(n)]);
  }
  return { rates };
}
const total = (c: Chan[]) => c.reduce((n, x) => n + x.followers, 0);

/* ── 1 · Apply ─────────────────────────────────────────────────────────────────────────────── */
export async function applyAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ip = await clientIp();
  if (!await allowShared(`infl-apply:${ip}`, 6, 60 * MIN)) return fail("Too many applications from this network. Try again in an hour.");
  let s = await getSession();
  if (s && !CREATOR_ROLES.includes(s.role as never)) return fail("Staff accounts can't apply. Use a personal account.");

  const prof = Profile.safeParse(Object.fromEntries(["display_name", "headline", "bio", "city", "state"].map((k) => [k, str(fd, k)])));
  if (!prof.success) return fail(first(prof.error));
  const { channels, error: chErr } = parseChannels(fd);
  if (chErr) return fail(chErr);
  if (!channels.length) return fail("Add at least one channel with its public profile link.");
  const niches = slugIn(NICHES)(all(fd, "niches"));
  const languages = slugIn(LANGUAGES)(all(fd, "languages"));
  if (!niches.length) return fail("Pick at least one niche.");
  if (!languages.length) return fail("Pick at least one language you create in.");
  if (niches.length > 5) return fail("Pick up to 5 niches.");
  const { rates, error: rateErr } = parseRates(fd);
  if (rateErr) return fail(rateErr);
  if (!rates.length) return fail("Add your price for at least one kind of content.");
  if (str(fd, "consent") !== "on") return fail("Please confirm the creator promise to continue.");

  const sampleLinks: { title: string; url: string }[] = [];
  for (let i = 0; i < MAX_SAMPLES; i++) {
    const url = str(fd, `sample_url_${i}`);
    if (!url) continue;
    const u = httpUrl.safeParse(url);
    if (!u.success) return fail("Sample links must start with https://");
    sampleLinks.push({ url: u.data, title: str(fd, `sample_title_${i}`).slice(0, 120) });
  }
  const uploads: string[] = [];
  try {
    for (const f of fd.getAll("portfolio").slice(0, MAX_SAMPLES)) if (f instanceof File && f.size > 0) { const u = await saveUpload(f, "influencers/portfolio"); if (u) uploads.push(u); }
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "We couldn't upload that file.");
  }
  if (!sampleLinks.length && !uploads.length) return fail("Add at least one sample — a link to your best video, or an upload.");

  // Guests create a shopper account on the way in (same rules as /signup).
  let email = s?.email ?? "";
  let mobile = str(fd, "mobile");
  if (!s) {
    const name = str(fd, "account_name") || prof.data.display_name;
    email = str(fd, "email").toLowerCase();
    const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
    if (!z.email().safeParse(email).success) return fail("Enter a valid email address.");
    if (!/^[0-9+\s-]{8,15}$/.test(mobile)) return fail("Enter a valid mobile number.");
    if (password.length < 8) return fail("Use at least 8 characters for your password.");
    if (await findCustomerByEmail(email)) return fail("There's already an account with this email. Sign in first, then apply.");
    const [firstname = name, ...rest] = name.split(/\s+/);
    const id = await createCustomer({ firstname, lastname: rest.join(" "), email, contact: mobile, password });
    await createSession({ uid: id, role: "customer", name, email });
    s = { uid: id, role: "customer", name, email };
  }
  if (await one("SELECT id FROM sky_influencers WHERE owner_role = ? AND owner_id = ?", [s.role, s.uid])) return { ...ok("You've already applied", { redirect: "/creator" }) };

  const slug = await uniqueSlug(prof.data.display_name);
  const followers = total(channels);
  await transaction(async (conn) => {
    const { insertId } = await exec(
      `INSERT INTO sky_influencers (owner_role, owner_id, slug, display_name, headline, bio, city, state, niches, languages, followers_total, followers_band, contact_email, contact_phone, status, consent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())`,
      [s!.role, s!.uid, slug, prof.data.display_name, prof.data.headline || null, prof.data.bio || null, prof.data.city, prof.data.state, niches.join(","), languages.join(","), followers, bandFor(followers), email || null, mobile || null],
      conn,
    );
    for (const c of channels) await exec("INSERT INTO sky_influencer_channels (influencer_id, platform, handle, url, followers) VALUES (?, ?, ?, ?, ?)", [insertId, c.platform, c.handle, c.url, c.followers], conn);
    for (const [d, price] of rates) await exec("INSERT INTO sky_influencer_rates (influencer_id, deliverable, price) VALUES (?, ?, ?)", [insertId, d, price], conn);
    for (const l of sampleLinks) await exec("INSERT INTO sky_influencer_samples (influencer_id, kind, title, url) VALUES (?, 'link', ?, ?)", [insertId, l.title || null, l.url], conn);
    for (const u of uploads) await exec("INSERT INTO sky_influencer_samples (influencer_id, kind, title, url) VALUES (?, 'upload', 'Portfolio upload', ?)", [insertId, u], conn);
  });
  refresh("/admin/influencers", "/creator");
  return ok("Application sent — we'll review it within two working days", { redirect: "/creator" });
}

/* ── 2 · Creator profile, rate card, payout ───────────────────────────────────────────────── */
export async function updateProfileAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const c = await sessionCreator();
  if (!c?.creator) return fail("Please sign in again.");
  const prof = Profile.safeParse(Object.fromEntries(["display_name", "headline", "bio", "city", "state"].map((k) => [k, str(fd, k)])));
  if (!prof.success) return fail(first(prof.error));
  const { channels, error } = parseChannels(fd);
  if (error) return fail(error);
  if (!channels.length) return fail("Keep at least one channel.");
  const niches = slugIn(NICHES)(all(fd, "niches")).slice(0, 5);
  const languages = slugIn(LANGUAGES)(all(fd, "languages"));
  if (!niches.length || !languages.length) return fail("Pick at least one niche and one language.");
  let avatar: string | null = null;
  try {
    const f = fd.get("avatar");
    if (f instanceof File && f.size > 0) avatar = await saveUpload(f, "influencers/avatars");
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "We couldn't upload that photo.");
  }
  const followers = total(channels);
  await transaction(async (conn) => {
    await exec(
      `UPDATE sky_influencers SET display_name = ?, headline = ?, bio = ?, city = ?, state = ?, niches = ?, languages = ?, followers_total = ?, followers_band = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ?`,
      [prof.data.display_name, prof.data.headline || null, prof.data.bio || null, prof.data.city, prof.data.state, niches.join(","), languages.join(","), followers, bandFor(followers), avatar, c.creator!.id],
      conn,
    );
    await exec("DELETE FROM sky_influencer_channels WHERE influencer_id = ?", [c.creator!.id], conn);
    for (const ch of channels) await exec("INSERT INTO sky_influencer_channels (influencer_id, platform, handle, url, followers) VALUES (?, ?, ?, ?, ?)", [c.creator!.id, ch.platform, ch.handle, ch.url, ch.followers], conn);
  });
  refresh("/creator", "/creator/profile", "/influencers");
  return ok("Profile saved");
}

export async function saveRatesAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const c = await sessionCreator();
  if (!c?.creator) return fail("Please sign in again.");
  const { rates, error } = parseRates(fd);
  if (error) return fail(error);
  if (!rates.length) return fail("Keep at least one price on your rate card.");
  await transaction(async (conn) => {
    await exec("DELETE FROM sky_influencer_rates WHERE influencer_id = ?", [c.creator!.id], conn);
    for (const [d, p] of rates) await exec("INSERT INTO sky_influencer_rates (influencer_id, deliverable, price) VALUES (?, ?, ?)", [c.creator!.id, d, p], conn);
  });
  refresh("/creator/profile", "/influencers");
  return ok("Rate card saved");
}

const Upi = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{2,64}@[a-z][a-z0-9]{1,30}$/, "That doesn't look like a UPI ID (name@bank).");
const Bank = z.object({
  holder: z.string().trim().min(2, "Enter the account holder's name.").max(100),
  account: z.string().trim().regex(/^[0-9]{9,18}$/, "Account numbers are 9–18 digits."),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter a valid IFSC code."),
});
export async function savePayoutAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const c = await sessionCreator();
  if (!c?.creator) return fail("Please sign in again.");
  const method = str(fd, "method");
  let blob: string, hint: string;
  if (method === "upi") {
    const v = Upi.safeParse(str(fd, "upi"));
    if (!v.success) return fail(first(v.error));
    const [name, bank] = v.data.split("@");
    blob = JSON.stringify({ upi: v.data });
    hint = `${name!.slice(0, 2)}${"•".repeat(Math.max(3, name!.length - 2))}@${bank}`;
  } else if (method === "bank") {
    const v = Bank.safeParse({ holder: str(fd, "holder"), account: str(fd, "account"), ifsc: str(fd, "ifsc") });
    if (!v.success) return fail(first(v.error));
    blob = JSON.stringify(v.data);
    hint = `A/c ••••${v.data.account.slice(-4)} · ${v.data.ifsc}`;
  } else return fail("Choose UPI or bank transfer.");
  await exec("UPDATE sky_influencers SET payout_method = ?, payout_enc = ?, payout_hint = ? WHERE id = ?", [method, encryptSensitive(blob), hint, c.creator.id]);
  refresh("/creator/profile", "/creator/earnings");
  return ok("Payout details saved — we only show a masked copy");
}

/* ── 3 · Creator ↔ campaign ───────────────────────────────────────────────────────────────── */
async function acceptDeal(engagementId: number, influencerId: number, amount: number, actor: "creator" | "brand", note: string) {
  const s = await getInfluencerSettings();
  await exec("UPDATE sky_influencer_engagements SET status = 'accepted', agreed_amount = ?, fee_percent = ? WHERE id = ?", [amount, s.fee_percent, engagementId]);
  if (amount > 0) {
    const fee = feeOf(amount, s.fee_percent);
    await exec(
      "INSERT INTO sky_influencer_ledger (influencer_id, engagement_id, kind, gross_amount, fee_amount, net_amount, status, note) VALUES (?, ?, 'fixed', ?, ?, ?, 'pending', 'Campaign fee')",
      [influencerId, engagementId, amount, fee, amount - fee],
    );
  }
  await logEvent(engagementId, actor, "accepted", note);
}

const Respond = z.object({
  id: z.coerce.number().int().positive(),
  decision: z.enum(["accept", "quote", "decline"]),
  quote_amount: z.coerce.number().min(0).max(10_000_000).optional(),
  quote_days: z.coerce.number().int().min(1).max(120).optional(),
  note: z.string().trim().max(500).optional().default(""),
});
export async function respondAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const c = await approvedCreator();
  if (!c) return fail("Only approved creators can reply to briefs.");
  const v = Respond.safeParse(Object.fromEntries([...fd.entries()].filter(([, x]) => typeof x === "string" && x !== "")));
  if (!v.success) return fail(first(v.error));
  const e = await creatorEngagement(v.data.id, c.creator.id);
  if (!e || !["invited", "quoted"].includes(e.status)) return fail("This brief isn't open for a reply any more.");
  if (v.data.decision === "decline") {
    await exec("UPDATE sky_influencer_engagements SET status = 'declined', declined_reason = ? WHERE id = ?", [v.data.note || null, e.id]);
    await logEvent(e.id, "creator", "declined", v.data.note);
  } else if (v.data.decision === "accept") {
    if (e.status !== "invited") return fail("You've already sent a quote.");
    await acceptDeal(e.id, c.creator.id, e.offer_amount, "creator", `Accepted the offer${e.offer_amount ? ` of ₹${e.offer_amount.toLocaleString("en-IN")}` : ""}`);
  } else {
    const amount = v.data.quote_amount;
    if (amount == null || (amount <= 0 && e.pay_model === "fixed")) return fail("Enter your price for this campaign.");
    await exec("UPDATE sky_influencer_engagements SET status = 'quoted', quote_amount = ?, quote_note = ?, quote_days = ? WHERE id = ?", [amount, v.data.note || null, v.data.quote_days ?? null, e.id]);
    await logEvent(e.id, "creator", "quoted", `Quoted ₹${amount.toLocaleString("en-IN")}${v.data.quote_days ? ` · ${v.data.quote_days} days` : ""}${v.data.note ? ` — ${v.data.note}` : ""}`);
  }
  refreshCampaign();
  return ok(v.data.decision === "decline" ? "Brief declined" : v.data.decision === "accept" ? "You're in! Make the video and upload it" : "Quote sent to the brand");
}

export async function submitDeliverableAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const c = await approvedCreator();
  if (!c) return fail("Please sign in again.");
  const id = Number(str(fd, "id"));
  const e = await creatorEngagement(id, c.creator.id);
  if (!e || !["accepted", "revision"].includes(e.status)) return fail("You can upload once the brand has hired you (or asked for changes).");
  const kind = str(fd, "kind");
  if (!DELIVERABLE_SLUGS.includes(kind)) return fail("Choose what you're delivering.");
  const platform = PLATFORM_SLUGS.includes(str(fd, "platform")) ? str(fd, "platform") : null;
  const linkRaw = str(fd, "link_url");
  const link = linkRaw ? httpUrl.safeParse(linkRaw) : null;
  if (link && !link.success) return fail("Paste a full link starting with https://");
  let file: string | null = null;
  try {
    const f = fd.get("file");
    if (f instanceof File && f.size > 0) file = await saveCreatorMedia(f, "influencers/deliverables");
  } catch (err) {
    return fail(err instanceof MediaError ? err.message : "We couldn't upload that file.");
  }
  if (!link?.success && !file) return fail("Upload the video or paste a link to it.");
  const prev = await one<{ r: number | null }>("SELECT MAX(round_no) AS r FROM sky_influencer_deliverables WHERE engagement_id = ?", [e.id]);
  const round = e.status === "revision" ? Number(prev?.r ?? 0) + 1 : Math.max(1, Number(prev?.r ?? 1));
  const caption = str(fd, "caption").slice(0, 600);
  await exec("INSERT INTO sky_influencer_deliverables (engagement_id, kind, platform, link_url, file_url, caption, round_no) VALUES (?, ?, ?, ?, ?, ?, ?)", [e.id, kind, platform, link?.success ? link.data : null, file, caption || null, round]);
  await exec("UPDATE sky_influencer_engagements SET status = 'in_review' WHERE id = ?", [e.id]);
  await logEvent(e.id, "creator", round > 1 ? "resubmitted" : "submitted", `${deliverableLabel(kind)} uploaded (round ${round})`);
  refreshCampaign();
  return ok("Sent to the brand for review");
}

/* ── 4 · Brand: brief, hire, review, pay, rate ────────────────────────────────────────────── */
const Brief = z.object({
  title: z.string().trim().min(4, "Give the campaign a short name.").max(140),
  goal: z.enum(GOALS.map((g) => g.slug) as [string, ...string[]]),
  product_link: z.string().trim().max(255).optional().default(""),
  budget: money,
  deadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a delivery date.").optional(),
  usage_rights: z.enum(RIGHTS.map((r) => r.slug) as [string, ...string[]]),
  pay_model: z.enum(PAY_MODELS.map((p) => p.slug) as [string, ...string[]]),
  commission_pct: z.coerce.number().min(0).max(60).optional().default(0),
  per_lead_amount: z.coerce.number().min(0).max(100_000).optional().default(0),
  brief_text: z.string().trim().min(20, "Tell the creator what the video should show (a few lines).").max(4000),
});
export async function createCampaignAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const b = await sessionBrand();
  if (!b) return fail("Please sign in again.");
  if (!await allowShared(`infl-brief:${b.role}:${b.id}`, 20, 60 * MIN)) return fail("That's a lot of briefs in an hour — give it a little while.");
  const v = Brief.safeParse(Object.fromEntries(["title", "goal", "product_link", "budget", "deadline", "usage_rights", "pay_model", "commission_pct", "per_lead_amount", "brief_text"].map((k) => [k, str(fd, k) || undefined])));
  if (!v.success) return fail(first(v.error));
  const s = await getInfluencerSettings();
  const d = v.data;
  if (d.product_link && !httpUrl.safeParse(d.product_link).success) return fail("The product link must start with https://");
  if (["fixed", "hybrid"].includes(d.pay_model) && d.budget < s.min_budget) return fail(`Offer at least ₹${s.min_budget.toLocaleString("en-IN")} per creator — good creators won't reply below that.`);
  if (["per_sale", "hybrid"].includes(d.pay_model) && d.commission_pct <= 0) return fail("Set the commission percentage per sale.");
  if (d.pay_model === "per_lead" && d.per_lead_amount <= 0) return fail("Set what you'll pay for each lead.");
  if (["per_sale", "per_lead", "hybrid"].includes(d.pay_model) && !d.product_link) return fail("Add the link creators should send people to — we track the clicks.");
  if (d.deadline && new Date(d.deadline) < new Date(new Date().toDateString())) return fail("The delivery date is in the past.");
  if (str(fd, "disclosure") !== "on") return fail("Tick the disclosure box — every paid post must say #ad or #paidpartnership.");
  const deliverables = DELIVERABLE_SLUGS.map((k) => [k, Math.min(10, Math.max(0, Math.round(Number(str(fd, `qty_${k}`)) || 0)))] as const).filter(([, n]) => n > 0);
  if (!deliverables.length) return fail("Choose what you want made — a reel, a video, a story set…");
  const platforms = all(fd, "platforms").filter((p) => PLATFORM_SLUGS.includes(p));
  const ids = [...new Set(all(fd, "creator").map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return fail("Pick at least one creator to send this to.");
  if (ids.length > s.max_creators_per_brief) return fail(`You can brief up to ${s.max_creators_per_brief} creators at a time.`);
  const okIds = await query<{ id: number }>("SELECT id FROM sky_influencers WHERE status = 'approved' AND id IN (?)", [ids]);
  if (okIds.length !== ids.length) return fail("One of those creators isn't available any more. Refresh and pick again.");
  let briefFile: string | null = null;
  try {
    const f = fd.get("brief_file");
    if (f instanceof File && f.size > 0) briefFile = await saveUpload(f, "influencers/briefs");
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "We couldn't upload that file.");
  }
  const id = await transaction(async (conn) => {
    const { insertId } = await exec(
      `INSERT INTO sky_influencer_campaigns (brand_role, brand_id, brand_name, title, goal, product_link, deliverables, platforms, budget, deadline, usage_rights, pay_model, commission_pct, per_lead_amount, brief_text, brief_file_url, disclosure_ack)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [b.role, b.id, b.business, d.title, d.goal, d.product_link || null, deliverables.map(([k, n]) => `${k}:${n}`).join(","), platforms.join(","), d.pay_model === "per_sale" || d.pay_model === "per_lead" ? 0 : d.budget, d.deadline ?? null, d.usage_rights, d.pay_model, d.commission_pct, d.per_lead_amount, d.brief_text, briefFile],
      conn,
    );
    for (const cid of ids) {
      const eng = await exec(
        "INSERT INTO sky_influencer_engagements (campaign_id, influencer_id, brand_role, brand_id, offer_amount, track_code) VALUES (?, ?, ?, ?, ?, ?)",
        [insertId, cid, b.role, b.id, d.pay_model === "per_sale" || d.pay_model === "per_lead" ? 0 : d.budget, randomBytes(5).toString("hex")],
        conn,
      );
      await exec("INSERT INTO sky_influencer_events (engagement_id, actor, kind, note) VALUES (?, 'brand', 'invited', ?)", [eng.insertId, `${b.business} sent a brief`], conn);
    }
    return insertId;
  });
  refreshCampaign();
  return ok(ids.length > 1 ? `Brief sent to ${ids.length} creators` : "Brief sent", { id, redirect: `${b.basePath}/campaigns/${id}` });
}

const idOf = (fd: FormData) => Number(str(fd, "id"));
export async function hireAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const b = await sessionBrand();
  if (!b) return fail("Please sign in again.");
  const e = await brandEngagement(idOf(fd), b);
  if (!e || e.status !== "quoted" || e.quote_amount == null) return fail("There's no quote to accept.");
  await acceptDeal(e.id, e.influencer_id, e.quote_amount, "brand", `Accepted the quote of ₹${e.quote_amount.toLocaleString("en-IN")}`);
  refreshCampaign();
  return ok(`${e.creator_name} is hired — pay into Sky's hold to start`);
}

export async function withdrawAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const b = await sessionBrand();
  if (!b) return fail("Please sign in again.");
  const e = await brandEngagement(idOf(fd), b);
  if (!e || !["invited", "quoted", "accepted"].includes(e.status) || e.funded) return fail("This can't be withdrawn now. Raise a dispute if something went wrong.");
  await exec("UPDATE sky_influencer_engagements SET status = 'cancelled' WHERE id = ?", [e.id]);
  await exec("UPDATE sky_influencer_ledger SET status = 'void' WHERE engagement_id = ? AND status = 'pending'", [e.id]);
  await logEvent(e.id, "brand", "cancelled", "Brand withdrew the brief");
  refreshCampaign();
  return ok("Brief withdrawn");
}

export async function reviewAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const b = await sessionBrand();
  if (!b) return fail("Please sign in again.");
  const e = await brandEngagement(idOf(fd), b);
  if (!e || e.status !== "in_review") return fail("There's nothing waiting for your review.");
  const decision = str(fd, "decision");
  const feedback = str(fd, "feedback").slice(0, 600);
  if (decision === "approve") {
    await exec("UPDATE sky_influencer_deliverables SET status = 'approved', reviewed_at = NOW() WHERE engagement_id = ? AND status = 'submitted'", [e.id]);
    await exec("UPDATE sky_influencer_engagements SET status = 'approved', approved_at = NOW() WHERE id = ?", [e.id]);
    await exec("UPDATE sky_influencer_deliverables SET brand_feedback = ? WHERE engagement_id = ? AND status = 'approved' AND brand_feedback IS NULL", [feedback || null, e.id]);
    await exec("UPDATE sky_influencers SET campaigns_done = campaigns_done + 1 WHERE id = ?", [e.influencer_id]);
    await logEvent(e.id, "brand", "approved", feedback || "Approved the deliverables");
    await promoteEarning(e.id);
    refreshCampaign();
    return ok(e.funded || !(e.agreed_amount && e.agreed_amount > 0) ? "Approved — Sky will release the creator's payout" : "Approved — pay into Sky's hold so the payout can be released");
  }
  if (decision !== "revision") return fail("Choose approve or ask for changes.");
  if (!feedback) return fail("Tell the creator what to change.");
  const s = await getInfluencerSettings();
  const used = await one<{ n: number }>("SELECT COUNT(DISTINCT round_no) AS n FROM sky_influencer_deliverables WHERE engagement_id = ? AND status = 'revision_requested'", [e.id]);
  if (Number(used?.n ?? 0) >= s.max_revisions) return fail(`You've used the ${s.max_revisions} revision rounds. Approve the video, or raise a dispute and our team will step in.`);
  await exec("UPDATE sky_influencer_deliverables SET status = 'revision_requested', brand_feedback = ?, reviewed_at = NOW() WHERE engagement_id = ? AND status = 'submitted'", [feedback, e.id]);
  await exec("UPDATE sky_influencer_engagements SET status = 'revision' WHERE id = ?", [e.id]);
  await logEvent(e.id, "brand", "revision", feedback);
  refreshCampaign();
  return ok("Changes sent to the creator");
}

export async function rateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const b = await sessionBrand();
  if (!b) return fail("Please sign in again.");
  const e = await brandEngagement(idOf(fd), b);
  if (!e || !["approved", "completed"].includes(e.status)) return fail("You can rate once the work is approved.");
  const rating = Number(str(fd, "rating"));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Pick 1 to 5 stars.");
  if (e.reviewed) return fail("You've already rated this creator.");
  await exec("INSERT INTO sky_influencer_reviews (engagement_id, influencer_id, brand_role, brand_id, rating, comment) VALUES (?, ?, ?, ?, ?, ?)", [e.id, e.influencer_id, b.role, b.id, rating, str(fd, "comment").slice(0, 500) || null]);
  await exec(
    `UPDATE sky_influencers SET rating_avg = (SELECT ROUND(AVG(rating), 2) FROM sky_influencer_reviews WHERE influencer_id = ?), rating_count = (SELECT COUNT(*) FROM sky_influencer_reviews WHERE influencer_id = ?) WHERE id = ?`,
    [e.influencer_id, e.influencer_id, e.influencer_id],
  );
  await logEvent(e.id, "brand", "rated", `${rating}/5`);
  refreshCampaign();
  return ok("Thanks — your rating helps other brands");
}

export async function recordConversionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const b = await sessionBrand();
  if (!b) return fail("Please sign in again.");
  const e = await brandEngagement(idOf(fd), b);
  if (!e || !["accepted", "in_review", "revision", "approved", "completed"].includes(e.status)) return fail("Hire the creator first.");
  const kind = str(fd, "kind");
  let gross = 0;
  let value = 0;
  if (kind === "sale") {
    if (!["per_sale", "hybrid"].includes(e.pay_model)) return fail("This campaign doesn't pay per sale.");
    value = Number(str(fd, "order_value"));
    if (!Number.isFinite(value) || value <= 0 || value > 10_000_000) return fail("Enter the order value.");
    gross = Math.round(((value * e.commission_pct) / 100) * 100) / 100;
  } else if (kind === "lead") {
    if (e.pay_model !== "per_lead") return fail("This campaign doesn't pay per lead.");
    gross = e.per_lead_amount;
  } else return fail("Choose sale or lead.");
  const s = await getInfluencerSettings();
  const pct = e.fee_percent || s.fee_percent;
  const fee = feeOf(gross, pct);
  await transaction(async (conn) => {
    const l = await exec(
      "INSERT INTO sky_influencer_ledger (influencer_id, engagement_id, kind, gross_amount, fee_amount, net_amount, status, note) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?)",
      [e.influencer_id, e.id, kind, gross, fee, gross - fee, kind === "sale" ? `Sale ₹${value.toLocaleString("en-IN")} · brand confirmed` : "Lead · brand confirmed"],
      conn,
    );
    await exec("INSERT INTO sky_influencer_conversions (engagement_id, kind, order_value, note, ledger_id) VALUES (?, ?, ?, ?, ?)", [e.id, kind, value, str(fd, "note").slice(0, 200) || null, l.insertId], conn);
  });
  await logEvent(e.id, "brand", "conversion", kind === "sale" ? `Sale of ₹${value.toLocaleString("en-IN")} recorded` : "Lead recorded");
  refreshCampaign();
  return ok(kind === "sale" ? "Sale recorded — commission added to the creator's earnings" : "Lead recorded");
}

/* ── Disputes (either side) ───────────────────────────────────────────────────────────────── */
export async function raiseDisputeAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await getSession();
  if (!s) return fail("Please sign in again.");
  const id = idOf(fd);
  const reason = str(fd, "reason");
  if (reason.length < 10) return fail("Tell us what went wrong in a sentence or two.");
  let side: "brand" | "creator";
  let status: string | undefined;
  if (["entrepreneur", "vendor", "retailer"].includes(s.role)) {
    const e = await brandEngagement(id, { role: s.role, id: s.uid });
    side = "brand";
    status = e?.status;
  } else {
    const c = await sessionCreator();
    const e = c?.creator ? await creatorEngagement(id, c.creator.id) : null;
    side = "creator";
    status = e?.status;
  }
  if (!status || ["invited", "quoted", "declined", "cancelled", "completed"].includes(status)) return fail("There's nothing to dispute on this one yet.");
  if (await one("SELECT id FROM sky_influencer_disputes WHERE engagement_id = ? AND status = 'open'", [id])) return fail("A dispute is already open — our team is on it.");
  await exec("INSERT INTO sky_influencer_disputes (engagement_id, raised_by, reason) VALUES (?, ?, ?)", [id, side, reason.slice(0, 600)]);
  await logEvent(id, side, "dispute", reason);
  refreshCampaign();
  return ok("Dispute raised — payouts are paused while our team reviews");
}

/* ── Staff-assisted: "find creators for me" → influencer_manager (contact registry, fork G) ─────── */
const ManagerReq = z.object({ goal: z.string().trim().max(30).optional(), budget: z.coerce.number().min(0).max(100_000_000).optional(), notes: z.string().trim().min(10, "Tell the manager a little about what you sell.").max(1000), phone: z.string().trim().regex(/^[0-9+\s-]{8,15}$/, "Enter a phone number we can call.") });
export async function requestManagerAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const b = await sessionBrand();
  if (!b) return fail("Please sign in again.");
  if (!await allowShared(`infl-mgr:${b.role}:${b.id}`, 5, 60 * MIN)) return fail("You've sent a few requests already — our manager will be in touch.");
  const v = ManagerReq.safeParse({ goal: str(fd, "goal") || undefined, budget: str(fd, "budget") || undefined, notes: str(fd, "notes"), phone: str(fd, "phone") || b.phone || "" });
  if (!v.success) return fail(first(v.error));
  const niches = slugIn(NICHES)(all(fd, "niches")).join(",");
  const platforms = all(fd, "platforms").filter((p) => PLATFORM_SLUGS.includes(p)).join(",");
  const { insertId } = await exec(
    "INSERT INTO sky_influencer_requests (brand_role, brand_id, brand_name, goal, budget, niches, platforms, notes, phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [b.role, b.id, b.business, v.data.goal || null, v.data.budget ?? null, niches, platforms, v.data.notes, v.data.phone],
  );
  try {
    const r = await createRequest(tx, {
      optionKey: "influencer", kind: "request_form", topic: "influencer", roleKey: "influencer_manager", requesterRole: b.role, requesterId: b.id,
      name: b.name, phone: v.data.phone.replace(/[^0-9+]/g, "").slice(0, 20), mode: "online",
      details: { brand: b.business, goal: v.data.goal, budget: v.data.budget, niches, platforms, notes: v.data.notes }, linkedTable: "sky_influencer_requests", linkedId: insertId,
    });
    await exec("UPDATE sky_influencer_requests SET routed_ref = ? WHERE id = ?", [`sky_requests#${r.id}`, insertId]);
  } catch {
    // Registry unavailable: the plain row above (status 'requested') is still visible in Admin → Influencers → Requests.
  }
  refreshCampaign();
  return ok("Request sent — Sky's influencer manager will call you");
}


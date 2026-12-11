"use server";

import { revalidatePath } from "next/cache";
import { exec, one, query } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { clearFlagCache } from "@/features/admin/flags";
import type { ActionResult } from "@/features/admin/types";
import { slugify } from "@/lib/format";
import { field } from "@/lib/utils";
import { insertCampaign, readCampaignForm, updateCampaignRow } from "./campaigns";
import { emitEvent, getAdvertiser, inr, portalBase, receiptNumber, resumeAfterTopup, round2, tellAdvertiser, todayStr, walletMove } from "./core";
import { checkCtr, raiseFlag } from "./serve";
import { AD_DEFAULTS, AD_SETTING_HELP, getAdSettings, setAdSetting, type AdSettings } from "./settings";
import { listSlots } from "./queries";
import { AD_FORMATS, POLICY_CHECKLIST, PRICE_MODELS, type CampaignStatus } from "./types";

// Admin → Advertising. Every action: requirePermission("ads", …) first, validate, write, audit(), notify/emit where it matters, toast.
const MODULE = "ads";
const PATH = "/admin/ads";
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (message: string) => {
  revalidatePath(PATH, "layout");
  revalidatePath("/advertise");
  return res(true, message);
};
const log = (action: string, targetType: string, targetId: string | number | null, detail: string, extra: { before?: unknown; after?: unknown } = {}) => audit({ action, module: MODULE, targetType, targetId, detail, ...extra });
const oneOf = <T extends readonly string[]>(list: T, v: string): v is T[number] => (list as readonly string[]).includes(v);
const num = (fd: FormData, k: string) => Number(field(fd, k).replace(/,/g, ""));
const reviewLog = (campaignId: number, staffId: number | null, action: string, note: string | null, checklist?: unknown) =>
  exec("INSERT INTO sky_ad_review_log (campaign_id, staff_id, action, note, checklist) VALUES (?, ?, ?, ?, ?)", [campaignId, staffId, action, note?.slice(0, 255) ?? null, checklist ? JSON.stringify(checklist) : null]);

/* ── Kill switch & settings ───────────────────────────────────────────────────────────── */
export async function setAdsSwitchAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const key = field(fd, "key");
  if (!["advertising", "ads_self_serve", "ads_auto_approve"].includes(key)) return res(false, "Unknown switch.");
  const on = field(fd, "enabled") === "1";
  const f = await one<{ label: string; enabled: number }>("SELECT label, enabled FROM sky_feature_flags WHERE flag_key = ?", [key]);
  if (!f) return res(false, "That switch isn’t registered — run the database update (seed 101).");
  await exec("UPDATE sky_feature_flags SET enabled = ?, updated_by = ? WHERE flag_key = ?", [on ? 1 : 0, s.uid, key]);
  clearFlagCache();
  await log("ads.switch", "flag", key, `${f.label}: ${on ? "ON" : "OFF"}`, { before: { enabled: !!f.enabled }, after: { enabled: on } });
  return done(key === "advertising" ? (on ? "Advertising is back on everywhere." : "Advertising is OFF — no ad is shown or charged anywhere.") : `${f.label} is now ${on ? "on" : "off"}.`);
}

export async function saveAdSettingsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const before = await getAdSettings();
  const changed: string[] = [];
  for (const k of Object.keys(AD_DEFAULTS) as (keyof AdSettings)[]) {
    const raw = field(fd, k);
    if (raw === "") continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return res(false, `“${AD_SETTING_HELP[k]}” needs a number.`);
    if (n !== before[k]) { await setAdSetting(k, n); changed.push(`${k} ${before[k]}→${n}`); }
  }
  if (!changed.length) return res(true, "Nothing changed.");
  await log("ads.settings", "settings", null, changed.join(", "));
  return done("Settings saved");
}

/* ── Inventory ────────────────────────────────────────────────────────────────────────── */
export async function saveSlotAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const isNew = field(fd, "is_new") === "1";
  let key = field(fd, "slot_key");
  const label = field(fd, "label").slice(0, 100);
  if (label.length < 3) return res(false, "Give the place a name.");
  if (isNew) key = slugify(key || label).replace(/-/g, "_").slice(0, 40);
  if (!/^[a-z][a-z0-9_]{2,39}$/.test(key)) return res(false, "The key can only use lowercase letters, numbers and underscores.");
  const model = field(fd, "price_model");
  if (!oneOf(PRICE_MODELS, model)) return res(false, "Pick how this place is priced.");
  const price = num(fd, "price");
  if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) return res(false, "Enter a price above zero.");
  const formats = AD_FORMATS.filter((f) => fd.getAll("formats").includes(f)).join(",") || "image,text";
  const w = Math.min(4000, Math.max(50, Math.round(num(fd, "width") || 728)));
  const h = Math.min(4000, Math.max(30, Math.round(num(fd, "height") || 90)));
  const maxAds = Math.min(12, Math.max(1, Math.round(num(fd, "max_ads") || 1)));
  const hl = field(fd, "highlight_slot");
  if (hl && !(await one("SELECT slot FROM sky_promo_prices WHERE slot = ?", [hl]))) return res(false, "That highlight slot doesn’t exist in Visibility → Ads & prices.");
  const exists = await one("SELECT slot_key FROM sky_ad_slots WHERE slot_key = ?", [key]);
  if (isNew && exists) return res(false, "A place with that key already exists.");
  if (!isNew && !exists) return res(false, "That place doesn’t exist.");
  const vals = [label, field(fd, "description").slice(0, 255) || null, field(fd, "location").slice(0, 120), formats, w, h, model, price, maxAds, hl, fd.get("is_active") ? 1 : 0, Math.round(num(fd, "sort_order") || 0)];
  if (isNew) await exec("INSERT INTO sky_ad_slots (label, description, location, formats, width, height, price_model, price, max_ads, highlight_slot, is_active, sort_order, slot_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [...vals, key]);
  else {
    const before = await one("SELECT label, price_model, price, max_ads, is_active FROM sky_ad_slots WHERE slot_key = ?", [key]);
    await exec("UPDATE sky_ad_slots SET label = ?, description = ?, location = ?, formats = ?, width = ?, height = ?, price_model = ?, price = ?, max_ads = ?, highlight_slot = ?, is_active = ?, sort_order = ? WHERE slot_key = ?", [...vals, key]);
    await log("ads.slot.update", "ad_slot", key, `${label}: ${model} ₹${price}${fd.get("is_active") ? "" : " (off)"}`, { before, after: { price_model: model, price, max_ads: maxAds } });
    return done("Place saved — new campaigns use the new price; running campaigns keep the rate they started with");
  }
  await log("ads.slot.create", "ad_slot", key, label);
  return done("Place added to the inventory");
}

/* ── Campaign review ──────────────────────────────────────────────────────────────────── */
export async function reviewCampaignAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const op = field(fd, "op");
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const c = await one<{ id: number; advertiser_id: number; name: string; status: CampaignStatus; slot_key: string; spend: number; budget_total: number; start_date: string; headline: string; body: string; cta_label: string }>("SELECT id, advertiser_id, name, status, slot_key, spend, budget_total, start_date, headline, body, cta_label FROM sky_ad_campaigns WHERE id = ?", [id]);
  if (!c) return res(false, "Campaign not found.");
  const adv = await getAdvertiser(c.advertiser_id);
  if (!adv) return res(false, "Advertiser not found.");
  const note = field(fd, "note").slice(0, 255);
  const link = `${portalBase(adv.owner_role)}?tab=campaigns`;

  if (op === "approve") {
    if (c.status !== "pending" && c.status !== "rejected" && c.status !== "draft") return res(false, "Only campaigns waiting for review can be approved.");
    const ticked = fd.getAll("check").map(String);
    const missing = POLICY_CHECKLIST.filter((p) => !ticked.includes(p.key));
    if (missing.length) return res(false, `Tick every policy check first — still open: ${missing.map((m) => m.label.toLowerCase()).join("; ")}.`);
    if (adv.status !== "active") return res(false, "This advertiser is suspended — reactivate them first.");
    await exec("UPDATE sky_ad_campaigns SET status = 'approved', pause_reason = NULL, reject_reason = NULL, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?", [s.uid, id]);
    await reviewLog(id, s.uid, "approved", note || null, ticked);
    await log("ads.campaign.approve", "ad_campaign", id, `${c.name} (${adv.name})`, { before: { status: c.status }, after: { status: "approved" } });
    const when = c.start_date > todayStr() ? `It starts on ${String(c.start_date).slice(0, 10)}.` : "It is live now.";
    await tellAdvertiser(adv, "ad.approved", { name: c.name, detail: `${when}${adv.balance <= 0 ? " Top up your ad wallet so it can show." : ""}`, link }, { link });
    await emitEvent("ad.campaign.approved", { campaignId: id, advertiserId: adv.id, slot: c.slot_key, ownerRole: adv.owner_role, ownerId: adv.owner_id }, { role: "admin", id: s.uid });
    return done(adv.balance <= 0 ? "Approved — but the wallet is empty, so it won’t show until the advertiser tops up" : "Approved — the ad can be served now");
  }
  if (op === "reject") {
    if (!["pending", "approved", "paused", "draft"].includes(c.status)) return res(false, "This campaign can’t be rejected now.");
    if (note.length < 5) return res(false, "Tell the advertiser what to change (5+ characters).");
    await exec("UPDATE sky_ad_campaigns SET status = 'rejected', reject_reason = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?", [note, s.uid, id]);
    await reviewLog(id, s.uid, "rejected", note);
    await log("ads.campaign.reject", "ad_campaign", id, `${c.name}: ${note}`, { before: { status: c.status }, after: { status: "rejected" } });
    await tellAdvertiser(adv, "ad.rejected", { name: c.name, reason: note, link }, { link });
    await emitEvent("ad.campaign.rejected", { campaignId: id, advertiserId: adv.id, reason: note, ownerRole: adv.owner_role, ownerId: adv.owner_id }, { role: "admin", id: s.uid });
    return done("Sent back to the advertiser with your note");
  }
  if (op === "pause") {
    if (c.status !== "approved") return res(false, "Only a running campaign can be paused.");
    await exec("UPDATE sky_ad_campaigns SET status = 'paused', pause_reason = 'staff' WHERE id = ?", [id]);
    await reviewLog(id, s.uid, "paused", note || null);
    await log("ads.campaign.pause", "ad_campaign", id, `${c.name}${note ? `: ${note}` : ""}`);
    await tellAdvertiser(adv, "ad.paused", { name: c.name, reason: note || "Our team paused this ad while it is checked. We will tell you when it resumes.", link }, { link });
    return done("Paused — it stops showing at once");
  }
  if (op === "resume") {
    if (c.status !== "paused") return res(false, "Only a paused campaign can be resumed.");
    await exec("UPDATE sky_ad_campaigns SET status = 'approved', pause_reason = NULL WHERE id = ?", [id]);
    await reviewLog(id, s.uid, "resumed", note || null);
    await log("ads.campaign.resume", "ad_campaign", id, c.name);
    return done("Resumed");
  }
  if (op === "end") {
    if (c.status === "ended") return res(false, "Already ended.");
    await exec("UPDATE sky_ad_campaigns SET status = 'ended' WHERE id = ?", [id]);
    await reviewLog(id, s.uid, "ended", note || null);
    await log("ads.campaign.end", "ad_campaign", id, `${c.name}${note ? `: ${note}` : ""}`);
    await emitEvent("ad.campaign.ended", { campaignId: id, reason: "staff", ownerRole: adv.owner_role, ownerId: adv.owner_id }, { role: "admin", id: s.uid });
    return done("Campaign ended");
  }
  return res(false, "Pick what to do with the campaign.");
}

/** Pause / resume several campaigns at once from the list. */
export async function bulkCampaignsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const op = field(fd, "op");
  const ids = fd.getAll("ids").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 200);
  if (!ids.length) return res(false, "Tick at least one campaign.");
  if (op === "pause") await exec("UPDATE sky_ad_campaigns SET status = 'paused', pause_reason = 'staff' WHERE id IN (?) AND status = 'approved'", [ids]);
  else if (op === "resume") await exec("UPDATE sky_ad_campaigns SET status = 'approved', pause_reason = NULL WHERE id IN (?) AND status = 'paused'", [ids]);
  else return res(false, "Pick an action.");
  await log(`ads.campaign.bulk_${op}`, "ad_campaign", null, `${ids.length} campaign(s) by staff #${s.uid}`);
  return done(`${ids.length} campaign${ids.length === 1 ? "" : "s"} ${op === "pause" ? "paused" : "resumed"} (only those it applied to)`);
}

/** Create or edit a campaign on behalf of an advertiser (outside businesses, or help for members). */
export async function saveCampaignAsStaffAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const advertiserId = num(fd, "advertiser_id");
  const adv = await getAdvertiser(advertiserId);
  if (!adv) return res(false, "Pick an advertiser.");
  const id = num(fd, "id") || 0;
  const existing = id ? (await import("./queries").then((q) => q.getCampaign(id))) : null;
  if (id && (!existing || existing.advertiser_id !== advertiserId)) return res(false, "Campaign not found.");
  const slots = await listSlots();
  const r = await readCampaignForm(fd, { advertiser: adv, staff: true, slots, existing });
  if (!r.ok) return res(false, r.error);
  const intent = field(fd, "intent");
  const status = intent === "approve" ? "approved" : intent === "submit" ? "pending" : "draft";
  if (status === "approved" && adv.status !== "active") return res(false, "This advertiser is suspended.");
  let cid = id;
  if (id) await updateCampaignRow(id, r.v, status, s.uid);
  else cid = await insertCampaign(advertiserId, r.v, status, s.uid);
  await reviewLog(cid, s.uid, status === "approved" ? "approved" : id ? "edited" : "submitted", `Saved by staff`);
  await log(id ? "ads.campaign.update" : "ads.campaign.create", "ad_campaign", cid, `${r.v.name} for ${adv.name} → ${status}`);
  if (status === "approved") await emitEvent("ad.campaign.approved", { campaignId: cid, advertiserId: adv.id, slot: r.v.slot.slot_key, ownerRole: adv.owner_role, ownerId: adv.owner_id }, { role: "admin", id: s.uid });
  revalidatePath(`${PATH}/campaigns/${cid}`);
  return done(status === "approved" ? "Saved and live" : status === "pending" ? "Saved and put in the review queue" : "Saved as a draft");
}

/* ── Advertisers & wallet ─────────────────────────────────────────────────────────────── */
export async function saveAdvertiserAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id") || 0;
  const name = field(fd, "name").slice(0, 160);
  if (name.length < 2) return res(false, "Enter the business name.");
  const email = field(fd, "contact_email").slice(0, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res(false, "That e-mail doesn’t look right.");
  const gstin = field(fd, "gstin").toUpperCase().slice(0, 20);
  if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return res(false, "That GSTIN doesn’t look right (15 characters).");
  const vals = [name, field(fd, "contact_name").slice(0, 120) || null, email || null, field(fd, "contact_phone").slice(0, 30) || null, gstin || null, field(fd, "notes").slice(0, 4000) || null];
  if (id) {
    const a = await getAdvertiser(id);
    if (!a) return res(false, "Advertiser not found.");
    const status = field(fd, "status") === "suspended" ? "suspended" : "active";
    await exec("UPDATE sky_ad_advertisers SET name = ?, contact_name = ?, contact_email = ?, contact_phone = ?, gstin = ?, notes = ?, status = ?, trusted = ? WHERE id = ?", [...vals, status, fd.get("trusted") ? 1 : 0, id]);
    if (status === "suspended" && a.status === "active") await exec("UPDATE sky_ad_campaigns SET status = 'paused', pause_reason = 'staff' WHERE advertiser_id = ? AND status = 'approved'", [id]);
    await log("ads.advertiser.update", "ad_advertiser", id, `${name}: ${status}${fd.get("trusted") ? ", trusted" : ""}`, { before: { status: a.status, trusted: a.trusted }, after: { status, trusted: fd.get("trusted") ? 1 : 0 } });
    return done("Advertiser saved");
  }
  const r = await exec("INSERT INTO sky_ad_advertisers (ref_key, owner_role, owner_id, name, contact_name, contact_email, contact_phone, gstin, notes, created_by_staff) VALUES (?, 'external', 0, ?, ?, ?, ?, ?, ?, ?)", [`ext:${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, ...vals, s.uid]);
  const enq = num(fd, "enquiry_id");
  if (enq) await exec("UPDATE sky_ad_enquiries SET status = 'converted', advertiser_id = ? WHERE id = ?", [r.insertId, enq]);
  await log("ads.advertiser.create", "ad_advertiser", r.insertId, `${name} (outside business)`);
  return done("Advertiser account created");
}

/** Staff record money received offline (UPI / bank transfer) — creates a paid top-up with a receipt. */
export async function recordTopupAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const adv = await getAdvertiser(num(fd, "advertiser_id"));
  if (!adv) return res(false, "Advertiser not found.");
  const amount = round2(num(fd, "amount"));
  const set = await getAdSettings();
  if (!Number.isFinite(amount) || amount < 1 || amount > set.max_topup * 4) return res(false, "Enter the amount received (before GST).");
  const gst = Math.min(28, Math.max(0, num(fd, "gst_percent") || 0));
  const reference = field(fd, "reference").slice(0, 120);
  const t = await exec("INSERT INTO sky_ad_topups (advertiser_id, amount, gst_percent, status, paid_at) VALUES (?, ?, ?, 'paid', NOW())", [adv.id, amount, gst]);
  const receipt = receiptNumber(t.insertId, new Date());
  await exec("UPDATE sky_ad_topups SET receipt_no = ? WHERE id = ?", [receipt, t.insertId]);
  await walletMove(adv.id, "topup", amount, { type: "topup", key: String(t.insertId) }, `Received offline${reference ? ` (${reference})` : ""} — ${receipt}`, s.uid);
  await resumeAfterTopup(adv.id);
  await log("ads.wallet.topup", "ad_advertiser", adv.id, `${inr(amount)} + ${gst}% GST received offline, ${receipt}${reference ? `, ref ${reference}` : ""}`);
  await tellAdvertiser(adv, "ad.topup", { amount: inr(amount), receipt, link: `${portalBase(adv.owner_role)}?tab=wallet` }, { link: `${portalBase(adv.owner_role)}?tab=wallet` });
  await emitEvent("ad.wallet.topped_up", { advertiserId: adv.id, amount, offline: true, ownerRole: adv.owner_role, ownerId: adv.owner_id }, { role: "admin", id: s.uid });
  revalidatePath(`${PATH}/advertisers/${adv.id}`);
  return done(`${inr(amount)} added — receipt ${receipt}`);
}

/** Goodwill credit or correction. Needs a reason; shows in the advertiser's statement. */
export async function adjustWalletAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const adv = await getAdvertiser(num(fd, "advertiser_id"));
  if (!adv) return res(false, "Advertiser not found.");
  const amount = round2(num(fd, "amount"));
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) return res(false, "Enter an amount (use a minus sign to take money off).");
  const reason = field(fd, "reason").slice(0, 200);
  if (reason.length < 5) return res(false, "Write the reason (5+ characters) — the advertiser sees it.");
  if (amount < 0) await requirePermission(MODULE, "delete");
  const ok = await walletMove(adv.id, amount > 0 ? "bonus" : "adjust", amount, { type: "staff", key: `${Date.now()}-${Math.floor(Math.random() * 1e6)}` }, reason, s.uid);
  if (!ok) return res(false, "The wallet doesn’t hold that much.");
  if (amount > 0) await resumeAfterTopup(adv.id);
  await log("ads.wallet.adjust", "ad_advertiser", adv.id, `${amount > 0 ? "+" : ""}${inr(amount)}: ${reason}`);
  revalidatePath(`${PATH}/advertisers/${adv.id}`);
  return done(`Wallet ${amount > 0 ? "credited" : "debited"} ${inr(Math.abs(amount))}`);
}

export async function decideRefundAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const op = field(fd, "op");
  const s = await requirePermission(MODULE, op === "approve" ? "delete" : "edit"); // moving money out needs the strongest right
  const id = num(fd, "id");
  const r = await one<{ id: number; advertiser_id: number; amount: number; status: string }>("SELECT id, advertiser_id, amount, status FROM sky_ad_refunds WHERE id = ?", [id]);
  if (!r) return res(false, "Refund request not found.");
  const adv = await getAdvertiser(r.advertiser_id);
  if (!adv) return res(false, "Advertiser not found.");
  const note = field(fd, "note").slice(0, 255);
  const link = `${portalBase(adv.owner_role)}?tab=wallet`;
  if (op === "approve") {
    if (r.status !== "requested") return res(false, "Already decided.");
    const ok = await walletMove(adv.id, "refund", -Number(r.amount), { type: "refund", key: String(id) }, `Refund #${id}${note ? ` — ${note}` : ""}`, s.uid);
    if (!ok) return res(false, "The wallet no longer holds that much — reject it or ask the advertiser to ask for less.");
    await exec("UPDATE sky_ad_refunds SET status = 'approved', decided_by = ?, decided_at = NOW(), staff_note = ? WHERE id = ?", [s.uid, note || null, id]);
    await log("ads.refund.approve", "ad_refund", id, `${inr(Number(r.amount))} to ${adv.name}`);
    await tellAdvertiser(adv, "ad.refund", { status: "approved", detail: `${inr(Number(r.amount))} was taken off your wallet and is being returned to you.${note ? ` ${note}` : ""}`, link }, { link });
    await emitEvent("ad.refund.approved", { refundId: id, advertiserId: adv.id, amount: Number(r.amount) }, { role: "admin", id: s.uid });
    return done("Approved — the amount left the wallet. Return the money, then mark it paid");
  }
  if (op === "paid") {
    if (r.status !== "approved") return res(false, "Approve it first.");
    await exec("UPDATE sky_ad_refunds SET status = 'paid', staff_note = COALESCE(NULLIF(?, ''), staff_note) WHERE id = ?", [note, id]);
    await log("ads.refund.paid", "ad_refund", id, `${inr(Number(r.amount))} to ${adv.name}${note ? ` (${note})` : ""}`);
    await tellAdvertiser(adv, "ad.refund", { status: "paid", detail: `${inr(Number(r.amount))} has been sent back to you.${note ? ` ${note}` : ""}`, link }, { link });
    return done("Marked as paid out");
  }
  if (op === "reject") {
    if (r.status !== "requested") return res(false, "Already decided.");
    if (note.length < 5) return res(false, "Tell the advertiser why (5+ characters).");
    await exec("UPDATE sky_ad_refunds SET status = 'rejected', decided_by = ?, decided_at = NOW(), staff_note = ? WHERE id = ?", [s.uid, note, id]);
    await log("ads.refund.reject", "ad_refund", id, `${adv.name}: ${note}`);
    await tellAdvertiser(adv, "ad.refund", { status: "declined", detail: note, link }, { link });
    return done("Refund declined");
  }
  return res(false, "Pick what to do.");
}

/* ── Fraud ────────────────────────────────────────────────────────────────────────────── */
export async function resolveFlagAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const op = field(fd, "op");
  const f = await one<{ id: number; campaign_id: number | null; advertiser_id: number | null; detail: string }>("SELECT id, campaign_id, advertiser_id, detail FROM sky_ad_flags WHERE id = ?", [id]);
  if (!f) return res(false, "Flag not found.");
  if (op === "dismiss") {
    await exec("UPDATE sky_ad_flags SET status = 'dismissed', resolved_by = ?, resolved_at = NOW() WHERE id = ?", [s.uid, id]);
    await log("ads.flag.dismiss", "ad_flag", id, f.detail);
    return done("Dismissed — it looked fine");
  }
  if (op === "pause" && f.campaign_id) {
    await exec("UPDATE sky_ad_campaigns SET status = 'paused', pause_reason = 'fraud' WHERE id = ? AND status = 'approved'", [f.campaign_id]);
    await exec("UPDATE sky_ad_flags SET status = 'actioned', resolved_by = ?, resolved_at = NOW() WHERE id = ?", [s.uid, id]);
    await reviewLog(f.campaign_id, s.uid, "paused", `Fraud flag #${id}`);
    await log("ads.flag.pause", "ad_campaign", f.campaign_id, f.detail);
    return done("Campaign paused while you look into it");
  }
  if (op === "suspend" && (f.advertiser_id || f.campaign_id)) {
    const advId = f.advertiser_id ?? (await one<{ advertiser_id: number }>("SELECT advertiser_id FROM sky_ad_campaigns WHERE id = ?", [f.campaign_id]))?.advertiser_id;
    if (!advId) return res(false, "No advertiser on this flag.");
    await requirePermission(MODULE, "delete");
    await exec("UPDATE sky_ad_advertisers SET status = 'suspended' WHERE id = ?", [advId]);
    await exec("UPDATE sky_ad_campaigns SET status = 'paused', pause_reason = 'fraud' WHERE advertiser_id = ? AND status = 'approved'", [advId]);
    await exec("UPDATE sky_ad_flags SET status = 'actioned', resolved_by = ?, resolved_at = NOW() WHERE id = ?", [s.uid, id]);
    await log("ads.flag.suspend", "ad_advertiser", advId, f.detail);
    return done("Advertiser suspended and their ads paused");
  }
  return res(false, "Pick what to do with the flag.");
}

/** Look for suspicious patterns now: very high click-through rates and networks that click a lot while being refused. */
export async function scanFraudAction(_p: ActionResult, _fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  let found = 0;
  for (const c of await query<{ id: number }>("SELECT id FROM sky_ad_campaigns WHERE impressions >= 200 AND status IN ('approved','paused')")) if (await checkCtr(c.id)) found++;
  const reps = await query<{ campaign_id: number; ip_hash: string; n: number; name: string; advertiser_id: number }>(
    `SELECT k.campaign_id, k.ip_hash, COUNT(*) AS n, c.name, c.advertiser_id FROM sky_ad_clicks k JOIN sky_ad_campaigns c ON c.id = k.campaign_id
     WHERE k.created_at >= NOW() - INTERVAL 1 DAY GROUP BY k.campaign_id, k.ip_hash, c.name, c.advertiser_id HAVING n >= 8`,
  );
  for (const r of reps) if (await raiseFlag({ campaignId: r.campaign_id, advertiserId: r.advertiser_id, kind: "repeat_ip", severity: "medium", detail: `One network sent ${r.n} clicks to “${r.name}” in a day (most were not charged)`, dedupe: `rip:${r.campaign_id}:${r.ip_hash}:${todayStr()}`, name: r.name })) found++;
  await log("ads.fraud.scan", "ads", null, `${found} new flag(s)`);
  return done(found ? `${found} new flag${found === 1 ? "" : "s"} raised` : "All clear — nothing suspicious found");
}

/* ── Enquiries ("Advertise with us") ──────────────────────────────────────────────────── */
export async function updateEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const status = field(fd, "status");
  if (!["new", "contacted", "converted", "closed"].includes(status)) return res(false, "Pick a status.");
  const r = await exec("UPDATE sky_ad_enquiries SET status = ?, staff_note = ? WHERE id = ?", [status, field(fd, "staff_note").slice(0, 255) || null, id]);
  if (!r.affectedRows) return res(false, "Enquiry not found.");
  await log("ads.enquiry.update", "ad_enquiry", id, status);
  return done("Enquiry updated");
}

/* ── Seller Hub campaigns (the existing system, managed from here too) ────────────────── */
export async function sellerCampaignAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const op = field(fd, "op");
  const c = await one<{ id: number; name: string; status: string; seller_role: string; seller_id: number; spend: number; budget: number }>("SELECT id, name, status, seller_role, seller_id, spend, budget FROM seller_ad_campaigns WHERE id = ?", [id]);
  if (!c) return res(false, "Campaign not found.");
  if (op === "pause" && c.status === "active") await exec("UPDATE seller_ad_campaigns SET status = 'paused' WHERE id = ?", [id]);
  else if (op === "resume" && c.status === "paused" && Number(c.spend) < Number(c.budget)) await exec("UPDATE seller_ad_campaigns SET status = 'active' WHERE id = ?", [id]);
  else if (op === "end" && c.status !== "ended") await exec("UPDATE seller_ad_campaigns SET status = 'ended' WHERE id = ?", [id]);
  else return res(false, "That can’t be done to this campaign now.");
  await log(`ads.seller_campaign.${op}`, "seller_ad_campaign", id, `${c.name} (${c.seller_role} #${c.seller_id})`);
  if (op !== "resume") {
    const { notify } = await import("@/features/notifications/notify");
    await notify({ to: { role: c.seller_role, id: c.seller_id }, topic: "general", title: `Your ad “${c.name}” was ${op === "pause" ? "paused" : "ended"} by Sky Brand`, body: "Open Ads in the Seller Hub or write to support if you have questions.", link: "/seller/ads", kind: "ads" });
  }
  return done(op === "pause" ? "Paused" : op === "resume" ? "Resumed" : "Ended");
}


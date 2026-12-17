"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { getSession } from "@/lib/session";
import { allowShared } from "@/lib/rateLimit";
import { notifyTemplate, staffTargets } from "@/features/notifications/notify";
import { field } from "@/lib/utils";
import { containsContact } from "./types";
import { insertCampaign, readCampaignForm, updateCampaignRow } from "./campaigns";
import { emitEvent, ensureAdvertiser, inr, portalBase, round2, tellStaff } from "./core";
import { getCampaign, listSlots } from "./queries";
import { getAdSettings } from "./settings";

// The advertiser's own actions (Engine /engine/ads, Seller Hub /seller/ads/sky). Every action works on the signed-in member's own advertiser
// account only; the browser never sends an advertiser id or a price.
import type { ActionResult as AR } from "@/features/admin/types";
type ActionResult = AR;
type Res = NonNullable<AR>;
const res = (ok: boolean, message: string): Res => ({ ok, message, ts: Date.now() });
const AD_ROLES = ["entrepreneur", "vendor", "retailer"];

type Me = { error: string; s?: undefined; adv?: undefined } | { error?: undefined; s: NonNullable<Awaited<ReturnType<typeof getSession>>>; adv: Awaited<ReturnType<typeof ensureAdvertiser>> };
async function me(): Promise<Me> {
  const s = await getSession();
  if (!s || !AD_ROLES.includes(s.role)) return { error: "Please sign in as a business or seller to advertise."};
  if (!(await flag("ads_self_serve", true))) return { error: "Self-serve advertising is paused. Please write to support and we will set it up for you."};
  if (!await allowShared(`adact:${s.role}:${s.uid}`, 60, 60_000)) return { error: "Slow down a little — try again in a minute."};
  const adv = await ensureAdvertiser({ role: s.role, id: s.uid });
  if (adv.status !== "active") return { error: "Your advertiser account is on hold. Please contact support."};
  return { s, adv};
}
const refresh = (role: string) => {
  revalidatePath(portalBase(role), "layout");
  revalidatePath("/seller/ads", "layout");
  revalidatePath("/admin/ads", "layout");
};

/** Save a draft, or save and send for review (intent = draft | submit). Editing a running ad sends it back for review. */
export async function saveMyCampaignAction(_p: ActionResult, fd: FormData): Promise<Res & { id?: number }> {
  const m = await me();
  if (m.error !== undefined) return res(false, m.error);
  const id = Number(field(fd, "id")) || 0;
  const existing = id ? await getCampaign(id) : null;
  if (id && (!existing || existing.advertiser_id !== m.adv.id)) return res(false, "That campaign isn’t yours.");
  if (existing && ["pending", "ended"].includes(existing.status)) return res(false, existing.status === "pending" ? "It is in review — withdraw it first to change it." : "Ended campaigns can’t be edited — copy it into a new one.");
  const slots = await listSlots(true);
  const r = await readCampaignForm(fd, { advertiser: m.adv, staff: false, slots, existing });
  if (!r.ok) return res(false, r.error);
  const submit = field(fd, "intent") === "submit";
  if (submit && m.adv.balance < Math.min(r.v.daily, r.v.budget)) return res(false, `Your wallet needs at least ${inr(Math.min(r.v.daily, r.v.budget))} (one day of budget) before an ad can go for review — top up first.`);
  const auto = submit && m.adv.trusted === 1 && (await flag("ads_auto_approve", false));
  const status = !submit ? "draft" : auto ? "approved" : "pending";
  let cid = id;
  if (id) await updateCampaignRow(id, r.v, status, null);
  else cid = await insertCampaign(m.adv.id, r.v, status, null);
  await exec("INSERT INTO sky_ad_review_log (campaign_id, action, note) VALUES (?, ?, ?)", [cid, submit ? (auto ? "approved" : "submitted") : "edited", auto ? "Auto-approved (trusted advertiser)" : null]);
  if (submit) {
    if (!auto) {
      await notifyTemplate("ad.submitted", await staffTargets(), { name: r.v.name, advertiser: m.adv.name, slot: r.v.slot.label }, { dedupe: `adsub:${cid}` });
    }
    await emitEvent(auto ? "ad.campaign.approved" : "ad.campaign.submitted", { campaignId: cid, advertiserId: m.adv.id, slot: r.v.slot.slot_key, ownerRole: m.adv.owner_role, ownerId: m.adv.owner_id }, { role: m.s.role, id: m.s.uid });
  }
  refresh(m.s.role);
  return { ...res(true, !submit ? "Draft saved" : auto ? "Approved — your ad can show now" : "Sent for review — we usually reply within one working day"), id: cid };
}

/** pause | resume | end | withdraw (pending → draft) | delete (drafts only) */
export async function setMyCampaignStatusAction(_p: ActionResult, fd: FormData): Promise<Res> {
  const m = await me();
  if (m.error !== undefined) return res(false, m.error);
  const c = await getCampaign(Number(field(fd, "id")));
  if (!c || c.advertiser_id !== m.adv.id) return res(false, "That campaign isn’t yours.");
  const op = field(fd, "op");
  if (op === "pause" && c.status === "approved") await exec("UPDATE sky_ad_campaigns SET status = 'paused', pause_reason = 'advertiser' WHERE id = ?", [c.id]);
  else if (op === "resume" && c.status === "paused") {
    if (c.pause_reason === "staff" || c.pause_reason === "fraud") return res(false, "Our team paused this ad — please write to support to restart it.");
    if (m.adv.balance <= 0) return res(false, "Top up your wallet first.");
    if (Number(c.spend) >= Number(c.budget_total)) return res(false, "This campaign has used its budget.");
    await exec("UPDATE sky_ad_campaigns SET status = 'approved', pause_reason = NULL WHERE id = ?", [c.id]);
  } else if (op === "end" && ["approved", "paused", "pending"].includes(c.status)) await exec("UPDATE sky_ad_campaigns SET status = 'ended' WHERE id = ?", [c.id]);
  else if (op === "withdraw" && c.status === "pending") await exec("UPDATE sky_ad_campaigns SET status = 'draft' WHERE id = ?", [c.id]);
  else if (op === "delete" && ["draft", "rejected"].includes(c.status)) {
    await exec("DELETE FROM sky_ad_review_log WHERE campaign_id = ?", [c.id]);
    await exec("DELETE FROM sky_ad_campaigns WHERE id = ?", [c.id]);
  } else return res(false, "That can’t be done to this campaign right now.");
  await exec("INSERT INTO sky_ad_review_log (campaign_id, action, note) VALUES (?, ?, 'By the advertiser')", [c.id, op === "delete" ? "deleted" : op === "withdraw" ? "edited" : op === "end" ? "ended" : op === "pause" ? "paused" : "resumed"]).catch(() => undefined);
  refresh(m.s.role);
  return res(true, { pause: "Paused — you’re not charged while it’s paused", resume: "Back on", end: "Campaign ended", withdraw: "Taken back to a draft", delete: "Deleted" }[op] ?? "Done");
}

/** Step 1 of a wallet top-up: the server stores the amount, the browser then pays it with <PayButton purpose="ad_wallet" refId=…/>. */
export async function createTopupAction(amountRaw: number): Promise<{ ok: boolean; error?: string; topupId?: number; payable?: number; amount?: number }> {
  const m = await me();
  if ("error" in m) return { ok: false, error: m.error };
  const s = await getAdSettings();
  const amount = round2(Number(amountRaw));
  if (!Number.isFinite(amount) || amount < s.min_topup) return { ok: false, error: `The smallest top-up is ${inr(s.min_topup)}.` };
  if (amount > s.max_topup) return { ok: false, error: `The largest single top-up is ${inr(s.max_topup)}.` };
  const dup = await one<{ id: number }>("SELECT id FROM sky_ad_topups WHERE advertiser_id = ? AND status = 'pending_payment' AND amount = ? ORDER BY id DESC LIMIT 1", [m.adv.id, amount]);
  const id = dup?.id ?? (await exec("INSERT INTO sky_ad_topups (advertiser_id, amount, gst_percent) VALUES (?, ?, ?)", [m.adv.id, amount, s.gst_percent])).insertId;
  refresh(m.s.role);
  return { ok: true, topupId: id, amount, payable: round2(amount * (1 + s.gst_percent / 100)) };
}

export async function cancelTopupAction(id: number): Promise<{ ok: boolean; error?: string }> {
  const m = await me();
  if ("error" in m) return { ok: false, error: m.error };
  const r = await exec("UPDATE sky_ad_topups SET status = 'cancelled' WHERE id = ? AND advertiser_id = ? AND status = 'pending_payment'", [Number(id), m.adv.id]);
  refresh(m.s.role);
  return r.affectedRows ? { ok: true } : { ok: false, error: "That top-up can’t be cancelled." };
}

/** Ask for the unused balance back. Staff decide; the amount leaves the wallet only when they approve. */
export async function requestRefundAction(_p: ActionResult, fd: FormData): Promise<Res> {
  const m = await me();
  if (m.error !== undefined) return res(false, m.error);
  const amount = round2(Number(field(fd, "amount")));
  if (!Number.isFinite(amount) || amount < 100) return res(false, "The smallest refund is ₹100.");
  if (amount > m.adv.balance) return res(false, `You only have ${inr(m.adv.balance)} unused in your wallet.`);
  const open = await one("SELECT id FROM sky_ad_refunds WHERE advertiser_id = ? AND status IN ('requested','approved')", [m.adv.id]);
  if (open) return res(false, "You already have a refund request open — we’ll update it soon.");
  const reason = field(fd, "reason").slice(0, 255);
  if (containsContact(reason)) return res(false, "Please leave phone numbers and e-mails out of the note.");
  const r = await exec("INSERT INTO sky_ad_refunds (advertiser_id, amount, reason) VALUES (?, ?, ?)", [m.adv.id, amount, reason || null]);
  await tellStaff("Ad wallet refund requested", `${m.adv.name} asked for ${inr(amount)} back.`, "/admin/ads?tab=money", `adref:${r.insertId}`);
  await emitEvent("ad.refund.requested", { refundId: r.insertId, advertiserId: m.adv.id, amount }, { role: m.s.role, id: m.s.uid });
  refresh(m.s.role);
  return res(true, "Refund requested — we’ll review it within two working days");
}

/** GSTIN + billing name for receipts. */
export async function saveMyBillingAction(_p: ActionResult, fd: FormData): Promise<Res> {
  const m = await me();
  if (m.error !== undefined) return res(false, m.error);
  const gstin = field(fd, "gstin").toUpperCase().slice(0, 20);
  if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return res(false, "That GSTIN doesn’t look right (15 characters).");
  const name = field(fd, "name").slice(0, 160) || m.adv.name;
  await exec("UPDATE sky_ad_advertisers SET gstin = ?, name = ? WHERE id = ?", [gstin || null, name, m.adv.id]);
  refresh(m.s.role);
  return res(true, "Billing details saved — they appear on your receipts");
}

/* ── Public "Advertise with us" enquiry ───────────────────────────────────────────────── */
export async function advertiseEnquiryAction(_p: ActionResult, fd: FormData): Promise<Res> {
  const { clientIp } = await import("@/lib/rateLimit");
  if (!await allowShared(`adenq:${await clientIp()}`, 4, 60 * 60_000)) return res(false, "That’s a few too many in a row — please try again later.");
  if (field(fd, "website")) return res(true, "Thank you!"); // honeypot
  const name = field(fd, "name").slice(0, 120);
  const email = field(fd, "email").slice(0, 160);
  if (name.length < 2) return res(false, "Tell us your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res(false, "Enter an e-mail we can reply to.");
  const phone = field(fd, "phone").replace(/[^\d+ -]/g, "").slice(0, 30);
  const r = await exec("INSERT INTO sky_ad_enquiries (name, business, email, phone, city, budget_band, goal, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
    name, field(fd, "business").slice(0, 160), email, phone, field(fd, "city").slice(0, 80), field(fd, "budget_band").slice(0, 30), field(fd, "goal").slice(0, 60), field(fd, "message").slice(0, 3000) || null,
  ]);
  await tellStaff("New advertising enquiry", `${name}${field(fd, "business") ? ` (${field(fd, "business").slice(0, 60)})` : ""} wants to advertise on Sky Brand.`, "/admin/ads?tab=enquiries", `adenq:${r.insertId}`);
  await emitEvent("ad.enquiry.created", { enquiryId: r.insertId, city: field(fd, "city"), budgetBand: field(fd, "budget_band") });
  return res(true, "Thank you! Our advertising team will write to you within one working day.");
}

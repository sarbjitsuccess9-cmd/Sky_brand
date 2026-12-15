"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { notifyTemplate } from "@/features/notifications/notify";
import { field } from "@/lib/utils";
import { addExtraCredits, createEnquiry, syncPlanQuota, upsertPartner } from "./enquiryAdapter";
import { activateSubscription, refreshRating, setProStatus } from "./lifecycle";
import { bookQuotePayment } from "./money";
import { getPro, getPlan } from "./queries";
import { clearProSettings } from "./settings";
import { PRO_STATUSES, parseChecklists, parseStages, slugKey, type ProStatus } from "./types";
import { decryptSensitive } from "@/features/funding/crypto";

// Admin → Professionals writes. Each one needs pros → edit (or delete) and leaves an audit row. Staff can change what a professional is allowed to do,
// never the other way round: nothing in the partner panel can reach these.

const ok = (message: string): ActionResult => ({ ok: true, message, ts: Date.now() });
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const num = (fd: FormData, k: string) => Number(String(fd.get(k) ?? "").replace(/,/g, ""));
const reload = () => revalidatePath("/admin/pros", "layout");

/* ── Verification ────────────────────────────────────────────────────────────────────── */
export async function setProStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const status = field(fd, "status") as ProStatus;
  const reason = field(fd, "reason");
  if (!PRO_STATUSES.includes(status)) return fail("Unknown status.");
  if (["rejected", "suspended"].includes(status) && reason.length < 5) return fail("Give a reason — the professional sees it.");
  const before = await getPro(id);
  if (!before) return fail("Professional not found.");
  if (status === "verified") {
    const kyc = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_pro_kyc WHERE pro_id = ? AND status = 'approved'", [id]);
    if (!kyc?.n && field(fd, "force") !== "1") return fail("No approved verification paper yet. Approve one first, or tick “verify without a paper”.");
  }
  await setProStatus(id, status, reason || null, s.uid);
  await audit({ action: `pro.${status}`, module: "pros", targetType: "pro", targetId: id, detail: reason || undefined, before: { status: before.status }, after: { status } });
  reload();
  return ok(status === "verified" ? "Verified. They can pick enquiries now." : `Status changed to ${status}.`);
}

export async function reviewKycAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const to = field(fd, "decision") === "approve" ? "approved" : "rejected";
  const note = field(fd, "note").slice(0, 250);
  if (to === "rejected" && note.length < 3) return fail("Say what's wrong with it.");
  const k = await one<{ pro_id: number }>("SELECT pro_id FROM sky_pro_kyc WHERE id = ?", [id]);
  if (!k) return fail("Paper not found.");
  await exec("UPDATE sky_pro_kyc SET status = ?, note = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?", [to, note || null, s.uid, id]);
  await audit({ action: `pro.kyc_${to}`, module: "pros", targetType: "pro", targetId: k.pro_id, detail: `Paper #${id}${note ? ` — ${note}` : ""}` });
  reload();
  return ok(to === "approved" ? "Paper approved." : "Paper sent back.");
}

export async function revealKycNumberAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "export");
  const k = await one<{ pro_id: number; number_enc: string | null }>("SELECT pro_id, number_enc FROM sky_pro_kyc WHERE id = ?", [Number(field(fd, "id"))]);
  if (!k?.number_enc) return fail("No number on this paper.");
  await audit({ action: "pro.kyc_reveal", module: "pros", targetType: "pro", targetId: k.pro_id, detail: "Full number shown to staff" });
  try { return ok(`Number: ${decryptSensitive(k.number_enc)}`); } catch { return fail("Couldn't decrypt it."); }
}

export async function deleteProAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "delete");
  const id = Number(field(fd, "id"));
  const p = await getPro(id);
  if (!p) return fail("Professional not found.");
  const open = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_pro_cases WHERE pro_id = ? AND status = 'open'", [id]);
  if (open?.n) return fail("They still have open cases — suspend them instead.");
  await exec("UPDATE sky_pros SET deleted_at = NOW(), status = 'suspended', email = CONCAT('deleted-', id, '-', email) WHERE id = ?", [id]);
  await exec("UPDATE sky_enquiry_partners SET is_active = 0 WHERE partner_role = 'pro' AND partner_id = ?", [id]);
  await audit({ action: "pro.delete", module: "pros", targetType: "pro", targetId: id, detail: p.public_code });
  reload();
  return ok("Removed. Their cases and money records stay for the books.");
}

/* ── Per-professional controls ───────────────────────────────────────────────────────── */
export async function proControlsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const p = await getPro(id);
  if (!p) return fail("Professional not found.");
  const pct = field(fd, "commission_pct");
  const commission = pct === "" ? null : Math.min(60, Math.max(0, Number(pct)));
  if (commission !== null && !Number.isFinite(commission)) return fail("Commission must be a number.");
  const maxOpen = Math.max(1, Math.min(500, Math.round(num(fd, "max_open")) || p.max_open));
  await exec("UPDATE sky_pros SET featured = ?, commission_pct = ?, max_open = ? WHERE id = ?", [fd.get("featured") ? 1 : 0, commission, maxOpen, id]);
  await upsertPartner(id);
  await audit({ action: "pro.controls", module: "pros", targetType: "pro", targetId: id, before: { featured: p.featured, commission: p.commission_pct, max_open: p.max_open }, after: { featured: fd.get("featured") ? 1 : 0, commission, max_open: maxOpen } });
  reload();
  return ok("Saved.");
}

export async function grantPlanAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const plan = await getPlan(field(fd, "plan_key"));
  const days = Math.max(1, Math.min(365, Math.round(num(fd, "days")) || 30));
  if (!plan || !(await getPro(id))) return fail("Plan or professional not found.");
  const r = await exec("INSERT INTO sky_pro_subscriptions (pro_id, plan_key, status, amount, gst_percent, duration_days) VALUES (?, ?, 'pending_payment', 0, 0, ?)", [id, plan.plan_key, days]);
  await activateSubscription(r.insertId, 0);
  await audit({ action: "pro.plan_grant", module: "pros", targetType: "pro", targetId: id, detail: `${plan.label} for ${days} days (no charge)` });
  reload();
  return ok(`${plan.label} plan given for ${days} days.`);
}

export async function giftCreditsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const n = Math.round(num(fd, "credits"));
  if (!n || Math.abs(n) > 500) return fail("Enter a number of credits (negative takes some back).");
  if (!(await getPro(id))) return fail("Professional not found.");
  await addExtraCredits(id, n);
  await notifyTemplate("pro.plan_active", { role: "pro", id }, { plan: "Extra leads", detail: `${n > 0 ? "+" : ""}${n} credits from Sky.` });
  await audit({ action: "pro.credits", module: "pros", targetType: "pro", targetId: id, detail: `${n > 0 ? "+" : ""}${n} credits — ${field(fd, "note") || "no note"}` });
  reload();
  return ok(`${n > 0 ? "Added" : "Removed"} ${Math.abs(n)} credits.`);
}

export async function adjustLedgerAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const amount = Math.round(num(fd, "amount") * 100) / 100;
  const note = field(fd, "note");
  if (!amount || Math.abs(amount) > 1_000_000) return fail("Enter an amount (negative takes money off).");
  if (note.length < 5) return fail("Write the reason — it's shown to the professional.");
  if (!(await getPro(id))) return fail("Professional not found.");
  await exec("INSERT INTO sky_pro_ledger (pro_id, kind, amount, ref_type, ref_id, note, created_by) VALUES (?, 'adjustment', ?, 'staff', ?, ?, ?)", [id, amount, Date.now() % 2_000_000_000, note.slice(0, 250), s.uid]);
  await audit({ action: "pro.ledger_adjust", module: "pros", targetType: "pro", targetId: id, detail: `${amount > 0 ? "+" : ""}${amount} — ${note}` });
  reload();
  return ok("Adjustment booked.");
}

export async function moderateReviewAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const r = await one<{ pro_id: number; status: string }>("SELECT pro_id, status FROM sky_pro_reviews WHERE id = ?", [Number(field(fd, "id"))]);
  if (!r) return fail("Review not found.");
  const to = r.status === "published" ? "hidden" : "published";
  await exec("UPDATE sky_pro_reviews SET status = ? WHERE id = ?", [to, Number(field(fd, "id"))]);
  await refreshRating(r.pro_id);
  await audit({ action: `pro.review_${to}`, module: "pros", targetType: "pro", targetId: r.pro_id, detail: `Review #${field(fd, "id")}` });
  reload();
  return ok(to === "hidden" ? "Review hidden." : "Review shown again.");
}

/* ── Money ───────────────────────────────────────────────────────────────────────────── */
export async function markQuotePaidAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("pros", "edit");
  const r = await bookQuotePayment(Number(field(fd, "id")), s.uid);
  if (!r.ok) return fail(r.error ?? "Couldn't book it.");
  await audit({ action: "pro.quote_paid", module: "pros", targetType: "quote", targetId: field(fd, "id"), detail: `Net to professional ₹${r.net}` });
  reload();
  return ok(`Booked. ₹${(r.net ?? 0).toLocaleString("en-IN")} is now in their wallet after Sky's cut.`);
}

export async function decidePayoutAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const to = field(fd, "decision");
  const ref = field(fd, "reference").slice(0, 100);
  const note = field(fd, "note").slice(0, 250);
  const p = await one<{ id: number; pro_id: number; amount: number; status: string }>("SELECT id, pro_id, amount, status FROM sky_pro_payouts WHERE id = ?", [id]);
  if (!p || ["paid", "rejected"].includes(p.status)) return fail("This payout is already settled.");
  if (to === "approve") await exec("UPDATE sky_pro_payouts SET status = 'approved', decided_by = ?, decided_at = NOW() WHERE id = ?", [s.uid, id]);
  else if (to === "paid") {
    if (ref.length < 3) return fail("Enter the transfer reference (UTR) so the books match.");
    await exec("UPDATE sky_pro_payouts SET status = 'paid', reference = ?, note = ?, decided_by = ?, decided_at = NOW() WHERE id = ?", [ref, note || null, s.uid, id]);
    await exec("INSERT IGNORE INTO sky_pro_ledger (pro_id, kind, amount, ref_type, ref_id, note, created_by) VALUES (?, 'payout', ?, 'payout', ?, ?, ?)", [p.pro_id, -p.amount, id, `Payout ref ${ref}`, s.uid]);
  } else if (to === "reject") {
    if (note.length < 3) return fail("Tell them why.");
    await exec("UPDATE sky_pro_payouts SET status = 'rejected', note = ?, decided_by = ?, decided_at = NOW() WHERE id = ?", [note, s.uid, id]);
  } else return fail("Unknown decision.");
  const label = to === "paid" ? "paid" : to === "approve" ? "approved" : "declined";
  await notifyTemplate("pro.payout", { role: "pro", id: p.pro_id }, { status: label, detail: to === "paid" ? `₹${p.amount.toLocaleString("en-IN")} sent. Reference ${ref}.` : to === "approve" ? "Approved — it will be sent shortly." : note });
  await audit({ action: `pro.payout_${label}`, module: "pros", targetType: "pro", targetId: p.pro_id, detail: `Payout #${id} ₹${p.amount}${ref ? ` ref ${ref}` : ""}` });
  reload();
  return ok(`Payout ${label}.`);
}

/* ── Complaints ──────────────────────────────────────────────────────────────────────── */
export async function updateComplaintAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const status = field(fd, "status");
  if (!["open", "investigating", "resolved", "dismissed"].includes(status)) return fail("Unknown status.");
  const resolution = field(fd, "resolution").slice(0, 480);
  if (["resolved", "dismissed"].includes(status) && resolution.length < 3) return fail("Write a short outcome.");
  const c = await one<{ pro_id: number }>("SELECT pro_id FROM sky_pro_complaints WHERE id = ?", [id]);
  if (!c) return fail("Complaint not found.");
  await exec("UPDATE sky_pro_complaints SET status = ?, resolution = ?, handled_by = ?, resolved_at = IF(? IN ('resolved','dismissed'), NOW(), NULL) WHERE id = ?", [status, resolution || null, s.uid, status, id]);
  await audit({ action: `pro.complaint_${status}`, module: "pros", targetType: "pro", targetId: c.pro_id, detail: resolution || `Complaint #${id}` });
  reload();
  return ok("Complaint updated.");
}
export async function logComplaintAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const id = Number(field(fd, "id"));
  const body = field(fd, "body");
  if (!(await getPro(id)) || body.length < 10) return fail("Describe the problem.");
  await exec("INSERT INTO sky_pro_complaints (pro_id, body) VALUES (?, ?)", [id, body.slice(0, 1500)]);
  await audit({ action: "pro.complaint_log", module: "pros", targetType: "pro", targetId: id });
  reload();
  return ok("Complaint logged.");
}

/* ── Types, categories, plans, packs, rules, chains ──────────────────────────────────── */
export async function saveTypeAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const existing = field(fd, "type_key");
  const label = field(fd, "label").slice(0, 60);
  if (label.length < 2) return fail("Give it a name, like “Company Secretary”.");
  const key = existing || slugKey(field(fd, "new_key") || label);
  if (!key) return fail("Couldn't make a key from that name.");
  const stages = parseStages(field(fd, "stages"));
  const checklists = parseChecklists(field(fd, "checklists"));
  const args = [
    key, label, (field(fd, "plural") || `${label}s`).slice(0, 60), field(fd, "tagline").slice(0, 160), field(fd, "description").slice(0, 500) || null,
    field(fd, "registration_label").slice(0, 80) || "Registration / licence number", fd.get("requires_licence") ? 1 : 0, stages.length ? JSON.stringify(stages) : null,
    Object.keys(checklists).length ? JSON.stringify(checklists) : null, Math.round(num(fd, "sort_order")) || 0, fd.get("is_active") ? 1 : 0,
  ];
  await exec(
    `INSERT INTO sky_pro_types (type_key, label, plural, tagline, description, registration_label, requires_licence, stages, checklists, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), plural = VALUES(plural), tagline = VALUES(tagline), description = VALUES(description), registration_label = VALUES(registration_label),
       requires_licence = VALUES(requires_licence), stages = VALUES(stages), checklists = VALUES(checklists), sort_order = VALUES(sort_order), is_active = VALUES(is_active)`, args);
  await audit({ action: existing ? "pro.type_edit" : "pro.type_add", module: "pros", targetType: "pro_type", targetId: key, detail: label });
  reload();
  return ok(existing ? "Type saved." : "Type added — professionals can sign up as this now.");
}

export async function saveCategoryMapAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const cats = await (await import("./adminQueries")).adminCategoryMap();
  const types = new Set((await (await import("./queries")).listTypes(true)).map((t) => t.type_key));
  for (const c of cats) {
    const chosen = fd.getAll(`cat_${c.cat_key}`).map(String).filter((t) => types.has(t));
    await exec("UPDATE sky_enquiry_categories SET partner_types = ? WHERE cat_key = ?", [chosen.join(","), c.cat_key]);
  }
  await audit({ action: "pro.category_map", module: "pros", detail: "Which professionals see which kinds of enquiry" });
  reload();
  return ok("Saved. New enquiries follow this from now on.");
}

export async function savePlanAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const existing = field(fd, "plan_key");
  const label = field(fd, "label").slice(0, 60);
  if (label.length < 2) return fail("Give the plan a name.");
  const key = existing || slugKey(field(fd, "new_key") || label).slice(0, 30);
  const price = num(fd, "price");
  const gst = num(fd, "gst_percent");
  if (!(price >= 0) || !(gst >= 0 && gst <= 28)) return fail("Price must be 0 or more and GST between 0 and 28.");
  if (!existing && (await getPlan(key))) return fail("A plan with that name already exists.");
  await exec(
    `INSERT INTO sky_pro_plans (plan_key, label, tagline, price, duration_days, gst_percent, monthly_picks, priority, max_open, perks, type_keys, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), tagline = VALUES(tagline), price = VALUES(price), duration_days = VALUES(duration_days), gst_percent = VALUES(gst_percent), monthly_picks = VALUES(monthly_picks),
       priority = VALUES(priority), max_open = VALUES(max_open), perks = VALUES(perks), type_keys = VALUES(type_keys), is_active = VALUES(is_active), sort_order = VALUES(sort_order)`,
    [key, label, field(fd, "tagline").slice(0, 160), price, Math.max(1, Math.round(num(fd, "duration_days")) || 30), gst, Math.max(0, Math.round(num(fd, "monthly_picks"))), Math.max(0, Math.round(num(fd, "priority"))),
      Math.max(1, Math.round(num(fd, "max_open")) || 10), field(fd, "perks").slice(0, 500) || null, fd.getAll("type_keys").map(String).join(",").slice(0, 250), fd.get("is_active") ? 1 : 0, Math.round(num(fd, "sort_order")) || 0]);
  await syncPlanQuota();
  await audit({ action: existing ? "pro.plan_edit" : "pro.plan_add", module: "pros", targetType: "pro_plan", targetId: key, detail: `${label} ₹${price}, ${num(fd, "monthly_picks")} leads/month` });
  reload();
  return ok("Plan saved. Prices apply to the next purchase; running plans keep their term.");
}

export async function savePackAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const existing = field(fd, "pack_key");
  const label = field(fd, "label").slice(0, 60);
  const credits = Math.round(num(fd, "credits"));
  const price = num(fd, "price");
  if (label.length < 2 || !(credits > 0) || !(price > 0)) return fail("A pack needs a name, a number of credits and a price.");
  const key = existing || slugKey(field(fd, "new_key") || label).slice(0, 30);
  await exec(
    `INSERT INTO sky_pro_credit_packs (pack_key, label, credits, price, gst_percent, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), credits = VALUES(credits), price = VALUES(price), gst_percent = VALUES(gst_percent), is_active = VALUES(is_active), sort_order = VALUES(sort_order)`,
    [key, label, credits, price, Math.min(28, Math.max(0, num(fd, "gst_percent"))), fd.get("is_active") ? 1 : 0, Math.round(num(fd, "sort_order")) || 0]);
  await audit({ action: existing ? "pro.pack_edit" : "pro.pack_add", module: "pros", targetType: "pro_pack", targetId: key, detail: `${credits} credits ₹${price}` });
  reload();
  return ok("Credit pack saved.");
}

export async function saveSettingsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const rules: Record<string, [number, number]> = { commission_pct: [0, 60], min_payout: [0, 1_000_000], payout_hold_days: [0, 90], review_window_days: [1, 365] };
  const changed: string[] = [];
  for (const [k, [lo, hi]] of Object.entries(rules)) {
    const v = num(fd, k);
    if (!Number.isFinite(v) || v < lo || v > hi) return fail(`${k.replace(/_/g, " ")} must be between ${lo} and ${hi}.`);
    await exec("INSERT INTO sky_pro_settings (skey, svalue) VALUES (?, ?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue)", [k, String(v)]);
    changed.push(`${k}=${v}`);
  }
  for (const k of ["auto_verify", "referral_enquiry"]) await exec("INSERT INTO sky_pro_settings (skey, svalue) VALUES (?, ?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue)", [k, fd.get(k) ? "1" : "0"]);
  clearProSettings();
  await audit({ action: "pro.settings", module: "pros", detail: changed.join(", ") });
  reload();
  return ok("Rules saved.");
}

export async function saveLinkAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const from = field(fd, "from_type"); const to = field(fd, "to_type");
  if (!from || !to || from === to) return fail("Pick two different types.");
  const a = await one("SELECT 1 AS x FROM sky_pro_types WHERE type_key = ?", [from]); const b = await one("SELECT 1 AS x FROM sky_pro_types WHERE type_key = ?", [to]);
  if (!a || !b) return fail("Unknown type.");
  await exec(
    "INSERT INTO sky_partner_links (from_type, to_type, note, weight, is_active) VALUES (?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE note = VALUES(note), weight = VALUES(weight), is_active = 1",
    [from, to, field(fd, "note").slice(0, 200) || null, Math.max(1, Math.min(10, Math.round(num(fd, "weight")) || 5))]);
  if (fd.get("both")) await exec("INSERT IGNORE INTO sky_partner_links (from_type, to_type, note, weight) VALUES (?, ?, ?, ?)", [to, from, field(fd, "note").slice(0, 200) || null, Math.max(1, Math.min(10, Math.round(num(fd, "weight")) || 5))]);
  await audit({ action: "pro.link_save", module: "pros", targetType: "pro_link", targetId: `${from}>${to}` });
  reload();
  return ok("Link saved. It's used to suggest the next professional on a case.");
}
export async function deleteLinkAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "delete");
  await exec("DELETE FROM sky_partner_links WHERE id = ?", [Number(field(fd, "id"))]);
  await audit({ action: "pro.link_delete", module: "pros", targetType: "pro_link", targetId: field(fd, "id") });
  reload();
  return ok("Link removed.");
}

export async function referralToEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pros", "edit");
  const r = await one<{ id: number; case_id: number; to_type: string; category: string | null; note: string | null; status: string }>("SELECT * FROM sky_pro_referrals WHERE id = ?", [Number(field(fd, "id"))]);
  if (!r || r.status !== "suggested") return fail("This suggestion was already handled.");
  if (field(fd, "decision") === "dismiss") {
    await exec("UPDATE sky_pro_referrals SET status = 'dismissed' WHERE id = ?", [r.id]);
    await audit({ action: "pro.referral_dismiss", module: "pros", targetType: "referral", targetId: r.id });
    reload();
    return ok("Dismissed.");
  }
  const c = await one<{ first_name: string; city: string | null; state: string | null; client_role: string | null; client_id: number | null; need_text: string | null; code: string }>("SELECT first_name, city, state, client_role, client_id, need_text, code FROM sky_pro_cases WHERE id = ?", [r.case_id]);
  if (!c) return fail("Case not found.");
  const cat = r.category ?? (await one<{ cat_key: string }>("SELECT cat_key FROM sky_enquiry_categories WHERE FIND_IN_SET(?, partner_types) AND is_active = 1 ORDER BY sort_order LIMIT 1", [r.to_type]))?.cat_key ?? "other";
  let e: { id: number; code: string };
  try {
    e = await createEnquiry({ category: cat, need: `${r.note ?? "Suggested by your professional."} (Follow-up to ${c.code})`, firstName: c.first_name, city: c.city, state: c.state, ownerRole: c.client_role, ownerId: c.client_id, source: "pro_referral", sourceRef: `case:${c.code}` });
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Couldn't open the enquiry.");
  }
  await exec("UPDATE sky_pro_referrals SET status = 'enquiry_created', enquiry_id = ? WHERE id = ?", [e.id, r.id]);
  await audit({ action: "pro.referral_enquiry", module: "pros", targetType: "referral", targetId: r.id, detail: `Enquiry ${e.code}` });
  reload();
  return ok(`Enquiry ${e.code} opened for the next professional.`);
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { field } from "@/lib/utils";
import { allow } from "@/lib/rateLimit";
import { emitEvent } from "@/features/automation/emit";
import { notifyStaff, notifyTemplate } from "@/features/notifications/notify";
import { encryptSensitive } from "@/features/funding/crypto";
import type { ActionResult } from "@/features/admin/types";
import { declineOffer, getOffer, pickEnquiry, releaseEnquiry, upsertPartner } from "./enquiryAdapter";
import { afterPick } from "./lifecycle";
import { getCase } from "./cases";
import { balanceOf } from "./money";
import { getPro, getType, stagesOf, type Pro } from "./queries";
import { savePrivate, PrivateFileError } from "./files";
import { proNumber } from "./settings";
import { redactContacts } from "@/features/privacy/redact";
import { SERVICE_AREAS } from "./types";

// Actions of the professional's own panel (/pro). Every one resolves the professional from the session — nothing is read from a form field
// except the thing being edited, and that thing is always re-checked against pro_id. No admin authority lives here.

const ok = (message: string): ActionResult => ({ ok: true, message, ts: Date.now() });
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const num = (fd: FormData, k: string) => Number(String(fd.get(k) ?? "").replace(/,/g, ""));
const CATEGORY_RE = /^[a-z0-9_]{2,40}$/;

async function me(): Promise<Pro> {
  const s = await requireRole("pro", "/pro");
  const p = await getPro(s.uid);
  if (!p || ["rejected", "suspended"].includes(p.status)) redirect("/pro"); // the panel layout explains why they are paused
  return p;
}
const refresh = () => revalidatePath("/pro", "layout");

/* ── Profile ─────────────────────────────────────────────────────────────────────────── */
export async function saveProfileAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const name = field(fd, "name").slice(0, 120);
  if (name.length < 2) return fail("Tell us your name.");
  const mobile = field(fd, "mobile");
  if (!/^[0-9+\s-]{8,15}$/.test(mobile)) return fail("Enter a valid mobile number.");
  const area = SERVICE_AREAS.some((a) => a.key === field(fd, "service_area")) ? field(fd, "service_area") : "india";
  let typeKey = pro.type_key;
  if (pro.status === "pending" && field(fd, "type_key") && (await getType(field(fd, "type_key")))) typeKey = field(fd, "type_key");
  const cats = fd.getAll("categories").map(String).filter((c) => CATEGORY_RE.test(c)).join(",").slice(0, 250);
  const bio = redactContacts(field(fd, "bio").slice(0, 1200)).text;
  const services = redactContacts(field(fd, "services_text").slice(0, 1200)).text;
  const regNo = field(fd, "registration_no").slice(0, 80) || null;
  const reg_changed = pro.status === "verified" && regNo !== pro.registration_no;
  await exec(
    `UPDATE sky_pros SET name = ?, mobile = ?, business_name = ?, registration_no = ?, city = ?, state = ?, pincode = ?, service_area = ?, languages = ?, experience_years = ?, bio = ?, services_text = ?,
       categories = ?, type_key = ?, max_open = ?, status = IF(?, 'pending', status), status_reason = IF(?, 'Registration number changed — we will re-check it.', status_reason) WHERE id = ?`,
    [name, mobile, field(fd, "business_name").slice(0, 160) || null, regNo, field(fd, "city").slice(0, 80) || null, field(fd, "state").slice(0, 80) || null, field(fd, "pincode").slice(0, 10) || null, area,
      field(fd, "languages").slice(0, 200) || null, Math.max(0, Math.min(70, Math.round(num(fd, "experience_years")) || 0)), bio || null, services || null, cats, typeKey,
      Math.max(1, Math.min(200, Math.round(num(fd, "max_open")) || 10)), reg_changed ? 1 : 0, reg_changed ? 1 : 0, pro.id],
  );
  await upsertPartner(pro.id);
  if (reg_changed) await notifyStaff({ topic: "documents", title: `${name} changed their registration number`, body: "Check it again before they pick new enquiries.", link: `/admin/pros/${pro.id}` });
  refresh();
  return ok(reg_changed ? "Saved. We'll re-check your registration number." : "Profile saved.");
}

export async function toggleAcceptingAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const on = field(fd, "accepting") === "1" ? 1 : 0;
  await exec("UPDATE sky_pros SET accepting = ? WHERE id = ?", [on, pro.id]);
  await upsertPartner(pro.id);
  refresh();
  return ok(on ? "You're taking new enquiries again." : "New enquiries are paused. Your open cases are unaffected.");
}

export async function saveAvailabilityAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  for (let d = 0; d < 7; d++) {
    const on = fd.get(`on_${d}`) ? 1 : 0;
    const st = /^\d{2}:\d{2}$/.test(field(fd, `from_${d}`)) ? field(fd, `from_${d}`) : "10:00";
    const en = /^\d{2}:\d{2}$/.test(field(fd, `to_${d}`)) ? field(fd, `to_${d}`) : "18:00";
    await exec("INSERT INTO sky_pro_availability (pro_id, weekday, is_on, start_time, end_time) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE is_on = VALUES(is_on), start_time = VALUES(start_time), end_time = VALUES(end_time)", [pro.id, d, on, st, en]);
  }
  refresh();
  return ok("Your hours are saved.");
}

export async function addServiceAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const title = field(fd, "title").slice(0, 120);
  const from = num(fd, "price_from"); const to = num(fd, "price_to");
  if (title.length < 3) return fail("Name the service.");
  if (!(from >= 0) || !(to >= from)) return fail("The top of the price band must be at least the bottom.");
  if (((await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_pro_services WHERE pro_id = ?", [pro.id]))?.n ?? 0) >= 30) return fail("That's plenty — remove one before adding another.");
  const cat = CATEGORY_RE.test(field(fd, "cat_key")) ? field(fd, "cat_key") : null;
  await exec("INSERT INTO sky_pro_services (pro_id, cat_key, title, description, price_from, price_to) VALUES (?, ?, ?, ?, ?, ?)", [pro.id, cat, title, redactContacts(field(fd, "description").slice(0, 300)).text || null, from, to]);
  refresh();
  return ok("Service added to your profile card.");
}
export async function removeServiceAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  await exec("DELETE FROM sky_pro_services WHERE id = ? AND pro_id = ?", [Number(field(fd, "id")), pro.id]);
  refresh();
  return ok("Service removed.");
}

/* ── Verification papers ─────────────────────────────────────────────────────────────── */
export async function uploadKycAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  if (!allow(`pro-kyc:${pro.id}`, 12, 60 * 60_000)) return fail("Too many uploads — try again in a little while.");
  const kind = ["licence", "id_proof", "pan", "address", "photo", "other"].includes(field(fd, "kind")) ? field(fd, "kind") : "other";
  let saved;
  try { saved = await savePrivate(fd.get("file") as File | null, "kyc"); } catch (e) { return fail(e instanceof PrivateFileError ? e.message : "We couldn't save that file."); }
  const number = field(fd, "number").replace(/\s/g, "").slice(0, 30);
  if (!saved && !number) return fail("Attach the paper or type its number.");
  await exec(
    "INSERT INTO sky_pro_kyc (pro_id, kind, label, number_enc, number_last4, stored_path, original_name, mime) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [pro.id, kind, field(fd, "label").slice(0, 120) || null, number ? encryptSensitive(number) : null, number ? number.slice(-4) : null, saved?.path ?? null, saved?.name ?? null, saved?.mime ?? null],
  );
  if (pro.status === "pending") await notifyStaff({ topic: "documents", title: `${pro.name} sent a verification paper`, body: "Review it in Professionals → Applications.", link: `/admin/pros/${pro.id}` });
  refresh();
  return ok("Received. Sky staff will review it within 48 hours.");
}

/* ── Enquiries: pick / pass / hand back ──────────────────────────────────────────────── */
export async function pickEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  if (!allow(`pro-pick:${pro.id}`, 40, 60 * 60_000)) return fail("Slow down — too many picks in an hour.");
  const enquiryId = Number(field(fd, "enquiry_id"));
  const r = await pickEnquiry(pro.id, enquiryId);
  if (!r.ok) return fail(r.error);
  const { threadId } = await afterPick(pro.id, r.caseId);
  refresh();
  return { ok: true, message: threadId ? "It's yours. The recorded chat with the client is open." : "It's yours. Sky will connect you with the client — open the case to start.", ts: Date.now() };
}
export async function passEnquiryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  await declineOffer(pro.id, Number(field(fd, "enquiry_id")));
  refresh();
  return ok("Passed. It won't show up for you again.");
}
export async function releaseCaseAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const reason = field(fd, "reason");
  if (reason.length < 5) return fail("Tell us briefly why you're handing this back.");
  const r = await releaseEnquiry(pro.id, Number(field(fd, "case_id")), reason);
  if (!r.ok) return fail(r.error ?? "Couldn't hand it back.");
  refresh();
  return ok(r.refunded ? "Handed back and your credit is returned." : "Handed back. The credit isn't returned after the refund window.");
}

/* ── Cases ───────────────────────────────────────────────────────────────────────────── */
export async function updateCaseAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const c = await getCase(pro.id, Number(field(fd, "case_id")));
  if (!c) return fail("Case not found.");
  const type = await getType(pro.type_key);
  const stage = stagesOf(type).some((s) => s.key === field(fd, "stage")) ? field(fd, "stage") : c.stage;
  const due = /^\d{4}-\d{2}-\d{2}$/.test(field(fd, "due_at")) ? field(fd, "due_at") : null;
  await exec("UPDATE sky_pro_cases SET stage = ?, due_at = ?, notes = ? WHERE id = ?", [stage, due, field(fd, "notes").slice(0, 3000) || null, c.id]);
  refresh();
  return ok("Case updated.");
}
export async function closeCaseAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const c = await getCase(pro.id, Number(field(fd, "case_id")));
  if (!c || c.status !== "open") return fail("Case not found.");
  const outcome = field(fd, "outcome") === "won" ? "won" : "closed";
  await exec("UPDATE sky_pro_cases SET status = ?, closed_at = NOW() WHERE id = ?", [outcome, c.id]);
  if (c.enquiry_id) await exec("UPDATE sky_enquiry_picks SET state = 'completed' WHERE enquiry_id = ? AND partner_role = 'pro' AND partner_id = ?", [c.enquiry_id, pro.id]);
  await emitEvent("pro.case_closed", { caseId: c.id, proId: pro.id, outcome }, { role: "pro", id: pro.id });
  refresh();
  return ok(outcome === "won" ? "Marked as won — nice work." : "Case closed.");
}
export async function toggleTaskAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  await exec("UPDATE sky_pro_case_tasks t JOIN sky_pro_cases c ON c.id = t.case_id SET t.done_at = IF(t.done_at IS NULL, NOW(), NULL) WHERE t.id = ? AND c.pro_id = ?", [Number(field(fd, "id")), pro.id]);
  refresh();
  return ok("Checklist updated.");
}
export async function addTaskAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const c = await getCase(pro.id, Number(field(fd, "case_id")));
  const label = field(fd, "label").slice(0, 200);
  if (!c || label.length < 2) return fail("Write the task first.");
  await exec("INSERT INTO sky_pro_case_tasks (case_id, label, sort_order) SELECT ?, ?, COALESCE(MAX(sort_order), 0) + 1 FROM sky_pro_case_tasks WHERE case_id = ?", [c.id, label, c.id]);
  refresh();
  return ok("Task added.");
}

export async function uploadDeliverableAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const c = await getCase(pro.id, Number(field(fd, "case_id")));
  if (!c) return fail("Case not found.");
  let saved;
  try { saved = await savePrivate(fd.get("file") as File | null, "deliverables"); } catch (e) { return fail(e instanceof PrivateFileError ? e.message : "We couldn't save that file."); }
  if (!saved) return fail("Choose the file to share.");
  const title = field(fd, "title").slice(0, 160) || saved.name;
  await exec("INSERT INTO sky_pro_deliverables (case_id, pro_id, title, original_name, stored_path, mime, size_bytes) VALUES (?, ?, ?, ?, ?, ?, ?)", [c.id, pro.id, title, saved.name, saved.path, saved.mime, saved.size]);
  if (c.client_role && c.client_id) await notifyTemplate("pro.deliverable", { role: c.client_role, id: c.client_id }, { pro: pro.business_name || pro.name, title, link: c.thread_id ? `/${c.client_role === "entrepreneur" ? "engine" : "account"}/messages?t=${c.thread_id}` : "/account" });
  await emitEvent("pro.deliverable", { caseId: c.id, proId: pro.id }, { role: "pro", id: pro.id });
  refresh();
  return ok("Shared with the client.");
}

/* ── Quotes ──────────────────────────────────────────────────────────────────────────── */
export async function createQuoteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const c = await getCase(pro.id, Number(field(fd, "case_id")));
  const amount = num(fd, "amount"); const gst = num(fd, "gst_percent") || 0;
  if (!c) return fail("Case not found.");
  if (!(amount > 0) || amount > 10_000_000) return fail("Enter the fee in rupees.");
  if (gst < 0 || gst > 28) return fail("GST must be between 0 and 28.");
  const number = `QT${pro.id}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  await exec("INSERT INTO sky_pro_quotes (case_id, pro_id, number, title, amount, gst_percent, note, status, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'sent', NOW())", [c.id, pro.id, number, field(fd, "title").slice(0, 160) || c.title, amount, gst, redactContacts(field(fd, "note").slice(0, 500)).text || null]);
  await exec("UPDATE sky_pro_cases SET fee_amount = ? WHERE id = ?", [amount, c.id]);
  refresh();
  return ok(`Quote ${number} is ready. Tell the client in the chat.`);
}
export async function setQuoteStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const to = field(fd, "status");
  if (!["accepted", "declined", "invoiced"].includes(to)) return fail("Choose accepted, declined or invoiced.");
  const q = await one<{ id: number; status: string }>("SELECT id, status FROM sky_pro_quotes WHERE id = ? AND pro_id = ?", [Number(field(fd, "id")), pro.id]);
  if (!q || q.status === "paid") return fail("Quote not found.");
  if (to === "invoiced" && !["accepted", "invoiced"].includes(q.status)) return fail("A quote becomes an invoice once the client accepts it.");
  await exec("UPDATE sky_pro_quotes SET status = ?, decided_at = NOW() WHERE id = ?", [to, q.id]);
  if (to !== "declined") await notifyStaff({ topic: "payments", title: `A client ${to === "accepted" ? "accepted" : "was invoiced for"} a quote`, body: `${pro.business_name || pro.name} · confirm the payment in Professionals → Money when it arrives.`, link: "/admin/pros?tab=payouts" });
  refresh();
  return ok(to === "declined" ? "Marked as declined." : "Updated. Sky confirms the payment when the client pays.");
}

/* ── Next professional (the "works with" chain) ──────────────────────────────────────── */
export async function suggestNextAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const c = await getCase(pro.id, Number(field(fd, "case_id")));
  const toType = field(fd, "to_type");
  if (!c) return fail("Case not found.");
  const link = await one("SELECT id FROM sky_partner_links WHERE from_type = ? AND to_type = ? AND is_active = 1", [pro.type_key, toType]);
  if (!link) return fail("That kind of professional isn't linked to yours.");
  const cat = CATEGORY_RE.test(field(fd, "category")) ? field(fd, "category") : null;
  const r = await exec("INSERT INTO sky_pro_referrals (case_id, from_pro_id, to_type, category, note) VALUES (?, ?, ?, ?, ?)", [c.id, pro.id, toType, cat, redactContacts(field(fd, "note").slice(0, 300)).text || null]);
  await notifyStaff({ topic: "leads", title: `${pro.business_name || pro.name} suggests a ${toType.replace(/_/g, " ")} for case ${c.code}`, body: "Review it and open an enquiry if the client agrees.", link: "/admin/pros?tab=chains" });
  await emitEvent("pro.referral", { referralId: r.insertId, caseId: c.id, toType }, { role: "pro", id: pro.id });
  refresh();
  return ok("Suggestion sent to Sky. We'll check with the client before opening it.");
}

/* ── Reviews ─────────────────────────────────────────────────────────────────────────── */
export async function replyReviewAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  const reply = redactContacts(field(fd, "reply").slice(0, 600)).text;
  if (reply.length < 3) return fail("Write your reply first.");
  await exec("UPDATE sky_pro_reviews SET reply = ? WHERE id = ? AND pro_id = ?", [reply, Number(field(fd, "id")), pro.id]);
  refresh();
  return ok("Reply posted.");
}

/* ── Payouts ─────────────────────────────────────────────────────────────────────────── */
export async function requestPayoutAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const pro = await me();
  if (pro.status !== "verified") return fail("Payouts open once you're verified.");
  const amount = Math.round(num(fd, "amount") * 100) / 100;
  const dest = field(fd, "destination").slice(0, 200);
  const min = await proNumber("min_payout", 500);
  const b = await balanceOf(pro.id);
  if (!(amount >= min)) return fail(`The smallest payout is ₹${min.toLocaleString("en-IN")}.`);
  if (amount > b.available) return fail(`You can ask for up to ₹${b.available.toLocaleString("en-IN")} right now.`);
  if (dest.length < 5) return fail("Add the UPI ID or bank account we should pay.");
  await exec("INSERT INTO sky_pro_payouts (pro_id, amount, upi_or_bank) VALUES (?, ?, ?)", [pro.id, amount, encryptSensitive(dest)]);
  await notifyStaff({ topic: "payments", title: `Payout request: ${pro.business_name || pro.name}`, body: `₹${amount.toLocaleString("en-IN")} requested.`, link: "/admin/pros?tab=payouts" });
  refresh();
  return ok("Payout requested. Staff pay it within two working days.");
}

"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exec, one, query, transaction } from "@/lib/db";
import { env } from "@/lib/env";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { forgetRevocation } from "@/lib/sessionRevoke";
import { field } from "@/lib/utils";
import { requirePermission, type Action } from "@/features/admin/access";
import { PLANS, type ActionResult } from "@/features/admin/types";
import { legacyPlanEnum } from "@/features/home/plans";
import { emitEvent } from "@/features/automation/emit";
import { notify } from "@/features/notifications/notify";
import { sendMail } from "@/features/auth/mail";
import { sha256 } from "@/features/auth/reset";
import { decryptSecret } from "@/features/gateways/crypto";
import { adjustWallet } from "@/features/mlm/engine";
import { csAudit } from "./audit";
import { REVEAL_COLUMNS } from "./queries";
import { OWNER_COLUMN, parseRole, ROLE_DEFS, userHref, type UserRole } from "./roles";

// Admin authority on one account. Every action: permission check (users360 + the account type's module) → validate → write → audit.
const ok = (message: string, role?: UserRole, id?: number): ActionResult => {
  if (role && id) revalidatePath(userHref(role, id).split("?")[0]!);
  return { ok: true, message, ts: Date.now() };
};
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });

type Target = { role: UserRole; id: number };
function target(fd: FormData): Target | null {
  const role = parseRole(field(fd, "role"));
  const id = Number.parseInt(field(fd, "id"), 10);
  return role && Number.isFinite(id) && id > 0 ? { role, id } : null;
}
/** users360 + the account type's own module must both allow the action. */
async function guard(role: UserRole, action: Action, ...extra: string[]) {
  const s = await requirePermission("users360", action);
  await requirePermission(ROLE_DEFS[role].module, action);
  for (const m of extra) await requirePermission(m, action);
  return s;
}
const exists = async (role: UserRole, id: number) => Boolean(await one(`SELECT id FROM ${ROLE_DEFS[role].table} WHERE id = ?`, [id]));
const reasonOf = (fd: FormData, min = 4) => {
  const r = field(fd, "reason").trim().slice(0, 300);
  return r.length >= min ? r : null;
};

/* ── Notes & tags ───────────────────────────────────────────────────────────────────────────── */
export async function addNoteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t) return fail("Unknown account.");
  const s = await guard(t.role, "edit");
  const kind = field(fd, "kind") === "tag" ? "tag" : "note";
  const body = field(fd, "body").trim().slice(0, kind === "tag" ? 40 : 2000);
  if (body.length < (kind === "tag" ? 2 : 3)) return fail(kind === "tag" ? "Write a short tag." : "Write the note first.");
  if (!(await exists(t.role, t.id))) return fail("Account not found.");
  await exec("INSERT INTO sky_user_notes (user_role, user_id, kind, body, pinned, staff_id, staff_name) VALUES (?, ?, ?, ?, ?, ?, ?)", [t.role, t.id, kind, body, field(fd, "pinned") === "1" ? 1 : 0, s.uid, (s.name || "Staff").slice(0, 120)]);
  await csAudit({ action: "note", role: t.role, id: t.id, field: kind, detail: { length: body.length } });
  return ok(kind === "tag" ? "Tag added." : "Note saved. Only staff can see it.", t.role, t.id);
}

export async function removeNoteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t) return fail("Unknown account.");
  await guard(t.role, "edit");
  const nid = Number.parseInt(field(fd, "note_id"), 10);
  const r = await exec("DELETE FROM sky_user_notes WHERE id = ? AND user_role = ? AND user_id = ?", [nid, t.role, t.id]);
  if (!r.affectedRows) return fail("That note is already gone.");
  await csAudit({ action: "note", role: t.role, id: t.id, field: "removed", detail: { noteId: nid } });
  return ok("Removed.", t.role, t.id);
}

/* ── Plan & trial (entrepreneurs) ───────────────────────────────────────────────────────────── */
export async function changePlanAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t || t.role !== "entrepreneur") return fail("Plans belong to entrepreneur accounts.");
  const s = await guard(t.role, "edit", "plans");
  const plan = field(fd, "plan");
  const end = field(fd, "end_date");
  const reason = reasonOf(fd);
  if (!(PLANS as readonly string[]).includes(plan)) return fail("Choose a plan.");
  if (!reason) return fail("Say why the plan is changing — it goes in the trail.");
  if (end && !/^\d{4}-\d{2}-\d{2}$/.test(end)) return fail("Use a valid end date.");
  const before = await one<{ sky_plan: string | null; subscription_plan: string; subscription_end_date: string | null }>("SELECT sky_plan, subscription_plan, subscription_end_date FROM eb_vendor_list WHERE id = ?", [t.id]);
  if (!before) return fail("Account not found.");
  await transaction(async (conn) => {
    await exec(
      `UPDATE eb_vendor_list SET subscription_plan = ?, sky_plan = ?, subscription_id = ?, subscription_start_date = COALESCE(subscription_start_date, CURDATE()),
         subscription_end_date = COALESCE(?, subscription_end_date) WHERE id = ?`,
      [legacyPlanEnum(plan), plan, `ADMIN-EBUS${t.id}`, end || null, t.id], conn);
    await exec("INSERT INTO sky_plan_subscriptions (entrepreneur_id, plan_id, kind, starts_on, ends_on) VALUES (?, ?, 'admin', CURDATE(), ?)", [t.id, plan, end || before.subscription_end_date], conn);
  });
  await csAudit({ action: "plan", role: t.role, id: t.id, reason, detail: { from: before.sky_plan ?? before.subscription_plan, to: plan, end: end || null } });
  await notify({ to: { role: "entrepreneur", id: t.id }, topic: "account", title: `Your plan is now ${plan[0]!.toUpperCase()}${plan.slice(1)}`, body: end ? `It runs until ${end}.` : undefined, link: "/engine/billing" });
  await emitEvent("plan.changed", { entrepreneurId: t.id, plan, by: "staff" }, { role: "admin", id: s.uid });
  return ok(`Plan changed to ${plan}.`, t.role, t.id);
}

export async function extendTrialAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t || t.role !== "entrepreneur") return fail("Trials belong to entrepreneur accounts.");
  const s = await guard(t.role, "edit", "plans");
  const days = Number.parseInt(field(fd, "days"), 10);
  const reason = reasonOf(fd);
  if (!Number.isFinite(days) || days < 1 || days > 365) return fail("Extend by 1 to 365 days.");
  if (!reason) return fail("Say why — it goes in the trail.");
  const r = await exec("UPDATE eb_vendor_list SET subscription_end_date = GREATEST(COALESCE(subscription_end_date, CURDATE()), CURDATE()) + INTERVAL ? DAY WHERE id = ?", [days, t.id]);
  if (!r.affectedRows) return fail("Account not found.");
  const e = await one<{ d: string }>("SELECT subscription_end_date AS d FROM eb_vendor_list WHERE id = ?", [t.id]);
  await csAudit({ action: "trial", role: t.role, id: t.id, reason, detail: { days, newEnd: e?.d } });
  await notify({ to: { role: "entrepreneur", id: t.id }, topic: "account", title: "Your plan has been extended", body: `Good news — it now runs until ${e?.d}.`, link: "/engine/billing" });
  await emitEvent("plan.extended", { entrepreneurId: t.id, days }, { role: "admin", id: s.uid });
  return ok(`Extended by ${days} days — now ends ${e?.d}.`, t.role, t.id);
}

/* ── Suspend / reactivate / force sign-out / password reset ─────────────────────────────────── */
async function revokeSessions(role: UserRole, id: number, reason: string, staffId: number) {
  await exec(
    `INSERT INTO sky_session_revocations (user_role, user_id, revoked_before, reason, staff_id) VALUES (?, ?, NOW(), ?, ?)
     ON DUPLICATE KEY UPDATE revoked_before = NOW(), reason = VALUES(reason), staff_id = VALUES(staff_id), created_at = NOW()`,
    [role, id, reason.slice(0, 300), staffId]);
  if (role === "network") await exec("INSERT INTO mlm_member_profiles (member_id, sessions_valid_after) VALUES (?, NOW()) ON DUPLICATE KEY UPDATE sessions_valid_after = NOW()", [id]).catch(() => undefined);
  forgetRevocation(role, id);
}

export async function suspendAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t) return fail("Unknown account.");
  const d = ROLE_DEFS[t.role];
  if (!d.suspend) return fail("Staff accounts are suspended from Admin → Staff.");
  const s = await guard(t.role, "edit");
  const reason = reasonOf(fd);
  if (!reason) return fail("Say why — the reason is kept in the trail.");
  if (t.role === "admin") return fail("Not allowed.");
  const sql = t.role === "network" ? `${d.suspend}, block_reason = ?` : d.suspend;
  const r = await exec(`UPDATE ${d.table} SET ${sql} WHERE id = ?`, t.role === "network" ? [reason, t.id] : [t.id]);
  if (!r.affectedRows) return fail("Account not found (or already suspended).");
  await exec(
    "INSERT INTO sky_user_state (user_role, user_id, suspended_at, suspended_by, suspend_reason) VALUES (?, ?, NOW(), ?, ?) ON DUPLICATE KEY UPDATE suspended_at = NOW(), suspended_by = VALUES(suspended_by), suspend_reason = VALUES(suspend_reason)",
    [t.role, t.id, s.uid, reason]);
  await revokeSessions(t.role, t.id, `Suspended: ${reason}`, s.uid);
  await csAudit({ action: "suspend", role: t.role, id: t.id, reason });
  return ok("Account suspended and signed out everywhere.", t.role, t.id);
}

export async function reactivateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t) return fail("Unknown account.");
  const d = ROLE_DEFS[t.role];
  if (!d.reactivate) return fail("Staff accounts are managed from Admin → Staff.");
  await guard(t.role, "edit");
  const reason = reasonOf(fd, 3);
  if (!reason) return fail("Add a short reason.");
  const st = await one<{ anonymised_at: string | null }>("SELECT anonymised_at FROM sky_user_state WHERE user_role = ? AND user_id = ?", [t.role, t.id]);
  if (st?.anonymised_at) return fail("This account was anonymised and cannot be reactivated.");
  const r = await exec(`UPDATE ${d.table} SET ${d.reactivate} WHERE id = ?`, [t.id]);
  if (!r.affectedRows) return fail("Account not found.");
  await exec("UPDATE sky_user_state SET suspended_at = NULL, suspended_by = NULL, suspend_reason = NULL WHERE user_role = ? AND user_id = ?", [t.role, t.id]);
  await csAudit({ action: "reactivate", role: t.role, id: t.id, reason });
  return ok("Account reactivated.", t.role, t.id);
}

export async function forceLogoutAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t) return fail("Unknown account.");
  const s = await guard(t.role, "edit");
  const reason = reasonOf(fd, 3) ?? "Signed out by staff";
  if (!(await exists(t.role, t.id))) return fail("Account not found.");
  await revokeSessions(t.role, t.id, reason, s.uid);
  await csAudit({ action: "logout", role: t.role, id: t.id, reason });
  return ok("Signed out on every device. They can sign in again with their password.", t.role, t.id);
}

export async function passwordResetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t || t.role === "admin") return fail("Staff passwords are reset from Admin → Staff.");
  await guard(t.role, "edit");
  const row = await one<{ email: string | null; name: string | null }>(`SELECT ${ROLE_DEFS[t.role].email} AS email, ${ROLE_DEFS[t.role].name} AS name FROM ${ROLE_DEFS[t.role].table} WHERE id = ?`, [t.id]);
  if (!row?.email || !row.email.includes("@")) return fail("This account has no e-mail on file to send a reset link to.");
  if (!await allowShared(`cs-reset:${t.role}:${t.id}`, 3, 60 * 60_000)) return fail("A reset link was already sent a few times this hour.");
  const token = randomBytes(32).toString("base64url");
  await exec("INSERT INTO sky_password_resets (role, user_id, token_hash, expires_at, request_ip) VALUES (?, ?, ?, NOW() + INTERVAL 1 HOUR, ?)", [t.role, t.id, sha256(token), (await clientIp()).slice(0, 45)]);
  const sent = await sendMail({
    to: row.email, subject: "Reset your Sky Brand password",
    text: `Hi ${row.name || "there"},\n\nOur team started a password reset for your Sky Brand account. Choose a new password here — the link works for one hour:\n\n${env.appUrl}/reset?token=${token}\n\nIf you did not expect this, you can ignore the e-mail.\n\n— Sky Brand`,
  });
  await csAudit({ action: "reset", role: t.role, id: t.id, detail: { emailed: sent } });
  return ok(sent ? "Reset link e-mailed (valid for 1 hour)." : "Reset link created, but e-mail is not configured so nothing was sent.", t.role, t.id);
}

/* ── Send a notification ────────────────────────────────────────────────────────────────────── */
export async function sendNotificationAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t) return fail("Unknown account.");
  const s = await guard(t.role, "edit", "messages");
  const title = field(fd, "title").trim().slice(0, 150);
  const body = field(fd, "body").trim().slice(0, 450);
  const link = field(fd, "link").trim().slice(0, 280);
  if (title.length < 3) return fail("Give the message a title.");
  if (link && !link.startsWith("/")) return fail("Links stay on Sky Brand — start with /.");
  if (!(await exists(t.role, t.id))) return fail("Account not found.");
  await notify({ to: { role: t.role, id: t.id }, topic: "general", title, body: body || undefined, link: link || undefined });
  await csAudit({ action: "notify", role: t.role, id: t.id, detail: { title } });
  await emitEvent("notification.staff_sent", { role: t.role, id: t.id }, { role: "admin", id: s.uid });
  return ok("Sent to their inbox (and phone, if they use the app).", t.role, t.id);
}

/* ── Wallet adjustment (network members) ────────────────────────────────────────────────────── */
export async function adjustWalletAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t || t.role !== "network") return fail("Only network members have a Sky wallet.");
  const s = await guard(t.role, "edit", "finance");
  const amount = Math.round(Number(field(fd, "amount")) * 100) / 100;
  const reason = reasonOf(fd, 8);
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100000) return fail("Enter an amount between ₹1 and ₹1,00,000 (use − to deduct).");
  if (!reason) return fail("Explain the adjustment (at least 8 characters) — the member can see it on their ledger.");
  if (!await allowShared(`cs-wallet:${s.uid}`, 20, 60 * 60_000)) return fail("Too many adjustments this hour.");
  const w = await one<{ balance: number }>("SELECT balance FROM mlm_wallets WHERE member_id = ?", [t.id]);
  if (amount < 0 && (w?.balance ?? 0) + amount < 0) return fail("That would take the wallet below zero.");
  await adjustWallet(t.id, amount, reason, s.uid);
  await exec("INSERT INTO sky_wallet_adjustments (user_role, user_id, wallet, amount, reason, staff_id) VALUES (?, ?, 'mlm', ?, ?, ?)", [t.role, t.id, amount, reason, s.uid]);
  await csAudit({ action: "wallet", role: t.role, id: t.id, reason, detail: { amount } });
  await notify({ to: { role: "network", id: t.id }, topic: "account", title: `Wallet ${amount > 0 ? "credited" : "debited"} ₹${Math.abs(amount).toLocaleString("en-IN")}`, body: reason, link: "/network/wallet" });
  return ok(`Wallet ${amount > 0 ? "credited" : "debited"} ₹${Math.abs(amount)}.`, t.role, t.id);
}

/* ── Duplicates: record only ────────────────────────────────────────────────────────────────── */
export async function recordDuplicateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  const dupRole = parseRole(field(fd, "dup_role"));
  const dupId = Number.parseInt(field(fd, "dup_id"), 10);
  if (!t || !dupRole || !Number.isFinite(dupId)) return fail("Unknown account.");
  const s = await guard(t.role, "edit");
  const reason = reasonOf(fd, 3) ?? "Same person";
  if (dupRole === t.role && dupId === t.id) return fail("That is the same account.");
  if (!(await exists(dupRole, dupId))) return fail("Duplicate account not found.");
  await exec("INSERT INTO sky_user_merges (primary_role, primary_id, duplicate_role, duplicate_id, reason, staff_id) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE primary_role = VALUES(primary_role), primary_id = VALUES(primary_id), reason = VALUES(reason), staff_id = VALUES(staff_id)", [t.role, t.id, dupRole, dupId, reason, s.uid]);
  await exec("INSERT INTO sky_user_state (user_role, user_id, merged_into_role, merged_into_id) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE merged_into_role = VALUES(merged_into_role), merged_into_id = VALUES(merged_into_id)", [dupRole, dupId, t.role, t.id]);
  await csAudit({ action: "merge", role: t.role, id: t.id, reason, detail: { duplicate: `${dupRole}:${dupId}`, recordOnly: true } });
  return ok("Recorded as a duplicate. Nothing was moved or deleted.", t.role, t.id);
}

/* ── Stock correction ───────────────────────────────────────────────────────────────────────── */
export async function adjustStockAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  const oc = t ? OWNER_COLUMN[t.role] : null;
  if (!t || !oc) return fail("Only sellers and entrepreneurs hold stock.");
  const s = await guard(t.role, "edit", "products");
  const pid = Number.parseInt(field(fd, "product_id"), 10);
  const delta = Number.parseInt(field(fd, "delta"), 10);
  const reason = reasonOf(fd);
  const kind = ["restock", "damage", "correction"].includes(field(fd, "kind")) ? field(fd, "kind") : "adjust";
  if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 100000) return fail("Enter how many units to add (or − to remove).");
  if (!reason) return fail("Say why the stock changed.");
  const res = await transaction(async (conn) => {
    const p = await one<{ stock: string | null }>(`SELECT stock FROM product_list WHERE id = ? AND ${oc} = ? FOR UPDATE`, [pid, t.id], conn);
    if (!p) return { error: "That product does not belong to this account." };
    const cur = Number(p.stock);
    if (p.stock === null || p.stock === "" || !Number.isFinite(cur)) return { error: "This product does not track stock as a number." };
    const next = cur + delta;
    if (next < 0) return { error: `Only ${cur} in stock — cannot remove ${-delta}.` };
    await exec("UPDATE product_list SET stock = ? WHERE id = ?", [String(next), pid], conn);
    await exec("INSERT INTO sky_stock_movements (product_id, owner_role, owner_id, kind, qty_delta, stock_after, reason, staff_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [pid, t.role, t.id, kind, delta, next, reason, s.uid], conn);
    return { next };
  });
  if ("error" in res) return fail(res.error!);
  await csAudit({ action: "stock", role: t.role, id: t.id, reason, detail: { productId: pid, delta, after: res.next } });
  return ok(`Stock is now ${res.next}.`, t.role, t.id);
}

/* ── Reveal (audited) ───────────────────────────────────────────────────────────────────────── */
export type RevealResult = { ok: boolean; value?: string; kind?: "text" | "file"; message?: string };
const DOC_TABLES: Record<string, { sql: string; owner: (role: UserRole) => string | null }> = {
  user_registrations: { sql: "SELECT document_path AS v FROM user_registrations WHERE id = ? AND user_id = ?", owner: (r) => (r === "entrepreneur" ? "ok" : null) },
  seller_documents: { sql: "SELECT file_path AS v FROM seller_documents WHERE id = ? AND seller_id = ? AND seller_role = ?", owner: (r) => (r === "vendor" || r === "retailer" ? "ok" : null) },
};

/** One sensitive value, only after a reason is given and the audit line is written. Never returns a column the page did not list. */
export async function revealAction(roleRaw: string, id: number, key: string, reasonRaw: string, extra?: number): Promise<RevealResult> {
  const role = parseRole(roleRaw);
  if (!role || !Number.isInteger(id) || id < 1) return { ok: false, message: "Unknown account." };
  const s = await requirePermission("users360", "view");
  await requirePermission(ROLE_DEFS[role].module, "view");
  const reason = reasonRaw.trim().slice(0, 300);
  if (reason.length < 3) return { ok: false, message: "Pick or type a reason first." };
  if (!await allowShared(`cs-reveal:${s.uid}`, 40, 60_000)) return { ok: false, message: "Slow down — too many reveals in a minute." };

  let value: string | null = null;
  let kind: "text" | "file" = "text";
  if (key.startsWith("doc:")) {
    const [, table, rawId] = key.split(":");
    const def = DOC_TABLES[table ?? ""];
    const docId = Number.parseInt(rawId ?? "", 10);
    if (!def || !def.owner(role) || !Number.isFinite(docId)) return { ok: false, message: "Unknown document." };
    const params = table === "seller_documents" ? [docId, id, role] : [docId, id];
    const r = await one<{ v: string | null }>(def.sql, params);
    value = r?.v ?? null;
    kind = "file";
  } else if (key === "chat_original") {
    const mid = Number(extra);
    const m = await one<{ original_enc: string | null }>(
      `SELECT m.original_enc FROM biz_messages m JOIN biz_threads t ON t.id = m.thread_id WHERE m.id = ? AND ((t.a_role = ? AND t.a_id = ?) OR (t.b_role = ? AND t.b_id = ?))`, [mid, role, id, role, id]);
    value = m?.original_enc ? decryptSecret(m.original_enc) : null;
  } else {
    const spec = REVEAL_COLUMNS(role)[key];
    if (!spec) return { ok: false, message: "That field cannot be revealed." };
    const row = await one<Record<string, unknown>>(`SELECT ${spec.col} AS v FROM ${ROLE_DEFS[role].table} WHERE id = ?`, [id]);
    value = row?.v === null || row?.v === undefined ? null : String(row.v);
    kind = spec.kind;
  }
  if (!value) return { ok: false, message: "Nothing on file." };
  try {
    await csAudit({ action: "reveal", role, id, field: key === "chat_original" ? `chat_original:${extra}` : key, reason });
  } catch {
    return { ok: false, message: "Could not write the audit line, so nothing was revealed." };
  }
  return { ok: true, value, kind };
}

/* ── Anonymise (guarded erase) ──────────────────────────────────────────────────────────────── */
const ANON: Partial<Record<UserRole, string[]>> = {
  customer: ["middlename", "contact", "address", "avatar", "google_id"],
  entrepreneur: ["mobile", "profile_image", "banner_image", "gstin", "gst_certificate_image", "pan_number", "pan_image", "aadhaar_number", "aadhaar_image", "business_address", "business_description", "bank_account_holder_name", "bank_name", "bank_account_number", "bank_ifsc_code", "bank_branch", "upi_id", "website_url", "linkedin_url", "facebook_url", "instagram_url", "twitter_url", "youtube_url", "personal_message", "google_id"],
  vendor: ["contact", "adhaar", "pan", "avatar", "google_id", "signature_path"],
  retailer: ["mobile", "profile_image", "banner_image", "aadhaar_number", "aadhaar_image", "pan_number", "pan_image", "gst_number", "gst_certificate_image", "company_address", "bank_account_holder_name", "bank_name", "bank_account_number", "bank_ifsc_code", "bank_branch", "upi_id", "personal_message", "website_url", "google_id"],
  network: ["mobile", "profile_image", "banner_image", "pan_number", "pan_image", "aadhaar_number", "aadhaar_image", "bank_account_holder_name", "bank_name", "bank_account_number", "bank_ifsc_code", "bank_branch", "upi_id", "nominee_name", "nominee_relation", "address_line1", "address_line2", "google_id"],
  franchise: ["mobile", "alternate_mobile", "profile_image", "banner_image", "gst_number", "pan_number", "pan_image", "aadhaar_number", "aadhaar_image", "bank_account_holder_name", "bank_name", "bank_account_number", "bank_ifsc_code", "bank_branch", "upi_id", "outlet_address", "outlet_contact_number", "outlet_email", "manager_name", "manager_contact", "google_id"],
};
const NAME_COLS: Partial<Record<UserRole, string>> = { customer: "firstname", entrepreneur: "name", vendor: "shop_owner", retailer: "name", network: "name", franchise: "name" };
const OFF_SQL: Partial<Record<UserRole, string>> = { customer: "status = 0, delete_flag = 1", entrepreneur: "is_active = 0", vendor: "status = 0, delete_flag = 1", retailer: "is_active = 0", network: "is_active = 0, is_blocked = 1", franchise: "is_active = 0" };

export async function anonymiseAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const t = target(fd);
  if (!t || t.role === "admin") return fail("Staff accounts cannot be anonymised here.");
  const s = await guard(t.role, "delete");
  const reason = reasonOf(fd, 8);
  if (!reason) return fail("Write the reason (for example the request reference) — at least 8 characters.");
  if (field(fd, "confirm").trim() !== `ANONYMISE ${t.id}`) return fail(`Type ANONYMISE ${t.id} exactly to confirm.`);
  if (!(await exists(t.role, t.id))) return fail("Account not found.");
  const state = await one<{ anonymised_at: string | null }>("SELECT anonymised_at FROM sky_user_state WHERE user_role = ? AND user_id = ?", [t.role, t.id]);
  if (state?.anonymised_at) return fail("Already anonymised.");

  // Guards: nothing in flight, no money owed.
  if (t.role === "customer") {
    const open = await one<{ n: number }>("SELECT COUNT(*) AS n FROM order_list WHERE client_id = ? AND user_type = 'customer' AND status IN (0,1,2,3)", [t.id]);
    if (Number(open?.n) > 0) return fail(`${open!.n} order(s) are still in progress. Finish or cancel them first.`);
  }
  if (OWNER_COLUMN[t.role]) {
    const open = await one<{ n: number }>(`SELECT COUNT(DISTINCT o.id) AS n FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id WHERE p.${OWNER_COLUMN[t.role]} = ? AND o.status IN (0,1,2,3)`, [t.id]);
    if (Number(open?.n) > 0) return fail(`${open!.n} order(s) containing their products are still in progress.`);
  }
  if (t.role === "network") {
    const w = await one<{ balance: number }>("SELECT balance FROM mlm_wallets WHERE member_id = ?", [t.id]);
    if (Number(w?.balance) > 0) return fail("The wallet still holds money. Settle the withdrawal first.");
  }
  const d = ROLE_DEFS[t.role];
  const cols = ANON[t.role] ?? [];
  const nullable = await query<{ c: string; n: string; t: string }>(
    "SELECT column_name AS c, is_nullable AS n, data_type AS t FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name IN (?)", [d.table, cols]);
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const c of nullable) {
    if (c.n === "YES") sets.push(`\`${c.c}\` = NULL`);
    else if (/int|decimal|float|double/.test(c.t)) sets.push(`\`${c.c}\` = 0`);
    else if (c.t === "enum") continue;
    else sets.push(`\`${c.c}\` = ''`);
  }
  const anonEmail = `anonymised-${t.role}-${t.id}@deleted.invalid`;
  const nameCol = NAME_COLS[t.role]!;
  await transaction(async (conn) => {
    await exec(`UPDATE ${d.table} SET ${[...sets, `\`${nameCol}\` = ?`, "password = ?", `${t.role === "vendor" ? "email" : "email"} = ?`, OFF_SQL[t.role]!].join(", ")} WHERE id = ?`, [...params, "Deleted user", `!anonymised:${randomBytes(8).toString("hex")}`, anonEmail, t.id], conn);
    if (t.role === "customer") {
      await exec("UPDATE client_list SET lastname = '' WHERE id = ?", [t.id], conn);
      await exec("UPDATE order_list SET customer_name = 'Deleted user', customer_email = NULL, customer_mobile = NULL, recipient_name = 'Deleted user', recipient_email = NULL, recipient_phone = NULL, delivery_address = 'Removed on request' WHERE client_id = ? AND user_type = 'customer'", [t.id], conn);
    }
    await exec("DELETE FROM sky_notifications WHERE user_role = ? AND user_id = ?", [t.role, t.id], conn);
    await exec("DELETE FROM app_devices WHERE user_role = ? AND user_id = ?", [t.role, t.id], conn).catch(() => undefined);
    await exec("UPDATE sky_sessions SET user_role = NULL, user_id = NULL WHERE user_role = ? AND user_id = ?", [t.role, t.id], conn);
    await exec("UPDATE sky_page_views SET user_role = NULL, user_id = NULL WHERE user_role = ? AND user_id = ?", [t.role, t.id], conn);
    await exec("INSERT INTO sky_user_state (user_role, user_id, anonymised_at, anonymised_by, suspended_at, suspend_reason) VALUES (?, ?, NOW(), ?, NOW(), ?) ON DUPLICATE KEY UPDATE anonymised_at = NOW(), anonymised_by = VALUES(anonymised_by), suspended_at = NOW(), suspend_reason = VALUES(suspend_reason)", [t.role, t.id, s.uid, "Anonymised"], conn);
  });
  await revokeSessions(t.role, t.id, "Anonymised", s.uid);
  await csAudit({ action: "anonymise", role: t.role, id: t.id, reason, detail: { columns: nullable.length } });
  return ok("Personal data removed. Orders and payments stay for accounting, without names or contact details.", t.role, t.id);
}

"use server";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exec, one, query } from "@/lib/db";
import { field } from "@/lib/utils";
import { privateRoot } from "@/lib/storage";
import { requireRole } from "@/lib/session";
import { audit } from "@/features/admin/audit";
import { notify } from "@/features/notifications/notify";
import type { ActionResult } from "@/features/admin/types";
import { actor, fail, int, mayManage, ok, revokeStaffSessions, staffName } from "./common";
import { settingNum } from "./settings";
import { beginTotp, confirmTotp, disableTotp, totpEnabled, verifyTotp } from "./totp";
import { sealAudit } from "./seal";
import { forgetGate, requestMeta } from "./gate";
import { requirePermission } from "@/features/admin/access";

/* ── two-step sign-in (own account) — called from a client component, so these return plain objects ─────────────────────────── */
export async function beginTotpAction(): Promise<{ ok: true; secret: string; uri: string } | { ok: false; error: string }> {
  const s = await requireRole("admin", "/admin/account");
  if (await totpEnabled(s.uid)) return { ok: false, error: "Two-step sign-in is already on. Turn it off first to set it up again." };
  const r = await beginTotp(s.uid, s.email);
  return { ok: true, ...r };
}
export async function confirmTotpAction(code: string): Promise<{ ok: true; recovery: string[] } | { ok: false; error: string }> {
  const s = await requireRole("admin", "/admin/account");
  const r = await confirmTotp(s.uid, String(code ?? ""));
  if (!r.ok) return { ok: false, error: "That code didn't match. Check the time on your phone and try the newest code." };
  await audit({ action: "staff.2fa_on", module: "staff", targetType: "staff", targetId: s.uid, detail: "Two-step sign-in turned on" });
  forgetGate(); // the "2-step is required" state must not linger for the next few seconds
  revalidatePath("/admin", "layout");
  return { ok: true, recovery: r.recovery };
}
export async function disableTotpAction(code: string): Promise<{ ok: boolean; error?: string }> {
  const s = await requireRole("admin", "/admin/account");
  if (!(await verifyTotp(s.uid, String(code ?? "")))) return { ok: false, error: "Enter a current code (or a recovery code) to turn it off." };
  await disableTotp(s.uid);
  await audit({ action: "staff.2fa_off", module: "staff", targetType: "staff", targetId: s.uid, detail: "Turned off by the person" });
  forgetGate();
  revalidatePath("/admin", "layout");
  return { ok: true };
}
/** A lost phone: someone above resets it; the person sets it up again at next sign-in. */
export async function resetTotpFor(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  const t = int(fd, "user_id");
  const why = mayManage(g, t);
  if (why) return fail(why);
  await disableTotp(t);
  await revokeStaffSessions(t, g.uid, "Two-step reset");
  await audit({ action: "staff.2fa_reset", module: "staff", targetType: "staff", targetId: t, detail: `Reset by ${g.name}` });
  return ok("Two-step sign-in was reset. They will set it up again at next sign-in.", "/admin/staff-hr");
}

/* ── break-glass: a short emergency elevation with a mandatory reason ─────────────────────────────────────────────────────────── */
export async function startBreakGlass(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "view");
  if (!g.isOwner && !g.me) return fail("No position is set for you yet.");
  const pos = g.me?.positionId ? await one<{ can_break_glass: number }>("SELECT can_break_glass FROM sky_positions WHERE id = ?", [g.me.positionId]) : null;
  if (!g.isOwner && pos?.can_break_glass !== 1) return fail("Your position can't use emergency access.");
  const reason = field(fd, "reason").slice(0, 400);
  if (reason.length < 15) return fail("Say what is on fire — at least a sentence. It is read by the Owners.");
  if (await one("SELECT id FROM sky_break_glass WHERE user_id = ? AND ended_at IS NULL AND expires_at > NOW()", [g.uid])) return fail("You already have emergency access running.");
  const mins = Math.max(10, Math.min(240, await settingNum("break_glass_minutes")));
  const meta = await requestMeta();
  const r = await exec("INSERT INTO sky_break_glass (user_id, reason, expires_at, ip) VALUES (?,?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?)", [g.uid, reason, mins, meta.ip]);
  await audit({ action: "security.break_glass", module: "staff", targetType: "staff", targetId: g.uid, detail: `${mins} min — ${reason.slice(0, 200)}` });
  const owners = await query<{ user_id: number }>("SELECT user_id FROM sky_staff_profiles WHERE is_owner = 1 AND status = 'active'").catch(() => []);
  for (const o of owners) if (o.user_id !== g.uid) await notify({ to: { role: "admin", id: o.user_id }, topic: "account", title: "Emergency access was used", body: `${g.name}: ${reason.slice(0, 160)}`, link: "/admin/staff-hr?tab=security" }).catch(() => undefined);
  void r;
  return ok(`Emergency access is on for ${mins} minutes. Everything you do is marked in the audit log.`, "/admin/desk");
}
export async function endBreakGlass(_p: ActionResult, _fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "view");
  await exec("UPDATE sky_break_glass SET ended_at = NOW() WHERE user_id = ? AND ended_at IS NULL", [g.uid]);
  await audit({ action: "security.break_glass_end", module: "staff", targetType: "staff", targetId: g.uid, detail: "Ended early" });
  return ok("Emergency access ended.", "/admin/desk");
}

/* ── dual-control export approval ─────────────────────────────────────────────────────────────────────────────────────────────── */
export async function requestExport(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("backups", "export");
  const kind = field(fd, "kind") === "staff_export" ? "staff_export" : "backup_download";
  const ref = field(fd, "ref").slice(0, 60) || null;
  const reason = field(fd, "reason").slice(0, 400);
  if (reason.length < 10) return fail("Say why you need it.");
  await exec("INSERT INTO sky_export_requests (kind, ref, reason, requested_by) VALUES (?,?,?,?)", [kind, ref, reason, g.uid]);
  await audit({ action: "export.requested", module: "backups", targetType: kind, targetId: ref, detail: reason.slice(0, 200) });
  const owners = await query<{ user_id: number }>("SELECT user_id FROM sky_staff_profiles WHERE is_owner = 1 AND status = 'active'").catch(() => []);
  for (const o of owners) if (o.user_id !== g.uid) await notify({ to: { role: "admin", id: o.user_id }, topic: "account", title: "A download needs your approval", body: `${g.name}: ${reason.slice(0, 140)}`, link: "/admin/staff-hr?tab=security" }).catch(() => undefined);
  return ok("Sent for approval. A second person has to say yes before the download opens.", "/admin/backups");
}
export async function decideExport(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("backups", "export");
  const id = int(fd, "id");
  const approve = field(fd, "decision") === "approve";
  const r = await one<{ requested_by: number; status: string }>("SELECT requested_by, status FROM sky_export_requests WHERE id = ?", [id]);
  if (!r || r.status !== "pending") return fail("That request was already handled.");
  if (r.requested_by === g.uid) return fail("A second person has to decide — not the one who asked.");
  await exec("UPDATE sky_export_requests SET status = ?, decided_by = ?, decided_at = NOW(), expires_at = IF(?, DATE_ADD(NOW(), INTERVAL 60 MINUTE), NULL) WHERE id = ?", [approve ? "approved" : "rejected", g.uid, approve ? 1 : 0, id]);
  await audit({ action: `export.${approve ? "approved" : "rejected"}`, module: "backups", targetType: "export_request", targetId: id, detail: `by ${g.name}` });
  await notify({ to: { role: "admin", id: r.requested_by }, topic: "account", title: `Your download was ${approve ? "approved" : "declined"}`, body: approve ? "It is open for the next hour." : "Ask the approver if you need it.", link: "/admin/backups" }).catch(() => undefined);
  return ok(approve ? "Approved for one hour." : "Declined.", "/admin/staff-hr");
}

/* ── notices ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function postNotice(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("positions", "edit");
  const title = field(fd, "title").slice(0, 160);
  const body = field(fd, "body").slice(0, 4000);
  if (title.length < 3 || body.length < 3) return fail("A notice needs a title and a message.");
  const positions = fd.getAll("position_ids").map(String).filter((x) => /^\d+$/.test(x)).join(",");
  const r = await exec("INSERT INTO sky_staff_notices (title, body, position_ids, pinned, expires_at, created_by) VALUES (?,?,?,?,?,?)", [title, body, positions || null, field(fd, "pinned") ? 1 : 0, /^\d{4}-\d{2}-\d{2}/.test(field(fd, "expires")) ? `${field(fd, "expires").slice(0, 10)} 23:59:59` : null, g.uid]);
  await audit({ action: "staff.notice", module: "positions", targetType: "notice", targetId: r.insertId, detail: title });
  return ok("Notice posted. It shows on every desk it is for.", "/admin/staff-hr");
}
export async function deleteNotice(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("positions", "delete");
  const id = int(fd, "id");
  await exec("DELETE FROM sky_staff_notices WHERE id = ?", [id]);
  await audit({ action: "staff.notice_delete", module: "positions", targetType: "notice", targetId: id });
  return ok("Notice removed.", "/admin/staff-hr");
}
export async function readNotice(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "view");
  await exec("INSERT IGNORE INTO sky_staff_notice_reads (notice_id, user_id) VALUES (?,?)", [int(fd, "id"), g.uid]);
  return ok("Marked as read.", "/admin/desk");
}

/* ── onboarding / KYC ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const KYC_DIR = privateRoot("staff-kyc");
const KYC_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
export async function saveOnboarding(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  const uid = int(fd, "user_id");
  const key = field(fd, "item_key").slice(0, 30);
  const item = await one<{ needs_doc: number; label: string }>("SELECT needs_doc, label FROM sky_onboarding_items WHERE item_key = ? AND is_active = 1", [key]);
  if (!item) return fail("Unknown checklist item.");
  if (uid !== g.uid) { const why = mayManage(g, uid); if (why) return fail(why); }
  let docFile: string | null = null;
  let docName: string | null = null;
  const f = fd.get("doc");
  if (f instanceof File && f.size > 0) {
    const ext = KYC_TYPES[f.type];
    if (!ext) return fail("Upload a PDF, JPG or PNG.");
    if (f.size > 5 * 1024 * 1024) return fail("That file is over 5 MB.");
    await mkdir(KYC_DIR, { recursive: true });
    docFile = `${uid}-${key}-${randomBytes(6).toString("hex")}.${ext}`;
    await writeFile(path.join(KYC_DIR, docFile), Buffer.from(await f.arrayBuffer()));
    docName = f.name.slice(0, 120);
  }
  const done = field(fd, "done") === "0" ? 0 : 1;
  if (done && item.needs_doc && !docFile && !(await one("SELECT id FROM sky_staff_onboarding WHERE user_id = ? AND item_key = ? AND doc_file IS NOT NULL", [uid, key]))) return fail(`${item.label} needs a document attached.`);
  await exec(
    `INSERT INTO sky_staff_onboarding (user_id, item_key, done, done_at, done_by, note, doc_file, doc_name) VALUES (?,?,?, IF(?, NOW(), NULL), ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE done = VALUES(done), done_at = VALUES(done_at), done_by = VALUES(done_by), note = VALUES(note), doc_file = COALESCE(VALUES(doc_file), doc_file), doc_name = COALESCE(VALUES(doc_name), doc_name)`,
    [uid, key, done, done, g.uid, field(fd, "note").slice(0, 300) || null, docFile, docName],
  );
  await audit({ action: "staff.onboarding", module: "staff", targetType: "staff", targetId: uid, detail: `${item.label}: ${done ? "done" : "reopened"}${docFile ? " (document attached)" : ""}` });
  return ok("Saved.", "/admin/staff-hr");
}

/* ── training quiz ────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function takeTraining(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "view");
  const m = await one<{ id: number; title: string; quiz_json: string | null; pass_mark: number }>("SELECT id, title, quiz_json, pass_mark FROM sky_training_modules WHERE id = ? AND is_active = 1", [int(fd, "module_id")]);
  if (!m) return fail("That module isn't available.");
  let quiz: { q: string; options: string[]; answer: number }[] = [];
  try { quiz = JSON.parse(m.quiz_json ?? "[]"); } catch { /* none */ }
  const right = quiz.filter((q, i) => Number(field(fd, `a${i}`)) === q.answer).length;
  const score = quiz.length ? Math.round((right / quiz.length) * 100) : 100;
  const passed = score >= m.pass_mark ? 1 : 0;
  await exec(
    "INSERT INTO sky_training_records (user_id, module_id, score, passed) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE score = VALUES(score), passed = GREATEST(passed, VALUES(passed)), attempts = attempts + 1, taken_at = NOW()",
    [g.uid, m.id, score, passed],
  );
  await audit({ action: "staff.training", module: "desk", targetType: "training", targetId: m.id, detail: `${m.title}: ${score}% ${passed ? "passed" : "not passed"}` });
  return passed ? ok(`Passed with ${score}%. Well done.`, "/admin/desk") : fail(`You scored ${score}% — you need ${m.pass_mark}%. Read the notes again and retry.`);
}
export async function saveTrainingModule(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("staff", "edit");
  const title = field(fd, "title").slice(0, 160);
  if (title.length < 3) return fail("Give the module a title.");
  const id = int(fd, "id");
  const raw = field(fd, "quiz");
  let quiz = "[]";
  if (raw.trim()) {
    // one question per line:  Question? | option A ; option B ; option C | 1   (answer = 1-based number)
    const qs = raw.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const [q, opts, ans] = l.split("|").map((x) => x.trim());
      const options = (opts ?? "").split(";").map((x) => x.trim()).filter(Boolean);
      return { q: q ?? "", options, answer: Math.max(0, Number(ans) - 1) };
    }).filter((x) => x.q && x.options.length >= 2);
    if (!qs.length) return fail("Write quiz lines as:  Question? | option A ; option B | 1");
    quiz = JSON.stringify(qs);
  }
  const pass = Math.max(1, Math.min(100, int(fd, "pass_mark") || 70));
  const reqFor = field(fd, "required_for").slice(0, 160) || null;
  if (id) await exec("UPDATE sky_training_modules SET title = ?, body = ?, quiz_json = ?, pass_mark = ?, required_for = ?, is_active = ? WHERE id = ?", [title, field(fd, "body").slice(0, 8000), quiz, pass, reqFor, field(fd, "inactive") ? 0 : 1, id]);
  else await exec("INSERT INTO sky_training_modules (mod_key, title, body, quiz_json, pass_mark, required_for) VALUES (?,?,?,?,?,?)", [`m${Date.now().toString(36)}`, title, field(fd, "body").slice(0, 8000), quiz, pass, reqFor]);
  await audit({ action: "staff.training_module", module: "staff", targetType: "training", targetId: id || null, detail: title });
  return ok("Training module saved.", "/admin/staff-hr");
}

/* ── access reviews ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function openAccessReview(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  if (!g.isOwner && !g.me?.canApprove) return fail("Only an Owner or a position that can approve may open a review.");
  const title = field(fd, "title").slice(0, 160) || `Access review ${new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" })}`;
  const r = await exec("INSERT INTO sky_access_reviews (title, created_by) VALUES (?,?)", [title, g.uid]);
  await exec(
    `INSERT INTO sky_access_review_items (review_id, user_id, snapshot)
     SELECT ?, p.user_id, CONCAT_WS(' · ', CONCAT('Role: ', COALESCE(r.name,'—')), CONCAT('Position: ', COALESCE(ps.name,'none')), CONCAT('Type: ', COALESCE(st.name,'none')), CONCAT('Status: ', p.status),
            CONCAT('Last sign-in: ', COALESCE((SELECT DATE_FORMAT(MAX(l.created_at),'%d %b %Y') FROM sky_staff_logins l WHERE l.user_id = p.user_id AND l.success = 1),'never')),
            CONCAT('Exceptions: ', (SELECT COUNT(*) FROM sky_staff_overrides ov WHERE ov.user_id = p.user_id)))
     FROM sky_staff_profiles p LEFT JOIN sky_admin_roles r ON r.id = p.role_id LEFT JOIN sky_staff_org o ON o.user_id = p.user_id LEFT JOIN sky_positions ps ON ps.id = o.position_id LEFT JOIN sky_staff_types st ON st.id = o.type_id
     WHERE p.status <> 'removed'`, [r.insertId]);
  await audit({ action: "staff.access_review_open", module: "staff", targetType: "access_review", targetId: r.insertId, detail: title });
  return ok("Review opened with a snapshot of everyone's access today.", "/admin/staff-hr");
}
export async function decideAccessItem(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  const id = int(fd, "id");
  const decision = ["keep", "reduce", "revoke"].includes(field(fd, "decision")) ? field(fd, "decision") : "";
  if (!decision) return fail("Choose keep, reduce or revoke.");
  const it = await one<{ user_id: number; review_id: number }>("SELECT i.user_id, i.review_id FROM sky_access_review_items i JOIN sky_access_reviews r ON r.id = i.review_id WHERE i.id = ? AND r.status = 'open'", [id]);
  if (!it) return fail("That review is closed.");
  if (it.user_id === g.uid) return fail("You can't review your own access.");
  await exec("UPDATE sky_access_review_items SET decision = ?, note = ?, decided_by = ?, decided_at = NOW() WHERE id = ?", [decision, field(fd, "note").slice(0, 300) || null, g.uid, id]);
  await audit({ action: `staff.access_${decision}`, module: "staff", targetType: "staff", targetId: it.user_id, detail: `Access review #${it.review_id}` });
  return ok("Recorded. Reduce or revoke still needs the change on the People tab or Staff page.", "/admin/staff-hr");
}
export async function closeAccessReview(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("staff", "edit");
  const id = int(fd, "id");
  if (await one("SELECT id FROM sky_access_review_items WHERE review_id = ? AND decision = 'pending' LIMIT 1", [id])) return fail("Some people have not been decided yet.");
  await exec("UPDATE sky_access_reviews SET status = 'closed', closed_at = NOW() WHERE id = ?", [id]);
  await audit({ action: "staff.access_review_close", module: "staff", targetType: "access_review", targetId: id });
  return ok("Review closed.", "/admin/staff-hr");
}

/* ── forced sign-out, audit seal ──────────────────────────────────────────────────────────────────────────────────────────────── */
export async function forceSignOut(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  const t = int(fd, "user_id");
  const why = mayManage(g, t);
  if (why) return fail(why);
  await revokeStaffSessions(t, g.uid, "Signed out by a manager");
  await audit({ action: "staff.force_signout", module: "staff", targetType: "staff", targetId: t, detail: `Signed out ${await staffName(t)}` });
  return ok("Signed out everywhere. They sign in again next time.", "/admin/staff-hr");
}
export async function sealAuditNow(): Promise<ActionResult> {
  await requirePermission("staff", "export");
  const n = await sealAudit();
  return ok(n ? `Sealed ${n} audit entries.` : "Nothing new to seal.", "/admin/staff-hr");
}

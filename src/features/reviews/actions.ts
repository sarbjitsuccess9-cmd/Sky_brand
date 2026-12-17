"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { allowShared } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { getRankSettings } from "@/features/visibility/settings";
import { canReview, ownsTarget } from "./eligibility";
import { refreshSummary } from "./summary";
import { REVIEW_TARGETS, type TargetRef } from "./types";
import { notifyReview, notifyReviewReply } from "@/features/notifications/events";
import { requirePermission } from "@/features/admin/access";

export type ReviewResult = { ok?: boolean; error?: string; message?: string; at?: number } | undefined;
const ok = (message: string): ReviewResult => ({ ok: true, message, at: Date.now() });
type AdminResult = { ok: boolean; message: string; ts: number } | undefined;
const adm = (ok: boolean, message: string): AdminResult => ({ ok, message, ts: Date.now() });
const fail = (error: string): ReviewResult => ({ ok: false, error, at: Date.now() });

const Write = z.object({
  type: z.enum(REVIEW_TARGETS as [string, ...string[]]),
  id: z.coerce.number().int().min(0),
  role: z.string().trim().max(20).default(""),
  rating: z.coerce.number().int().min(1, "Pick a star rating.").max(5),
  title: z.string().trim().max(160).default(""),
  body: z.string().trim().min(10, "Tell us a little more (at least 10 characters).").max(2000, "Please keep it under 2,000 characters."),
  path: z.string().trim().max(200).default(""),
});

const refOf = (d: { type: string; id: number; role: string }): TargetRef => ({ type: d.type as TargetRef["type"], id: d.id, role: d.type === "business" ? d.role : undefined });

/** Write a verified review (one per target per reviewer). Waits for moderation when the profanity filter trips. */
export async function submitReviewAction(_p: ReviewResult, fd: FormData): Promise<ReviewResult> {
  const s = await getSession();
  if (!s) return fail("Please sign in to write a review.");
  const v = Write.safeParse(Object.fromEntries(fd));
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Please check your review.");
  const d = v.data;
  const ref = refOf(d);
  const settings = await getRankSettings();
  if (!await allowShared(`rev:${s.role}:${s.uid}`, 20, 60 * 60 * 1000)) return fail("You're going fast — please try again in a little while.");
  const today = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_reviews WHERE reviewer_role = ? AND reviewer_id = ? AND created_at > NOW() - INTERVAL 1 DAY", [s.role, s.uid]);
  if (Number(today?.n ?? 0) >= settings.reviewDailyLimit) return fail(`You can write ${settings.reviewDailyLimit} reviews a day. Come back tomorrow.`);

  const el = await canReview(ref, s);
  if (!el.ok) return fail(el.reason);
  const role = ref.type === "business" ? ref.role ?? "" : "";
  const dup = await one("SELECT id FROM sky_reviews WHERE target_type = ? AND target_role = ? AND target_id = ? AND reviewer_role = ? AND reviewer_id = ?", [ref.type, role, ref.id, s.role, s.uid]);
  if (dup) return fail("You've already reviewed this — thank you!");

  const text = `${d.title} ${d.body}`.toLowerCase();
  const flagged = settings.profanity.some((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(text));
  const status = flagged || !settings.reviewAutoPublish ? "pending" : "published";
  await exec(
    `INSERT INTO sky_reviews (target_type, target_role, target_id, reviewer_role, reviewer_id, reviewer_name, ref_type, ref_id, verified, rating, title, body, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    [ref.type, role, ref.id, s.role, s.uid, (s.name || "Customer").slice(0, 120), el.refType, el.refId, d.rating, d.title || null, d.body, status],
  );
  if (status === "published") await refreshSummary(ref);
  await notifyReview({ type: ref.type, id: ref.id, role: role || undefined }, d.rating, d.title || null, d.body, status === "published");
  if (d.path.startsWith("/")) revalidatePath(d.path);
  return ok(status === "published" ? "Thanks — your review is live." : "Thanks — your review will appear once our team has had a quick look.");
}

const Reply = z.object({ id: z.coerce.number().int().positive(), body: z.string().trim().min(2, "Write a short reply.").max(1000), path: z.string().trim().max(200).default("") });

/** The business (or staff) answers a review. */
export async function replyReviewAction(_p: ReviewResult, fd: FormData): Promise<ReviewResult> {
  const s = await getSession();
  if (!s) return fail("Please sign in.");
  const v = Reply.safeParse(Object.fromEntries(fd));
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Check your reply.");
  const r = await one<{ target_type: string; target_role: string; target_id: number }>("SELECT target_type, target_role, target_id FROM sky_reviews WHERE id = ?", [v.data.id]);
  if (!r) return fail("Review not found.");
  if (!(await ownsTarget({ type: r.target_type as TargetRef["type"], id: Number(r.target_id), role: r.target_role }, s))) return fail("Only the business can reply to this review.");
  await exec("UPDATE sky_reviews SET reply_body = ?, reply_at = NOW(), reply_by_role = ?, reply_by_id = ? WHERE id = ?", [v.data.body, s.role, s.uid, v.data.id]);
  await notifyReviewReply(v.data.id, s.name || "The business", v.data.body);
  if (v.data.path.startsWith("/")) revalidatePath(v.data.path);
  return ok("Reply posted.");
}

export async function helpfulReviewAction(reviewId: number): Promise<ReviewResult> {
  const s = await getSession();
  if (!s) return fail("Sign in to mark reviews helpful.");
  const id = z.coerce.number().int().positive().safeParse(reviewId);
  if (!id.success) return fail("Review not found.");
  if (!await allowShared(`help:${s.role}:${s.uid}`, 60, 60_000)) return fail("Slow down a little.");
  const r = await exec("INSERT IGNORE INTO sky_review_votes (review_id, voter_role, voter_id) VALUES (?, ?, ?)", [id.data, s.role, s.uid]);
  if (r.affectedRows) await exec("UPDATE sky_reviews SET helpful_count = helpful_count + 1 WHERE id = ?", [id.data]);
  return ok("Thanks for the feedback.");
}

const Report = z.object({ id: z.coerce.number().int().positive(), reason: z.string().trim().max(255).default("") });

/** Report button. Three different reports send a review back to moderation automatically. */
export async function reportReviewAction(input: { id: number; reason?: string }): Promise<ReviewResult> {
  const s = await getSession();
  if (!s) return fail("Sign in to report a review.");
  const v = Report.safeParse(input);
  if (!v.success) return fail("Review not found.");
  if (!await allowShared(`rep:${s.role}:${s.uid}`, 10, 60 * 60 * 1000)) return fail("Too many reports — thank you, we're looking at them.");
  const r = await exec("INSERT IGNORE INTO sky_review_reports (review_id, reporter_role, reporter_id, reason) VALUES (?, ?, ?, ?)", [v.data.id, s.role, s.uid, v.data.reason || "Reported"]);
  if (r.affectedRows) {
    await exec("UPDATE sky_reviews SET report_count = report_count + 1, status = IF(report_count + 1 >= 3 AND status = 'published', 'pending', status) WHERE id = ?", [v.data.id]);
    const row = await one<{ target_type: string; target_role: string; target_id: number }>("SELECT target_type, target_role, target_id FROM sky_reviews WHERE id = ?", [v.data.id]);
    if (row) await refreshSummary({ type: row.target_type as TargetRef["type"], id: Number(row.target_id), role: row.target_role });
  }
  return ok("Thanks — our team will look at this review.");
}

/* ── Staff moderation ─────────────────────────────────────────────────────────────── */
const Mod = z.object({ id: z.coerce.number().int().positive(), to: z.enum(["published", "hidden", "delete", "dismiss"]), reason: z.string().trim().max(200).default("") });

export async function moderateReviewAction(_p: AdminResult, fd: FormData): Promise<AdminResult> {
  await requirePermission("ads", "edit");
  const v = Mod.safeParse(Object.fromEntries(fd));
  if (!v.success) return adm(false, "Check the form.");
  const row = await one<{ target_type: string; target_role: string; target_id: number }>("SELECT target_type, target_role, target_id FROM sky_reviews WHERE id = ?", [v.data.id]);
  if (!row) return adm(false, "Review not found.");
  if (v.data.to === "delete") await exec("DELETE FROM sky_reviews WHERE id = ?", [v.data.id]);
  else if (v.data.to === "dismiss") {
    await exec("UPDATE sky_review_reports SET status = 'dismissed' WHERE review_id = ? AND status = 'open'", [v.data.id]);
    await exec("UPDATE sky_reviews SET report_count = 0, status = IF(status = 'pending', 'published', status) WHERE id = ?", [v.data.id]);
  } else {
    await exec("UPDATE sky_reviews SET status = ?, hidden_reason = ?, report_count = IF(? = 'published', 0, report_count) WHERE id = ?", [v.data.to, v.data.to === "hidden" ? v.data.reason || "Removed by moderator" : null, v.data.to, v.data.id]);
    if (v.data.to === "hidden") await exec("UPDATE sky_review_reports SET status = 'actioned' WHERE review_id = ? AND status = 'open'", [v.data.id]);
  }
  await refreshSummary({ type: row.target_type as TargetRef["type"], id: Number(row.target_id), role: row.target_role });
  revalidatePath("/admin/visibility");
  return adm(true, v.data.to === "published" ? "Review published." : v.data.to === "hidden" ? "Review hidden." : v.data.to === "delete" ? "Review deleted." : "Reports dismissed.");
}

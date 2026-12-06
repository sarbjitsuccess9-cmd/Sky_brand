"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { getSession, type Session } from "@/lib/session";
import { finishCourse, grant, qualifies, settle, startPurchase } from "./enroll";
import { getCourse, getEnrollment, getLessons, hasAccess, type Course, type Enrollment, type Lesson } from "./queries";
import { completionBlocker, lockReason, mergeRanges, parseSegments, rangesLength, stringifySegments, watchedPct, type RuleState } from "./rules";

const slugSchema = z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/);

/* ---------- Enrolling ---------- */

export type EnrollState = { error?: string } | undefined;

/** "Start learning" for courses the member gets without paying (free · included in their plan · their member type). */
export async function enrollAction(_prev: EnrollState, form: FormData): Promise<EnrollState> {
  const slug = slugSchema.safeParse(form.get("slug"));
  if (!slug.success) return { error: "We couldn't find that course." };
  const s = await getSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(`/learn/${slug.data}`)}`);
  const course = await getCourse(slug.data);
  if (!course) return { error: "This course isn't available any more." };
  const q = await qualifies(course, s);
  if (!q.ok) return { error: "This course isn't included for your account. You can buy it instead." };
  await grant(s, course, q.via === "free" ? null : q.via);
  await settle(s, course, await getEnrollment(s, course.id));
  revalidatePath("/learn/my");
  redirect(`/learn/${course.slug}/play`);
}

/** First step of buying: creates the pending enrolment that the "course" payment refers to. The price comes from the database. */
export async function prepareCheckoutAction(slug: string): Promise<{ ok: true; enrollmentId: number; amount: number; title: string } | { ok: false; error: string }> {
  const s = await getSession();
  if (!s) return { ok: false, error: "Please sign in first." };
  const course = await getCourse(String(slug));
  if (!course) return { ok: false, error: "This course isn't available any more." };
  if ((await qualifies(course, s)).ok) return { ok: false, error: "You already have access — just start learning." };
  if (course.price <= 0) return { ok: false, error: "This course can't be bought." };
  return { ok: true, enrollmentId: await startPurchase(s, course), amount: course.price, title: course.title };
}

/* ---------- Learning (always checks the signed-in learner's own enrolment) ---------- */

type Ctx = { s: Session; course: Course; e: Enrollment; lessons: Lesson[]; lesson: Lesson };

async function load(slug: string, lessonId: number): Promise<Ctx | null> {
  const parsed = slugSchema.safeParse(slug);
  const s = await getSession();
  if (!parsed.success || !s || !Number.isInteger(lessonId) || lessonId < 0) return null;
  const course = await getCourse(parsed.data);
  if (!course) return null;
  const e = await getEnrollment(s, course.id);
  if (!e || !hasAccess(e)) return null;
  const lessons = await getLessons(course);
  const lesson = lessons.find((l) => l.id === lessonId);
  return lesson ? { s, course, e, lessons, lesson } : null;
}

type StateRow = { position_sec: number; watched_sec: number; segments: string | null; quiz_score: number | null; answer: string | null; elapsed: number | null };
const loadState = (enrollmentId: number, lessonId: number) =>
  one<StateRow>(
    `SELECT position_sec, watched_sec, segments, quiz_score, answer, TIMESTAMPDIFF(SECOND, first_beat_at, NOW()) AS elapsed
       FROM course_lesson_state WHERE enrollment_id = ? AND lesson_id = ?`,
    [enrollmentId, lessonId],
  );

const WatchInput = z.object({
  slug: z.string(),
  lessonId: z.number().int().min(0),
  position: z.number().min(0).max(86_400),
  duration: z.number().min(0).max(86_400),
  ranges: z.array(z.tuple([z.number(), z.number()])).max(300),
});

/**
 * Player heartbeat (every few seconds + on pause/end). The browser reports which stretches of the video were played;
 * we merge them with what is stored and keep only as much watched time as real elapsed time allows (≤ ~2× speed + a small
 * slack), so a forged request can't mark a video as fully watched.
 */
export async function reportWatchAction(input: z.input<typeof WatchInput>): Promise<{ ok: boolean; pct?: number; watchedSec?: number; duration?: number }> {
  const p = WatchInput.safeParse(input);
  if (!p.success) return { ok: false };
  const c = await load(p.data.slug, p.data.lessonId);
  if (!c || !(c.lesson.video_url || c.lesson.kind === "video")) return { ok: false };
  const duration = c.lesson.duration_sec ?? Math.max(1, Math.round(p.data.duration));
  if (!c.lesson.duration_sec && p.data.duration >= 1 && c.lesson.id > 0) {
    await exec("UPDATE course_lessons SET duration_sec = ? WHERE id = ? AND duration_sec IS NULL", [duration, c.lesson.id]);
  }
  const st = await loadState(c.e.id, c.lesson.id);
  const claimed = mergeRanges([
    ...parseSegments(st?.segments),
    ...p.data.ranges.map(([a, b]) => [Math.max(0, a), Math.min(duration, b)] as [number, number]),
  ]);
  const elapsed = st?.elapsed == null ? 0 : Number(st.elapsed);
  const allowed = elapsed * 2.2 + 20;
  // Players rarely report the last half second (ended fires before the final timeupdate): treat that tail as watched.
  const len = rangesLength(claimed);
  const verified = Math.floor(Math.min(duration - len <= 0.7 ? duration : len, allowed, duration));
  const watched = Math.max(Number(st?.watched_sec ?? 0), verified);
  const segs = stringifySegments(claimed).slice(0, 4000);
  await exec(
    `INSERT INTO course_lesson_state (enrollment_id, lesson_id, position_sec, watched_sec, segments, first_beat_at, last_beat_at)
     VALUES (?, ?, ?, ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE position_sec = VALUES(position_sec), watched_sec = VALUES(watched_sec), segments = VALUES(segments),
       first_beat_at = COALESCE(first_beat_at, NOW()), last_beat_at = NOW()`,
    [c.e.id, c.lesson.id, Math.min(Math.round(p.data.position), duration), watched, segs],
  );
  return { ok: true, pct: watchedPct(watched, duration), watchedSec: watched, duration };
}

const upsertState = (enrollmentId: number, lessonId: number, col: "quiz_score" | "answer", value: number | string) =>
  exec(
    `INSERT INTO course_lesson_state (enrollment_id, lesson_id, ${col}) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE ${col} = ${col === "quiz_score" ? "GREATEST(COALESCE(quiz_score, 0), VALUES(quiz_score))" : "VALUES(answer)"}`,
    [enrollmentId, lessonId, value],
  );

export async function submitQuizAction(input: { slug: string; lessonId: number; answers: number[] }): Promise<{ ok: boolean; score?: number; passed?: boolean; passMark?: number; error?: string }> {
  const c = await load(input.slug, input.lessonId);
  if (!c || c.lesson.kind !== "quiz" || !c.lesson.quiz.length) return { ok: false, error: "This quiz isn't available." };
  const answers = Array.isArray(input.answers) ? input.answers : [];
  const right = c.lesson.quiz.filter((q, i) => Number(answers[i]) === q.answer).length;
  const score = Math.round((right / c.lesson.quiz.length) * 100);
  await upsertState(c.e.id, c.lesson.id, "quiz_score", score);
  return { ok: true, score, passed: score >= c.course.pass_mark, passMark: c.course.pass_mark };
}

export async function submitAssignmentAction(input: { slug: string; lessonId: number; answer: string }): Promise<{ ok: boolean; error?: string }> {
  const c = await load(input.slug, input.lessonId);
  const answer = String(input.answer ?? "").trim().slice(0, 4000);
  if (!c || c.lesson.kind !== "assignment") return { ok: false, error: "This assignment isn't available." };
  if (answer.length < 10) return { ok: false, error: "Write a few lines so we can see your work." };
  await upsertState(c.e.id, c.lesson.id, "answer", answer);
  return { ok: true };
}

export async function saveNoteAction(input: { slug: string; lessonId: number; body: string }): Promise<{ ok: boolean }> {
  const c = await load(input.slug, input.lessonId);
  if (!c) return { ok: false };
  const body = String(input.body ?? "").slice(0, 5000);
  if (!body.trim()) await exec("DELETE FROM course_notes WHERE enrollment_id = ? AND lesson_id = ?", [c.e.id, c.lesson.id]);
  else
    await exec("INSERT INTO course_notes (enrollment_id, lesson_id, body) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE body = VALUES(body)", [c.e.id, c.lesson.id, body]);
  return { ok: true };
}

/** "Mark complete" — only works once the lesson's own rule is met (full watch, quiz pass, assignment) and it is unlocked. */
export async function completeLessonAction(input: { slug: string; lessonId: number }): Promise<{ ok: boolean; error?: string; finished?: boolean; certCode?: string | null; nextId?: number | null }> {
  const c = await load(input.slug, input.lessonId);
  if (!c) return { ok: false, error: "Please enrol to track your progress." };
  const done = new Set(c.e.done);
  const lock = lockReason(c.course, c.lesson, c.lessons, done, c.e.created_ms, Date.now());
  if (lock) return { ok: false, error: lock };
  const st = await loadState(c.e.id, c.lesson.id);
  const rs: RuleState | null = st ? { watched_sec: Number(st.watched_sec), quiz_score: st.quiz_score == null ? null : Number(st.quiz_score), answer: st.answer } : null;
  const blocker = completionBlocker(c.course, c.lesson, rs);
  if (blocker) return { ok: false, error: blocker };

  await exec("INSERT IGNORE INTO course_lesson_progress (enrollment_id, lesson_id) VALUES (?, ?)", [c.e.id, c.lesson.id]);
  done.add(c.lesson.id);
  const finished = c.lessons.every((l) => done.has(l.id));
  const certCode = finished ? await finishCourse(c.s, c.course, c.e.id) : null;
  const next = c.lessons.find((l) => l.sort_order > c.lesson.sort_order && !done.has(l.id)) ?? null;
  revalidatePath(`/learn/${c.course.slug}`);
  revalidatePath("/learn/my");
  return { ok: true, finished, certCode, nextId: next?.id ?? null };
}

/* ---------- Community ---------- */

const Question = z.object({ slug: slugSchema, lessonId: z.number().int().min(0).nullable().optional(), body: z.string().trim().min(5, "Ask a bit more so we can help.").max(1000) });

export async function askQuestionAction(input: z.input<typeof Question>): Promise<{ ok: boolean; error?: string }> {
  const p = Question.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Please check your question." };
  const s = await getSession();
  const course = s ? await getCourse(p.data.slug) : null;
  if (!s || !course) return { ok: false, error: "Please sign in to ask a question." };
  if (!course.channels.forum) return { ok: false, error: "Questions are closed for this course." };
  if (!hasAccess(await getEnrollment(s, course.id))) return { ok: false, error: "Enrol to ask questions." };
  await exec("INSERT INTO course_questions (tutorial_id, lesson_id, asker_role, asker_id, asker_name, body) VALUES (?, ?, ?, ?, ?, ?)", [
    course.id,
    p.data.lessonId ?? null,
    s.role,
    s.uid,
    s.name || "Learner",
    p.data.body,
  ]);
  revalidatePath(`/learn/${course.slug}/play`);
  return { ok: true };
}

const ReviewInput = z.object({
  slug: slugSchema,
  rating: z.number().int().min(1, "Choose a star rating.").max(5),
  title: z.string().trim().max(160).optional(),
  body: z.string().trim().max(2000).optional(),
});

/** One review per member per course; only members with an active enrolment can leave it (so every review is verified). */
export async function submitReviewAction(input: z.input<typeof ReviewInput>): Promise<{ ok: boolean; error?: string }> {
  const p = ReviewInput.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Please check your review." };
  const s = await getSession();
  const course = s ? await getCourse(p.data.slug) : null;
  if (!s || !course) return { ok: false, error: "Please sign in to review." };
  const e = await getEnrollment(s, course.id);
  if (!hasAccess(e) || (!e!.done.length && e!.status !== "completed")) return { ok: false, error: "Finish at least one lesson to review this course." };
  await exec(
    `INSERT INTO sky_reviews (target_type, target_id, reviewer_role, reviewer_id, reviewer_name, rating, title, body, is_verified)
     VALUES ('course', ?, ?, ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE rating = VALUES(rating), title = VALUES(title), body = VALUES(body), reviewer_name = VALUES(reviewer_name), status = 'visible'`,
    [course.id, s.role, s.uid, s.name || "Learner", p.data.rating, p.data.title || null, p.data.body || null],
  );
  revalidatePath(`/learn/${course.slug}`);
  return { ok: true };
}

/** Kept for older forms: marks a lesson complete (rules enforced) and returns to the player. */
export async function markLessonDoneAction(form: FormData): Promise<void> {
  const parsed = z.object({ slug: slugSchema, lesson: z.coerce.number().int().min(0), next: z.coerce.number().int().min(0).optional() }).safeParse({
    slug: form.get("slug"),
    lesson: form.get("lesson"),
    next: form.get("next") || undefined,
  });
  if (!parsed.success) redirect("/learn");
  const { slug, lesson, next } = parsed.data;
  const r = await completeLessonAction({ slug, lessonId: lesson });
  if (!r.ok) redirect(`/learn/${slug}/play?l=${lesson}&err=${encodeURIComponent(r.error ?? "")}`);
  redirect(r.finished ? `/learn/${slug}/play?done=1` : `/learn/${slug}/play${next !== undefined ? `?l=${next}` : ""}`);
}

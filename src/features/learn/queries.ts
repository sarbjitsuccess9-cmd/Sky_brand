import "server-only";
import { one, query } from "@/lib/db";
import { parseFeatures, toNumber } from "@/lib/format";
import type { Session } from "@/lib/session";
import { parseRoles, type Access } from "./access-label";

// Sky Academy. Tables: tutorials (= courses and degrees), course_tracks, course_lessons, degree_courses, course_enrollments,
// course_lesson_progress, course_lesson_state, course_notes, course_questions, course_certificates, sky_reviews
// (db/migrations/041_academy.sql + 072_academy_v2.sql). Content: db/seeds/061_academy.sql, 072_academy_v2.sql.

/* ---------- Classic lesson shape (used by /you, Engine → Learn, Admin → Tutorials) ---------- */

export type Tutorial = {
  id: number;
  slug: string;
  title: string;
  summary: string | null;
  category: string;
  level: "beginner" | "intermediate" | "advanced";
  duration_min: number;
  video_url: string | null;
  thumbnail: string | null;
  body: string | null;
};

const COLS = "id, slug, title, summary, category, level, duration_min, video_url, thumbnail, body";

export async function listTutorials(opts: { category?: string; limit?: number } = {}): Promise<Tutorial[]> {
  const where = ["status = 1"];
  const params: unknown[] = [];
  if (opts.category) (where.push("category = ?"), params.push(opts.category));
  return query<Tutorial>(`SELECT ${COLS} FROM tutorials WHERE ${where.join(" AND ")} ORDER BY sort_order, id LIMIT ?`, [...params, opts.limit ?? 60]);
}

export async function listTutorialCategories(): Promise<{ category: string; n: number }[]> {
  return query<{ category: string; n: number }>("SELECT category, COUNT(*) AS n FROM tutorials WHERE status = 1 GROUP BY category ORDER BY MIN(sort_order)");
}

export async function getTutorial(slug: string): Promise<Tutorial | null> {
  return one<Tutorial>(`SELECT ${COLS} FROM tutorials WHERE slug = ? AND status = 1 LIMIT 1`, [slug]);
}

export async function relatedTutorials(t: Tutorial, limit = 3): Promise<Tutorial[]> {
  return query<Tutorial>(
    `SELECT ${COLS} FROM tutorials WHERE status = 1 AND id <> ? ORDER BY (category = ?) DESC, sort_order LIMIT ?`,
    [t.id, t.category, limit],
  );
}

/* ---------- Academy: tracks, courses, lessons ---------- */

export type Track = { slug: string; title: string; tagline: string | null; image: string | null; accent: string; courses: number; free: number };
export type Faq = { q: string; a: string };
export type Resource = { title: string; url: string };
export type Person = { name: string; title: string | null; photo: string | null };

export type Course = Tutorial & {
  kind: "course" | "degree";
  status: number;
  track: string | null;
  price: number;
  compare_price: number | null;
  access: Access;
  min_plan: string | null;
  members_roles: string[];
  validity_days: number | null;
  channels: { chat: boolean; voice: boolean; video: boolean; forum: boolean };
  support_schedule: string | null;
  sequential: boolean;
  pass_mark: number;
  has_certificate: boolean;
  language: string;
  sample_video: string | null;
  faqs: Faq[];
  resources: Resource[];
  instructors: Person[];
  outcomes: string[];
  audience: string | null;
  instructor_name: string | null;
  instructor_title: string | null;
  instructor_photo: string | null;
  cover: string | null;
  is_featured: boolean;
  lessons: number; // lessons in a course, courses in a degree
  minutes: number;
  learners: number;
  rating_avg: number;
  rating_count: number;
};

export type QuizQuestion = { q: string; options: string[]; answer: number };
export type Chapter = { t: number; title: string };
export type Lesson = {
  id: number;
  sort_order: number;
  kind: "video" | "reading" | "quiz" | "assignment";
  title: string;
  summary: string | null;
  duration_min: number;
  duration_sec: number | null;
  video_url: string | null;
  embed_url: string | null;
  poster: string | null;
  body: string | null;
  is_preview: boolean;
  require_full_watch: boolean;
  drip_days: number;
  chapters: Chapter[];
  transcript: string | null;
  takeaways: string[];
  quiz: QuizQuestion[];
  assignment_prompt: string | null;
};

type CourseRow = Omit<Course, "price" | "compare_price" | "outcomes" | "is_featured" | "lessons" | "minutes" | "learners" | "members_roles" | "channels" | "sequential" | "has_certificate" | "faqs" | "resources" | "instructors" | "rating_avg" | "rating_count" | "pass_mark" | "validity_days"> & {
  price: string | number;
  compare_price: string | number | null;
  outcomes: string | null;
  is_featured: number;
  lessons_count: number;
  lesson_n: number;
  lesson_mins: number;
  degree_n: number;
  degree_mins: number;
  learners: number;
  members_roles: string | null;
  validity_days: number | null;
  ch_chat: number;
  ch_voice: number;
  ch_video: number;
  ch_forum: number;
  sequential: number;
  pass_mark: number;
  has_certificate: number;
  faqs: string | null;
  resources: string | null;
  instructors: string | null;
  r_avg: number | string | null;
  r_n: number | null;
};

export const COURSE_SQL = `
  SELECT t.id, t.slug, t.kind, t.status, t.title, t.summary, t.category, t.level, t.duration_min, t.video_url, t.thumbnail, t.body,
         t.track, t.price, t.compare_price, t.access, t.min_plan, t.members_roles, t.validity_days,
         t.ch_chat, t.ch_voice, t.ch_video, t.ch_forum, t.support_schedule, t.sequential, t.pass_mark, t.has_certificate, t.language,
         t.sample_video, t.faqs, t.resources, t.instructors,
         t.outcomes, t.audience, t.instructor_name, t.instructor_title, t.instructor_photo,
         COALESCE(t.cover, t.thumbnail) AS cover, t.is_featured, t.lessons_count,
         COALESCE(l.n, 0) AS lesson_n, COALESCE(l.mins, 0) AS lesson_mins,
         COALESCE(dg.n, 0) AS degree_n, COALESCE(dg.mins, 0) AS degree_mins,
         COALESCE(e.n, 0) AS learners, rv.r_avg, COALESCE(rv.r_n, 0) AS r_n
    FROM tutorials t
    LEFT JOIN (SELECT tutorial_id, COUNT(*) AS n, SUM(duration_min) AS mins FROM course_lessons GROUP BY tutorial_id) l ON l.tutorial_id = t.id
    LEFT JOIN (SELECT dc.degree_id, COUNT(*) AS n, SUM(cl.mins) AS mins FROM degree_courses dc
               LEFT JOIN (SELECT tutorial_id, SUM(duration_min) AS mins FROM course_lessons GROUP BY tutorial_id) cl ON cl.tutorial_id = dc.course_id
               GROUP BY dc.degree_id) dg ON dg.degree_id = t.id
    LEFT JOIN (SELECT tutorial_id, COUNT(*) AS n FROM course_enrollments WHERE status IN ('enrolled','completed') GROUP BY tutorial_id) e ON e.tutorial_id = t.id
    LEFT JOIN (SELECT target_id, AVG(rating) AS r_avg, COUNT(*) AS r_n FROM sky_reviews WHERE target_type = 'course' AND status = 'visible' GROUP BY target_id) rv ON rv.target_id = t.id`;

const json = <T>(raw: string | null | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw) as T;
    return v ?? fallback;
  } catch {
    return fallback;
  }
};

export function toCourse(r: CourseRow): Course {
  const { lessons_count, lesson_n, lesson_mins, degree_n, degree_mins, ch_chat, ch_voice, ch_video, ch_forum, r_avg, r_n, ...rest } = r;
  const price = toNumber(r.price);
  const compare = r.compare_price == null ? null : toNumber(r.compare_price);
  const degree = r.kind === "degree";
  const instructors = json<Person[]>(r.instructors, []);
  return {
    ...rest,
    price,
    compare_price: compare && compare > price ? compare : null,
    outcomes: parseFeatures(r.outcomes),
    is_featured: Boolean(Number(r.is_featured)),
    members_roles: parseRoles(r.members_roles),
    validity_days: r.validity_days ? Number(r.validity_days) : null,
    channels: { chat: !!ch_chat, voice: !!ch_voice, video: !!ch_video, forum: !!ch_forum },
    sequential: !!Number(r.sequential),
    pass_mark: Number(r.pass_mark) || 70,
    has_certificate: !!Number(r.has_certificate),
    faqs: json<Faq[]>(r.faqs, []),
    resources: json<Resource[]>(r.resources, []),
    instructors: instructors.length ? instructors : r.instructor_name ? [{ name: r.instructor_name, title: r.instructor_title, photo: r.instructor_photo }] : [],
    lessons: degree ? Number(degree_n) : Number(lesson_n) || Number(lessons_count) || 1,
    minutes: degree ? Number(degree_mins) || 0 : Number(lesson_mins) || Number(r.duration_min) || 5,
    learners: Number(r.learners) || 0,
    rating_avg: r_avg == null ? 0 : Math.round(Number(r_avg) * 10) / 10,
    rating_count: Number(r_n) || 0,
  };
}

export async function listTracks(): Promise<Track[]> {
  return query<Track>(
    `SELECT tr.slug, tr.title, tr.tagline, tr.image, tr.accent,
            COUNT(t.id) AS courses, COALESCE(SUM(t.price = 0 AND t.access = 'free'), 0) AS free
       FROM course_tracks tr
       LEFT JOIN tutorials t ON t.track = tr.slug AND t.status = 1
      WHERE tr.status = 1
      GROUP BY tr.id
      ORDER BY tr.sort_order, tr.id`,
  ).then((rows) => rows.map((r) => ({ ...r, courses: Number(r.courses), free: Number(r.free) })));
}

export async function listCourses(opts: { track?: string; limit?: number; kind?: "course" | "degree" } = {}): Promise<Course[]> {
  const where = ["t.status = 1"];
  const params: unknown[] = [];
  if (opts.track) (where.push("t.track = ?"), params.push(opts.track));
  if (opts.kind) (where.push("t.kind = ?"), params.push(opts.kind));
  const rows = await query<CourseRow>(`${COURSE_SQL} WHERE ${where.join(" AND ")} ORDER BY t.kind = 'degree' DESC, t.is_featured DESC, t.sort_order, t.id LIMIT ?`, [
    ...params,
    opts.limit ?? 120,
  ]);
  return rows.map(toCourse);
}

export async function getCourse(slug: string): Promise<Course | null> {
  const r = await one<CourseRow>(`${COURSE_SQL} WHERE t.slug = ? AND t.status = 1 LIMIT 1`, [slug]);
  return r ? toCourse(r) : null;
}

export async function getCourseById(id: number): Promise<Course | null> {
  const r = await one<CourseRow>(`${COURSE_SQL} WHERE t.id = ? LIMIT 1`, [id]);
  return r ? toCourse(r) : null;
}

export async function relatedCourses(c: Course, limit = 3): Promise<Course[]> {
  const rows = await query<CourseRow>(`${COURSE_SQL} WHERE t.status = 1 AND t.id <> ? ORDER BY (t.track <=> ?) DESC, t.is_featured DESC, t.sort_order LIMIT ?`, [
    c.id,
    c.track,
    limit,
  ]);
  return rows.map(toCourse);
}

/** Courses inside a degree, in order. */
export async function degreeCourses(degreeId: number): Promise<Course[]> {
  const rows = await query<CourseRow>(
    `${COURSE_SQL} JOIN degree_courses dc ON dc.course_id = t.id AND dc.degree_id = ? WHERE t.status = 1 ORDER BY dc.sort_order`,
    [degreeId],
  );
  return rows.map(toCourse);
}

/** Degrees a course belongs to (for "Part of the Diploma…" banners). */
export async function degreesOfCourse(courseId: number): Promise<Course[]> {
  const rows = await query<CourseRow>(
    `${COURSE_SQL} JOIN degree_courses dc ON dc.degree_id = t.id AND dc.course_id = ? WHERE t.status = 1 ORDER BY t.sort_order`,
    [courseId],
  );
  return rows.map(toCourse);
}

type LessonRow = Omit<Lesson, "is_preview" | "require_full_watch" | "chapters" | "takeaways" | "quiz"> & {
  is_preview: number;
  require_full_watch: number;
  chapters: string | null;
  takeaways: string | null;
  quiz: string | null;
};
export const LESSON_COLS =
  "id, sort_order, kind, title, summary, duration_min, duration_sec, video_url, embed_url, poster, body, is_preview, require_full_watch, drip_days, chapters, transcript, takeaways, quiz, assignment_prompt";
export const toLesson = (l: LessonRow): Lesson => ({
  ...l,
  is_preview: !!Number(l.is_preview),
  require_full_watch: !!Number(l.require_full_watch),
  drip_days: Number(l.drip_days) || 0,
  duration_sec: l.duration_sec ? Number(l.duration_sec) : null,
  chapters: json<Chapter[]>(l.chapters, []),
  takeaways: json<string[]>(l.takeaways, []),
  quiz: json<QuizQuestion[]>(l.quiz, []),
});

/** Lessons of a course. A course without lesson rows plays as one lesson (id 0) built from the course itself. */
export async function getLessons(c: Course): Promise<Lesson[]> {
  if (c.kind === "degree") return [];
  const rows = await query<LessonRow>(`SELECT ${LESSON_COLS} FROM course_lessons WHERE tutorial_id = ? ORDER BY sort_order, id`, [c.id]);
  if (rows.length) return rows.map(toLesson);
  return [
    toLesson({
      id: 0, sort_order: 1, kind: "video", title: c.title, summary: c.summary, duration_min: c.minutes, duration_sec: null, video_url: c.video_url, embed_url: null,
      poster: null, body: c.body, is_preview: c.price === 0 ? 1 : 0, require_full_watch: 0, drip_days: 0, chapters: null, transcript: null, takeaways: null, quiz: null, assignment_prompt: null,
    }),
  ];
}

export async function academyStats(): Promise<{ courses: number; lessons: number; free: number; learners: number; degrees: number }> {
  const r = await one<{ courses: number; free: number; lessons: number; learners: number; degrees: number }>(
    `SELECT (SELECT COUNT(*) FROM tutorials WHERE status = 1 AND kind = 'course') AS courses,
            (SELECT COUNT(*) FROM tutorials WHERE status = 1 AND kind = 'degree') AS degrees,
            (SELECT COUNT(*) FROM tutorials WHERE status = 1 AND price = 0 AND access = 'free') AS free,
            (SELECT COUNT(*) FROM course_lessons l JOIN tutorials t ON t.id = l.tutorial_id AND t.status = 1) AS lessons,
            (SELECT COUNT(DISTINCT user_role, user_id) FROM course_enrollments WHERE status IN ('enrolled','completed')) AS learners`,
  );
  return { courses: Number(r?.courses ?? 0), degrees: Number(r?.degrees ?? 0), lessons: Number(r?.lessons ?? 0), free: Number(r?.free ?? 0), learners: Number(r?.learners ?? 0) };
}

/* ---------- Enrolments & progress (always scoped to the signed-in user) ---------- */

export type EnrollmentStatus = "enrolled" | "pending_payment" | "completed" | "cancelled";
export type Enrollment = {
  id: number;
  status: EnrollmentStatus;
  source: string | null;
  price: number;
  created_at: string;
  created_ms: number;
  completed_at: string | null;
  expires_at: string | null;
  expired: boolean;
  done: number[];
};

export async function getEnrollment(s: Pick<Session, "role" | "uid">, tutorialId: number): Promise<Enrollment | null> {
  const e = await one<Omit<Enrollment, "done" | "price" | "expired"> & { price: string; expired: number }>(
    `SELECT id, status, source, price, created_at, UNIX_TIMESTAMP(created_at) * 1000 AS created_ms, completed_at, expires_at,
            (expires_at IS NOT NULL AND expires_at < NOW()) AS expired
       FROM course_enrollments WHERE user_role = ? AND user_id = ? AND tutorial_id = ? LIMIT 1`,
    [s.role, s.uid, tutorialId],
  );
  if (!e) return null;
  const done = await query<{ lesson_id: number }>("SELECT lesson_id FROM course_lesson_progress WHERE enrollment_id = ?", [e.id]);
  return { ...e, created_ms: Number(e.created_ms), price: toNumber(e.price), expired: !!Number(e.expired), done: done.map((d) => Number(d.lesson_id)) };
}

export const hasAccess = (e: Enrollment | null) => !!e && !e.expired && (e.status === "enrolled" || e.status === "completed");

export type LessonState = { lesson_id: number; position_sec: number; watched_sec: number; segments: string | null; quiz_score: number | null; answer: string | null };

export async function listLessonStates(enrollmentId: number): Promise<LessonState[]> {
  return query<LessonState>(
    "SELECT lesson_id, position_sec, watched_sec, segments, quiz_score, answer FROM course_lesson_state WHERE enrollment_id = ?",
    [enrollmentId],
  );
}

export async function getNote(enrollmentId: number, lessonId: number): Promise<string> {
  return (await one<{ body: string }>("SELECT body FROM course_notes WHERE enrollment_id = ? AND lesson_id = ?", [enrollmentId, lessonId]))?.body ?? "";
}

export type MyCourse = Course & {
  enrollment: { id: number; status: EnrollmentStatus; created_at: string; completed_at: string | null; done: number; expired: boolean; cert: string | null };
};

export async function listMyCourses(s: Pick<Session, "role" | "uid">): Promise<MyCourse[]> {
  const rows = await query<CourseRow & { e_id: number; e_status: EnrollmentStatus; e_created: string; e_completed: string | null; e_done: number; e_expired: number; e_cert: string | null }>(
    `SELECT c.*, e.id AS e_id, e.status AS e_status, e.created_at AS e_created, e.completed_at AS e_completed,
            (e.expires_at IS NOT NULL AND e.expires_at < NOW()) AS e_expired, cert.code AS e_cert,
            (SELECT COUNT(*) FROM course_lesson_progress p WHERE p.enrollment_id = e.id) +
            (SELECT COUNT(*) FROM degree_courses dc JOIN course_enrollments ce ON ce.tutorial_id = dc.course_id AND ce.user_role = e.user_role AND ce.user_id = e.user_id AND ce.status = 'completed'
              WHERE dc.degree_id = e.tutorial_id) AS e_done
       FROM course_enrollments e
       JOIN (${COURSE_SQL}) c ON c.id = e.tutorial_id
       LEFT JOIN course_certificates cert ON cert.enrollment_id = e.id
      WHERE e.user_role = ? AND e.user_id = ? AND e.status <> 'cancelled' AND c.status = 1
      ORDER BY e.updated_at DESC`,
    [s.role, s.uid],
  );
  return rows.map(({ e_id, e_status, e_created, e_completed, e_done, e_expired, e_cert, ...r }) => ({
    ...toCourse(r as CourseRow),
    enrollment: { id: e_id, status: e_status, created_at: e_created, completed_at: e_completed, done: Number(e_done), expired: !!Number(e_expired), cert: e_cert },
  }));
}

/* ---------- Certificates, reviews, Q&A ---------- */

export type Certificate = { code: string; holder_name: string; issued_at: string; title: string; slug: string; kind: "course" | "degree"; hours: number; instructor: string | null };

export async function getCertificate(code: string): Promise<Certificate | null> {
  if (!/^[A-Z0-9-]{6,24}$/.test(code)) return null;
  const r = await one<Omit<Certificate, "hours"> & { mins: number | null; dmins: number | null }>(
    `SELECT c.code, c.holder_name, c.issued_at, t.title, t.slug, t.kind, t.instructor_name AS instructor,
            (SELECT SUM(duration_min) FROM course_lessons WHERE tutorial_id = t.id) AS mins,
            (SELECT SUM(l.duration_min) FROM degree_courses dc JOIN course_lessons l ON l.tutorial_id = dc.course_id WHERE dc.degree_id = t.id) AS dmins
       FROM course_certificates c JOIN tutorials t ON t.id = c.tutorial_id WHERE c.code = ? LIMIT 1`,
    [code],
  );
  if (!r) return null;
  const { mins, dmins, ...rest } = r;
  return { ...rest, hours: Math.max(1, Math.round(Number(r.kind === "degree" ? dmins : mins) / 60) || 1) };
}

export async function myCertificateCode(s: Pick<Session, "role" | "uid">, tutorialId: number): Promise<string | null> {
  return (await one<{ code: string }>("SELECT code FROM course_certificates WHERE user_role = ? AND user_id = ? AND tutorial_id = ? LIMIT 1", [s.role, s.uid, tutorialId]))?.code ?? null;
}

export type Review = { id: number; rating: number; title: string | null; body: string | null; reviewer_name: string | null; is_verified: boolean; created_at: string };

export async function listReviews(courseId: number, limit = 12): Promise<Review[]> {
  const rows = await query<Omit<Review, "is_verified"> & { is_verified: number }>(
    "SELECT id, rating, title, body, reviewer_name, is_verified, created_at FROM sky_reviews WHERE target_type = 'course' AND target_id = ? AND status = 'visible' ORDER BY created_at DESC LIMIT ?",
    [courseId, limit],
  );
  return rows.map((r) => ({ ...r, is_verified: !!Number(r.is_verified) }));
}

export async function getMyReview(s: Pick<Session, "role" | "uid">, courseId: number): Promise<Review | null> {
  const r = await one<Omit<Review, "is_verified"> & { is_verified: number }>(
    "SELECT id, rating, title, body, reviewer_name, is_verified, created_at FROM sky_reviews WHERE target_type = 'course' AND target_id = ? AND reviewer_role = ? AND reviewer_id = ?",
    [courseId, s.role, s.uid],
  );
  return r ? { ...r, is_verified: !!Number(r.is_verified) } : null;
}

export type Question = { id: number; lesson_id: number | null; asker_name: string; body: string; answer: string | null; answered_by: string | null; created_at: string };

export async function listQuestions(courseId: number, limit = 20): Promise<Question[]> {
  return query<Question>(
    "SELECT id, lesson_id, asker_name, body, answer, answered_by, created_at FROM course_questions WHERE tutorial_id = ? ORDER BY created_at DESC LIMIT ?",
    [courseId, limit],
  );
}

import "server-only";
import { one, query } from "@/lib/db";
import { parseFeatures, toNumber } from "@/lib/format";
import type { Session } from "@/lib/session";

// Sky Academy. Tables: tutorials (= courses; 001 + 041 migrations), course_tracks, course_lessons,
// course_enrollments, course_lesson_progress (db/migrations/041_academy.sql). Content: db/seeds/061_academy.sql.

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

export type Course = Tutorial & {
  track: string | null;
  price: number;
  compare_price: number | null;
  outcomes: string[];
  audience: string | null;
  instructor_name: string | null;
  instructor_title: string | null;
  instructor_photo: string | null;
  cover: string | null;
  is_featured: boolean;
  lessons: number;
  minutes: number;
  learners: number;
};

export type Lesson = {
  id: number;
  sort_order: number;
  title: string;
  summary: string | null;
  duration_min: number;
  video_url: string | null;
  body: string | null;
  is_preview: boolean;
};

type CourseRow = Omit<Course, "price" | "compare_price" | "outcomes" | "is_featured" | "lessons" | "minutes" | "learners"> & {
  price: string | number;
  compare_price: string | number | null;
  outcomes: string | null;
  is_featured: number;
  lessons_count: number;
  lesson_n: number;
  lesson_mins: number;
  learners: number;
};

const COURSE_SQL = `
  SELECT t.id, t.slug, t.title, t.summary, t.category, t.level, t.duration_min, t.video_url, t.thumbnail, t.body,
         t.track, t.price, t.compare_price, t.outcomes, t.audience, t.instructor_name, t.instructor_title, t.instructor_photo,
         COALESCE(t.cover, t.thumbnail) AS cover, t.is_featured, t.lessons_count,
         COALESCE(l.n, 0) AS lesson_n, COALESCE(l.mins, 0) AS lesson_mins, COALESCE(e.n, 0) AS learners
    FROM tutorials t
    LEFT JOIN (SELECT tutorial_id, COUNT(*) AS n, SUM(duration_min) AS mins FROM course_lessons GROUP BY tutorial_id) l ON l.tutorial_id = t.id
    LEFT JOIN (SELECT tutorial_id, COUNT(*) AS n FROM course_enrollments WHERE status IN ('enrolled','completed') GROUP BY tutorial_id) e ON e.tutorial_id = t.id`;

function toCourse(r: CourseRow): Course {
  const { lessons_count, lesson_n, lesson_mins, ...rest } = r;
  const compare = r.compare_price == null ? null : toNumber(r.compare_price);
  return {
    ...rest,
    price: toNumber(r.price),
    compare_price: compare && compare > toNumber(r.price) ? compare : null,
    outcomes: parseFeatures(r.outcomes),
    is_featured: Boolean(Number(r.is_featured)),
    lessons: Number(lesson_n) || Number(lessons_count) || 1,
    minutes: Number(lesson_mins) || Number(r.duration_min) || 5,
    learners: Number(r.learners) || 0,
  };
}

export async function listTracks(): Promise<Track[]> {
  return query<Track>(
    `SELECT tr.slug, tr.title, tr.tagline, tr.image, tr.accent,
            COUNT(t.id) AS courses, COALESCE(SUM(t.price = 0), 0) AS free
       FROM course_tracks tr
       LEFT JOIN tutorials t ON t.track = tr.slug AND t.status = 1
      WHERE tr.status = 1
      GROUP BY tr.id
      ORDER BY tr.sort_order, tr.id`,
  ).then((rows) => rows.map((r) => ({ ...r, courses: Number(r.courses), free: Number(r.free) })));
}

export async function listCourses(opts: { track?: string; limit?: number } = {}): Promise<Course[]> {
  const where = ["t.status = 1"];
  const params: unknown[] = [];
  if (opts.track) (where.push("t.track = ?"), params.push(opts.track));
  const rows = await query<CourseRow>(`${COURSE_SQL} WHERE ${where.join(" AND ")} ORDER BY t.is_featured DESC, t.sort_order, t.id LIMIT ?`, [
    ...params,
    opts.limit ?? 120,
  ]);
  return rows.map(toCourse);
}

export async function getCourse(slug: string): Promise<Course | null> {
  const r = await one<CourseRow>(`${COURSE_SQL} WHERE t.slug = ? AND t.status = 1 LIMIT 1`, [slug]);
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

/** Lessons of a course. A course without lesson rows plays as one lesson (id 0) built from the course itself. */
export async function getLessons(c: Course): Promise<Lesson[]> {
  const rows = await query<Omit<Lesson, "is_preview"> & { is_preview: number }>(
    "SELECT id, sort_order, title, summary, duration_min, video_url, body, is_preview FROM course_lessons WHERE tutorial_id = ? ORDER BY sort_order, id",
    [c.id],
  );
  if (rows.length) return rows.map((l) => ({ ...l, is_preview: Boolean(Number(l.is_preview)) }));
  return [{ id: 0, sort_order: 1, title: c.title, summary: c.summary, duration_min: c.minutes, video_url: c.video_url, body: c.body, is_preview: c.price === 0 }];
}

export async function academyStats(): Promise<{ courses: number; lessons: number; free: number; learners: number }> {
  const r = await one<{ courses: number; free: number; lessons: number; learners: number }>(
    `SELECT (SELECT COUNT(*) FROM tutorials WHERE status = 1) AS courses,
            (SELECT COUNT(*) FROM tutorials WHERE status = 1 AND price = 0) AS free,
            (SELECT COUNT(*) FROM course_lessons l JOIN tutorials t ON t.id = l.tutorial_id AND t.status = 1) AS lessons,
            (SELECT COUNT(DISTINCT user_role, user_id) FROM course_enrollments WHERE status IN ('enrolled','completed')) AS learners`,
  );
  return { courses: Number(r?.courses ?? 0), lessons: Number(r?.lessons ?? 0), free: Number(r?.free ?? 0), learners: Number(r?.learners ?? 0) };
}

/* ---------- Enrolments & progress (always scoped to the signed-in user) ---------- */

export type EnrollmentStatus = "enrolled" | "pending_payment" | "completed" | "cancelled";
export type Enrollment = { id: number; status: EnrollmentStatus; price: number; created_at: string; completed_at: string | null; done: number[] };

export async function getEnrollment(s: Pick<Session, "role" | "uid">, tutorialId: number): Promise<Enrollment | null> {
  const e = await one<Omit<Enrollment, "done" | "price"> & { price: string }>(
    "SELECT id, status, price, created_at, completed_at FROM course_enrollments WHERE user_role = ? AND user_id = ? AND tutorial_id = ? LIMIT 1",
    [s.role, s.uid, tutorialId],
  );
  if (!e) return null;
  const done = await query<{ lesson_id: number }>("SELECT lesson_id FROM course_lesson_progress WHERE enrollment_id = ?", [e.id]);
  return { ...e, price: toNumber(e.price), done: done.map((d) => Number(d.lesson_id)) };
}

export const hasAccess = (e: Enrollment | null) => e?.status === "enrolled" || e?.status === "completed";

export type MyCourse = Course & { enrollment: { id: number; status: EnrollmentStatus; created_at: string; completed_at: string | null; done: number } };

export async function listMyCourses(s: Pick<Session, "role" | "uid">): Promise<MyCourse[]> {
  const rows = await query<CourseRow & { e_id: number; e_status: EnrollmentStatus; e_created: string; e_completed: string | null; e_done: number }>(
    `SELECT c.*, e.id AS e_id, e.status AS e_status, e.created_at AS e_created, e.completed_at AS e_completed,
            (SELECT COUNT(*) FROM course_lesson_progress p WHERE p.enrollment_id = e.id) AS e_done
       FROM course_enrollments e
       JOIN (${COURSE_SQL}) c ON c.id = e.tutorial_id
      WHERE e.user_role = ? AND e.user_id = ? AND e.status <> 'cancelled'
      ORDER BY e.updated_at DESC`,
    [s.role, s.uid],
  );
  return rows.map(({ e_id, e_status, e_created, e_completed, e_done, ...r }) => ({
    ...toCourse(r as CourseRow),
    enrollment: { id: e_id, status: e_status, created_at: e_created, completed_at: e_completed, done: Number(e_done) },
  }));
}

import "server-only";
import { query } from "@/lib/db";
import { COURSE_SQL, LESSON_COLS, toCourse, toLesson, type Course, type Lesson, type Question } from "../queries";

// Staff-side reads for Admin → Academy → Courses. Callers must be behind requireRole("admin").

export async function adminCourses(): Promise<Course[]> {
  const rows = await query<Parameters<typeof toCourse>[0]>(`${COURSE_SQL} ORDER BY t.kind = 'degree' DESC, t.sort_order, t.id`);
  return rows.map(toCourse);
}

export async function adminLessons(courseId: number): Promise<Lesson[]> {
  const rows = await query<Parameters<typeof toLesson>[0]>(`SELECT ${LESSON_COLS} FROM course_lessons WHERE tutorial_id = ? ORDER BY sort_order, id`, [courseId]);
  return rows.map(toLesson);
}

export async function adminDegreeMembers(degreeId: number): Promise<number[]> {
  return (await query<{ course_id: number }>("SELECT course_id FROM degree_courses WHERE degree_id = ? ORDER BY sort_order", [degreeId])).map((r) => Number(r.course_id));
}

export async function adminOpenQuestions(courseId: number): Promise<Question[]> {
  return query<Question>(
    "SELECT id, lesson_id, asker_name, body, answer, answered_by, created_at FROM course_questions WHERE tutorial_id = ? ORDER BY answer IS NULL DESC, created_at DESC LIMIT 30",
    [courseId],
  );
}

export async function adminTracks() {
  return query<{ slug: string; title: string }>("SELECT slug, title FROM course_tracks WHERE status = 1 ORDER BY sort_order");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { slugify } from "@/lib/format";
import { requireRole } from "@/lib/session";
import type { ActionResult } from "@/features/admin/types";
import { parseRoles } from "../access-label";
import { parseChapters, parseFaqs, parseList, parseQuiz, parseResources } from "./parse";

// Staff actions for Admin → Academy → Courses. Every call starts with requireRole("admin").
const guard = () => requireRole("admin", "/admin/academy/courses");
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const okay = (message: string): ActionResult => ({ ok: true, message, ts: Date.now() });
const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");
const flag = (fd: FormData, k: string) => (fd.get(k) ? 1 : 0);
const refresh = (slug?: string) => {
  revalidatePath("/admin/academy/courses");
  revalidatePath("/learn");
  if (slug) revalidatePath(`/learn/${slug}`);
};

const Course = z.object({
  id: z.coerce.number().int().min(0).default(0),
  kind: z.enum(["course", "degree"]),
  title: z.string().min(3, "Give the course a title.").max(200),
  summary: z.string().max(400).optional(),
  category: z.string().max(60).optional(),
  track: z.string().max(40).optional(),
  level: z.enum(["beginner", "intermediate", "advanced"]),
  access: z.enum(["free", "paid", "included_in_plan", "members_only"]),
  min_plan: z.string().max(20).optional(),
  price: z.coerce.number().min(0).max(1_000_000),
  compare_price: z.coerce.number().min(0).max(1_000_000).optional().or(z.literal("").transform(() => undefined)),
  validity_days: z.coerce.number().int().min(1).max(3650).optional().or(z.literal("").transform(() => undefined)),
  pass_mark: z.coerce.number().int().min(1).max(100).default(70),
  language: z.string().max(40).default("English"),
  sort_order: z.coerce.number().int().default(0),
});

export async function saveCourseAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard();
  const r = Course.safeParse(Object.fromEntries(fd.entries()));
  if (!r.success) return fail(r.error.issues[0]?.message ?? "Please check the form.");
  const d = r.data;
  if (d.access === "paid" && d.price <= 0) return fail("A paid course needs a price.");
  if (d.access === "included_in_plan" && !d.min_plan) return fail("Choose the minimum plan that includes this course.");
  const roles = parseRoles(fd.getAll("members_roles").join(","));
  if (d.access === "members_only" && !roles.length) return fail("Tick at least one member type.");

  const outcomes = parseList(str(fd.get("outcomes")));
  const faqs = parseFaqs(str(fd.get("faqs")));
  const resources = parseResources(str(fd.get("resources")));
  const instructor = { name: str(fd.get("instructor_name")), title: str(fd.get("instructor_title")), photo: str(fd.get("instructor_photo")) };
  const cols = {
    kind: d.kind, title: d.title, summary: d.summary || null, category: d.category || "General", track: d.track || null, level: d.level,
    price: d.price, compare_price: d.compare_price ?? null, access: d.access, min_plan: d.access === "included_in_plan" ? d.min_plan : null,
    members_roles: roles.join(",") || null, validity_days: d.validity_days ?? null,
    ch_chat: flag(fd, "ch_chat"), ch_voice: flag(fd, "ch_voice"), ch_video: flag(fd, "ch_video"), ch_forum: flag(fd, "ch_forum"),
    support_schedule: str(fd.get("support_schedule")) || null, sequential: flag(fd, "sequential"), pass_mark: d.pass_mark, has_certificate: flag(fd, "has_certificate"),
    language: d.language, sample_video: str(fd.get("sample_video")) || null, cover: str(fd.get("cover")) || null, thumbnail: str(fd.get("cover")) || null,
    body: str(fd.get("body")) || null, audience: str(fd.get("audience")) || null,
    outcomes: JSON.stringify(outcomes), faqs: JSON.stringify(faqs), resources: JSON.stringify(resources),
    instructors: JSON.stringify(instructor.name ? [instructor] : []),
    instructor_name: instructor.name || null, instructor_title: instructor.title || null, instructor_photo: instructor.photo || null,
    status: flag(fd, "status"), is_featured: flag(fd, "is_featured"), sort_order: d.sort_order,
  };
  const keys = Object.keys(cols) as (keyof typeof cols)[];
  let id = d.id;
  let slug = str(fd.get("slug"));
  if (id) {
    await exec(`UPDATE tutorials SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`, [...keys.map((k) => cols[k]), id]);
    slug = (await one<{ slug: string }>("SELECT slug FROM tutorials WHERE id = ?", [id]))?.slug ?? slug;
  } else {
    const base = slugify(slug || d.title).slice(0, 80) || "course";
    slug = (await one("SELECT id FROM tutorials WHERE slug = ?", [base])) ? `${base}-${Math.random().toString(36).slice(2, 6)}` : base;
    const ins = await exec(`INSERT INTO tutorials (slug, ${keys.join(", ")}) VALUES (?, ${keys.map(() => "?").join(", ")})`, [slug, ...keys.map((k) => cols[k])]);
    id = ins.insertId;
  }
  if (d.kind === "degree") {
    const members = fd.getAll("members").map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0 && n !== id);
    await transaction(async (c) => {
      await c.query("DELETE FROM degree_courses WHERE degree_id = ?", [id]);
      for (const [i, m] of members.entries()) await c.query("INSERT IGNORE INTO degree_courses (degree_id, course_id, sort_order) VALUES (?, ?, ?)", [id, m, i + 1]);
    });
    await exec("UPDATE tutorials SET lessons_count = ? WHERE id = ?", [members.length, id]);
  }
  refresh(slug);
  if (!d.id) redirect(`/admin/academy/courses/${id}`);
  return okay("Course saved.");
}

const Lesson = z.object({
  id: z.coerce.number().int().min(0).default(0),
  tutorial_id: z.coerce.number().int().positive(),
  sort_order: z.coerce.number().int().min(1).max(999),
  kind: z.enum(["video", "reading", "quiz", "assignment"]),
  title: z.string().min(2, "Give the lesson a title.").max(200),
  summary: z.string().max(400).optional(),
  duration_min: z.coerce.number().int().min(1).max(600).default(5),
  drip_days: z.coerce.number().int().min(0).max(3650).default(0),
});

export async function saveLessonAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard();
  const r = Lesson.safeParse(Object.fromEntries(fd.entries()));
  if (!r.success) return fail(r.error.issues[0]?.message ?? "Please check the lesson.");
  const d = r.data;
  const quiz = parseQuiz(str(fd.get("quiz")));
  if (d.kind === "quiz" && quiz.length === 0) return fail("Add at least one quiz question: Question | Option A | Option B* (star the right one).");
  const video = str(fd.get("video_url")) || null;
  const embed = str(fd.get("embed_url")) || null;
  if (embed && !/^https:\/\/(www\.)?(youtube\.com\/embed\/|player\.vimeo\.com\/video\/)/.test(embed)) return fail("Embed links must be a YouTube or Vimeo embed URL (…/embed/… or player.vimeo.com/video/…).");
  const cols: Record<string, unknown> = {
    sort_order: d.sort_order, kind: d.kind, title: d.title, summary: d.summary || null, duration_min: d.duration_min, video_url: video, embed_url: embed,
    poster: str(fd.get("poster")) || null, is_preview: flag(fd, "is_preview"), require_full_watch: flag(fd, "require_full_watch"), drip_days: d.drip_days,
    body: str(fd.get("body")) || null, transcript: str(fd.get("transcript")) || null,
    takeaways: JSON.stringify(parseList(str(fd.get("takeaways")))), chapters: JSON.stringify(parseChapters(str(fd.get("chapters")))),
    quiz: quiz.length ? JSON.stringify(quiz) : null, assignment_prompt: str(fd.get("assignment_prompt")) || null,
  };
  const keys = Object.keys(cols);
  try {
    if (d.id) await exec(`UPDATE course_lessons SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND tutorial_id = ?`, [...keys.map((k) => cols[k]), d.id, d.tutorial_id]);
    else await exec(`INSERT INTO course_lessons (tutorial_id, ${keys.join(", ")}) VALUES (?, ${keys.map(() => "?").join(", ")})`, [d.tutorial_id, ...keys.map((k) => cols[k])]);
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return fail("Another lesson already has that position. Use a different number.");
    throw e;
  }
  await exec("UPDATE tutorials SET lessons_count = (SELECT COUNT(*) FROM course_lessons WHERE tutorial_id = ?) WHERE id = ?", [d.tutorial_id, d.tutorial_id]);
  refresh();
  revalidatePath(`/admin/academy/courses/${d.tutorial_id}`);
  return okay(d.id ? "Lesson saved." : "Lesson added.");
}

export async function deleteLessonAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard();
  const id = Number(fd.get("id"));
  const tid = Number(fd.get("tutorial_id"));
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(tid)) return fail("Unknown lesson.");
  await exec("DELETE FROM course_lesson_progress WHERE lesson_id = ?", [id]);
  await exec("DELETE FROM course_lessons WHERE id = ? AND tutorial_id = ?", [id, tid]);
  await exec("UPDATE tutorials SET lessons_count = (SELECT COUNT(*) FROM course_lessons WHERE tutorial_id = ?) WHERE id = ?", [tid, tid]);
  revalidatePath(`/admin/academy/courses/${tid}`);
  return okay("Lesson deleted.");
}

export async function answerQuestionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard();
  const id = Number(fd.get("id"));
  const answer = str(fd.get("answer")).slice(0, 2000);
  if (!Number.isInteger(id) || id <= 0 || answer.length < 2) return fail("Write an answer first.");
  await exec("UPDATE course_questions SET answer = ?, answered_by = ?, answered_at = NOW() WHERE id = ?", [answer, s.name || "Sky mentor", id]);
  revalidatePath("/admin/academy/courses");
  return okay("Answer posted.");
}

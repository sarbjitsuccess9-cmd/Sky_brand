import { readdir } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { Field, Textarea } from "@/components/ui/Form";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { adminCourses, adminDegreeMembers, adminLessons, adminOpenQuestions, adminTracks } from "@/features/learn/admin/queries";
import { answerQuestionAction } from "@/features/learn/admin/actions";
import { CourseForm } from "@/features/learn/admin/components/CourseForm";
import { LessonForm } from "@/features/learn/admin/components/LessonForm";
import { getCourseById } from "@/features/learn/queries";
import { requireRole } from "@/lib/session";

async function files(dir: string, re: RegExp) {
  try {
    return (await readdir(path.join(process.cwd(), "public/media", dir))).filter((f) => re.test(f)).sort().map((f) => `/media/${dir}/${f}`);
  } catch {
    return [];
  }
}

export const metadata = { title: "Edit course" };

export default async function EditCoursePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin", "/admin/academy/courses");
  const { id } = await params;
  const isNew = id === "new";
  const course = isNew ? undefined : ((await getCourseById(Number(id))) ?? undefined);
  if (!isNew && !course) notFound();
  const [tracks, all, videos, images, lessons, members, questions] = await Promise.all([
    adminTracks(),
    adminCourses(),
    files("video", /\.(mp4|webm)$/i),
    Promise.all([files("learn", /\.(jpe?g|png|webp)$/i), files("people", /\.(jpe?g|png|webp)$/i)]).then((a) => a.flat()),
    course ? adminLessons(course.id) : [],
    course ? adminDegreeMembers(course.id) : [],
    course ? adminOpenQuestions(course.id) : [],
  ]);
  return (
    <div className="space-y-6">
      <PageHeader
        title={course ? course.title : "New course or degree"}
        description={course ? `/learn/${course.slug} · ${course.learners} learners` : "Set the basics here, then add lessons and videos."}
        actions={course && <Link href={`/learn/${course.slug}`} target="_blank" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink"><ExternalLink className="size-4" /> View live</Link>}
      />
      <Panel title="Course settings">
        <CourseForm course={course} tracks={tracks} library={videos} images={images} allCourses={all.filter((c) => c.kind === "course" && c.id !== course?.id).map((c) => ({ id: c.id, title: c.title }))} members={members} />
      </Panel>
      {course && course.kind === "course" && (
        <Panel title={`Lessons (${lessons.length})`}>
          <div className="space-y-4">
            {lessons.map((l) => (
              <details key={l.id} className="rounded-2xl border border-line">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-3 font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="grid size-7 place-items-center rounded-full bg-brand-50 text-[12px] text-brand">{l.sort_order}</span> {l.title}
                  <span className="ml-auto text-[12px] font-normal text-muted">{l.kind}{l.require_full_watch ? " · full watch" : ""}{l.is_preview ? " · preview" : ""}{l.drip_days ? ` · day ${l.drip_days}` : ""}</span>
                </summary>
                <div className="border-t border-line p-4"><LessonForm courseId={course.id} lesson={l} nextOrder={l.sort_order} library={videos} images={images} /></div>
              </details>
            ))}
            <details className="rounded-2xl border border-dashed border-brand/40" open={lessons.length === 0}>
              <summary className="cursor-pointer list-none p-3 font-semibold text-brand [&::-webkit-details-marker]:hidden">+ Add a lesson</summary>
              <div className="border-t border-line p-4"><LessonForm courseId={course.id} nextOrder={(lessons.at(-1)?.sort_order ?? 0) + 1} library={videos} images={images} /></div>
            </details>
          </div>
        </Panel>
      )}
      {course && course.channels.forum && (
        <Panel title={`Questions (${questions.filter((q) => !q.answer).length} waiting)`}>
          <ul className="space-y-3">
            {questions.map((q) => (
              <li key={q.id} className="rounded-xl bg-mist p-3 text-[14px]">
                <p><b>{q.asker_name}</b>: {q.body}</p>
                {q.answer && <p className="mt-1 text-muted">↳ {q.answered_by}: {q.answer}</p>}
                <ActionForm action={answerQuestionAction} className="mt-2">
                  <input type="hidden" name="id" value={q.id} />
                  <Field><Textarea name="answer" defaultValue={q.answer ?? ""} rows={2} placeholder="Your answer" /></Field>
                  <SubmitButton size="sm" className="mt-2">{q.answer ? "Update answer" : "Post answer"}</SubmitButton>
                </ActionForm>
              </li>
            ))}
            {questions.length === 0 && <li className="text-[13px] text-muted">No questions yet.</li>}
          </ul>
        </Panel>
      )}
    </div>
  );
}

"use client";

import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import type { Lesson } from "../../queries";
import { deleteLessonAction, saveLessonAction } from "../actions";
import { fmtChapters, fmtQuiz } from "../parse";
import { AssetInput } from "./AssetInput";

const check = "size-4 accent-brand";

/** One lesson: video (upload / library / embed), watch rule, drip, chapters, transcript, takeaways, quiz or assignment. */
export function LessonForm({ courseId, lesson, nextOrder, library, images }: { courseId: number; lesson?: Lesson; nextOrder: number; library: string[]; images: string[] }) {
  const l = lesson;
  const key = l?.id ?? "new";
  return (
    <div>
      <ActionForm action={saveLessonAction} className="space-y-4" resetOnSuccess={!l}>
        <input type="hidden" name="id" value={l?.id ?? 0} />
        <input type="hidden" name="tutorial_id" value={courseId} />
        <div className="grid gap-3 sm:grid-cols-[90px_150px_1fr_110px]">
          <Field label="Position"><Input name="sort_order" type="number" min={1} defaultValue={l?.sort_order ?? nextOrder} /></Field>
          <Field label="Kind"><Select name="kind" defaultValue={l?.kind ?? "video"}><option value="video">Video</option><option value="reading">Reading</option><option value="quiz">Quiz</option><option value="assignment">Assignment</option></Select></Field>
          <Field label="Title"><Input name="title" defaultValue={l?.title} required /></Field>
          <Field label="Minutes"><Input name="duration_min" type="number" min={1} defaultValue={l?.duration_min ?? 5} /></Field>
        </div>
        <Field label="Short summary"><Input name="summary" defaultValue={l?.summary ?? ""} maxLength={400} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <AssetInput name="video_url" label="Lesson video (upload, or pick from the library)" defaultValue={l?.video_url} library={library} accept="video/mp4,video/webm,video/quicktime" listId={`lv${key}`} />
          <AssetInput name="poster" label="Poster picture (optional)" defaultValue={l?.poster} library={images} accept="image/jpeg,image/png,image/webp" listId={`lp${key}`} />
        </div>
        <Field label="…or a YouTube / Vimeo embed link (cannot enforce “watch fully”)"><Input name="embed_url" defaultValue={l?.embed_url ?? ""} placeholder="https://www.youtube.com/embed/…" /></Field>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="is_preview" defaultChecked={l?.is_preview} className={check} /> Free preview (anyone can watch)</label>
          <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="require_full_watch" defaultChecked={l?.require_full_watch} className={check} /> Must watch the full video (95%) to count</label>
          <label className="flex items-center gap-2 text-[14px]">Opens <Input name="drip_days" type="number" min={0} defaultValue={l?.drip_days ?? 0} className="h-9 w-20" /> days after enrolling</label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Chapters — one per line: 0:00 Title"><Textarea name="chapters" defaultValue={fmtChapters(l?.chapters ?? [])} rows={3} /></Field>
          <Field label="Key takeaways — one per line"><Textarea name="takeaways" defaultValue={l?.takeaways.join("\n")} rows={3} /></Field>
          <Field label="Lesson text (shown under the video)"><Textarea name="body" defaultValue={l?.body ?? ""} rows={4} /></Field>
          <Field label="Transcript"><Textarea name="transcript" defaultValue={l?.transcript ?? ""} rows={4} /></Field>
          <Field label="Quiz — one question per line: Question | Option A | Option B* | Option C   (star = right answer)" className="sm:col-span-2"><Textarea name="quiz" defaultValue={fmtQuiz(l?.quiz ?? [])} rows={3} /></Field>
          <Field label="Assignment prompt (for kind = Assignment)" className="sm:col-span-2"><Input name="assignment_prompt" defaultValue={l?.assignment_prompt ?? ""} /></Field>
        </div>
        <SubmitButton>{l ? "Save lesson" : "Add lesson"}</SubmitButton>
      </ActionForm>
      {l && (
        <ActionForm action={deleteLessonAction} className="mt-2">
          <input type="hidden" name="id" value={l.id} />
          <input type="hidden" name="tutorial_id" value={courseId} />
          <ConfirmButton className="text-[12px] text-sale">Delete lesson</ConfirmButton>
        </ActionForm>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { ACCESS_OPTIONS, MEMBER_ROLES, type Access } from "../../access-label";
import type { Course } from "../../queries";
import { saveCourseAction } from "../actions";
import { fmtFaqs, fmtResources } from "../parse";
import { AssetInput } from "./AssetInput";

const PLAN_OPTIONS = [["ignite", "Ignite"], ["ascend", "Ascend"], ["summit", "Summit"], ["titan", "Titan"], ["empire", "Empire"]];
const check = "size-4 accent-brand";

function Box({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-[14px]">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className={`${check} mt-0.5`} />
      <span>{label}{hint && <span className="block text-[12px] text-muted">{hint}</span>}</span>
    </label>
  );
}

/** Everything a course can be: access model, price, support channels, completion rules, certificate, content. */
export function CourseForm({ course, tracks, library, images, allCourses, members }: { course?: Course; tracks: { slug: string; title: string }[]; library: string[]; images: string[]; allCourses: { id: number; title: string }[]; members: number[] }) {
  const [kind, setKind] = useState<"course" | "degree">(course?.kind ?? "course");
  const [access, setAccess] = useState<Access>(course?.access ?? "free");
  const c = course;
  return (
    <ActionForm action={saveCourseAction} className="space-y-6">
      <input type="hidden" name="id" value={c?.id ?? 0} />
      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Type"><Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as "course" | "degree")}><option value="course">Course (lessons)</option><option value="degree">Degree / programme (several courses, one certificate)</option></Select></Field>
        <Field label="Title"><Input name="title" defaultValue={c?.title} required /></Field>
        <Field label="One-line summary" className="sm:col-span-2"><Input name="summary" defaultValue={c?.summary ?? ""} maxLength={400} /></Field>
        <Field label="Goal / track"><Select name="track" defaultValue={c?.track ?? ""}><option value="">—</option>{tracks.map((t) => <option key={t.slug} value={t.slug}>{t.title}</option>)}</Select></Field>
        <Field label="Category label"><Input name="category" defaultValue={c?.category ?? ""} placeholder="Start a business" /></Field>
        <Field label="Level"><Select name="level" defaultValue={c?.level ?? "beginner"}><option>beginner</option><option>intermediate</option><option>advanced</option></Select></Field>
        <Field label="Language"><Input name="language" defaultValue={c?.language ?? "English"} /></Field>
      </section>

      <section className="space-y-4 rounded-2xl bg-mist p-4">
        <p className="font-semibold">Who can learn it &amp; what it costs</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {ACCESS_OPTIONS.map((o) => (
            <label key={o.value} className={`flex cursor-pointer gap-2 rounded-xl border p-3 text-[14px] ${access === o.value ? "border-brand bg-white" : "border-line bg-white/60"}`}>
              <input type="radio" name="access" value={o.value} checked={access === o.value} onChange={() => setAccess(o.value)} className="mt-1 accent-brand" />
              <span><span className="font-semibold">{o.label}</span><span className="block text-[12px] text-muted">{o.hint}</span></span>
            </label>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Price ₹ (0 = none)"><Input name="price" type="number" min={0} step="1" defaultValue={c?.price ?? 0} /></Field>
          <Field label="Compare-at price ₹"><Input name="compare_price" type="number" min={0} step="1" defaultValue={c?.compare_price ?? ""} /></Field>
          <Field label="Valid for (days, blank = lifetime)"><Input name="validity_days" type="number" min={1} defaultValue={c?.validity_days ?? ""} /></Field>
        </div>
        {access === "included_in_plan" && (
          <Field label="Included from plan"><Select name="min_plan" defaultValue={c?.min_plan ?? "ignite"}>{PLAN_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l} and above</option>)}</Select></Field>
        )}
        <div>
          <p className="mb-2 text-[13px] font-medium">{access === "members_only" ? "Member types who get it free" : "Member types who also get it free (optional)"}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {MEMBER_ROLES.map((r) => (
              <label key={r.role} className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="members_roles" value={r.role} defaultChecked={c?.members_roles.includes(r.role)} className={check} /> {r.label}</label>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl bg-mist p-4">
        <p className="font-semibold">Support while learning <span className="text-[12px] font-normal text-muted">— chats and calls reach staff team topic “course:&lt;slug&gt;” (Admin → Support)</span></p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Box name="ch_chat" label="Live chat" defaultChecked={c?.channels.chat} />
          <Box name="ch_voice" label="Voice call" defaultChecked={c?.channels.voice} />
          <Box name="ch_video" label="Video call" defaultChecked={c?.channels.video} />
          <Box name="ch_forum" label="Q&A forum" defaultChecked={c?.channels.forum} />
        </div>
        <Field label="Schedule / slots (shown to learners)"><Input name="support_schedule" defaultValue={c?.support_schedule ?? ""} placeholder="Live chat 10am–7pm · Video call every Saturday 5pm" /></Field>
      </section>

      <section className="space-y-3 rounded-2xl bg-mist p-4">
        <p className="font-semibold">Completion rules</p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Box name="sequential" label="Lessons unlock one after another" defaultChecked={c?.sequential} />
          <Box name="has_certificate" label="Issue a verified certificate" defaultChecked={c ? c.has_certificate : true} />
        </div>
        <Field label="Quiz pass mark %" className="max-w-40"><Input name="pass_mark" type="number" min={1} max={100} defaultValue={c?.pass_mark ?? 70} /></Field>
        <p className="text-[12px] text-muted">“Must watch the full video”, drip days, quizzes and assignments are set per lesson, below.</p>
      </section>

      {kind === "degree" && (
        <section className="rounded-2xl bg-mist p-4">
          <p className="mb-2 font-semibold">Courses in this degree</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {allCourses.map((m) => <label key={m.id} className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="members" value={m.id} defaultChecked={members.includes(m.id)} className={check} /> {m.title}</label>)}
          </div>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <AssetInput name="sample_video" label="Free sample video (auto-starts muted on the course page)" defaultValue={c?.sample_video} library={library} accept="video/mp4,video/webm,video/quicktime" listId="sv" />
        <AssetInput name="cover" label="Cover picture" defaultValue={c?.cover} library={images} accept="image/jpeg,image/png,image/webp" listId="cv" />
        <Field label="What you'll learn (one per line)" className="sm:col-span-2"><Textarea name="outcomes" defaultValue={c?.outcomes.join("\n")} rows={5} /></Field>
        <Field label="About (paragraphs)" className="sm:col-span-2"><Textarea name="body" defaultValue={c?.body ?? ""} rows={5} /></Field>
        <Field label="Who it's for"><Input name="audience" defaultValue={c?.audience ?? ""} /></Field>
        <Field label="Sort order"><Input name="sort_order" type="number" defaultValue={0} /></Field>
        <Field label="Instructor name"><Input name="instructor_name" defaultValue={c?.instructor_name ?? ""} /></Field>
        <Field label="Instructor title"><Input name="instructor_title" defaultValue={c?.instructor_title ?? ""} /></Field>
        <div className="sm:col-span-2"><AssetInput name="instructor_photo" label="Instructor photo" defaultValue={c?.instructor_photo} library={images} accept="image/jpeg,image/png,image/webp" listId="ip" /></div>
        <Field label="FAQs — one per line: Question | Answer" className="sm:col-span-2"><Textarea name="faqs" defaultValue={fmtFaqs(c?.faqs ?? [])} rows={4} /></Field>
        <Field label="Downloads — one per line: Title | /path-or-https-url" className="sm:col-span-2"><Textarea name="resources" defaultValue={fmtResources(c?.resources ?? [])} rows={3} /></Field>
      </section>

      <div className="flex flex-wrap items-center gap-6">
        <Box name="status" label="Published (visible on /learn)" defaultChecked={c ? c.status === 1 : true} />
        <Box name="is_featured" label="Featured on /learn" defaultChecked={c?.is_featured} />
        <SubmitButton>{c ? "Save course" : "Create course"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

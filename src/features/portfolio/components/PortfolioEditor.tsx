"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { shrinkAll } from "@/lib/imageShrink";
import { SubmitButton, useActionToast } from "@/features/engine/shared/client";
import { savePortfolioAction } from "../actions";
import type { PortfolioData } from "../types";

type ProjRow = PortfolioData["projects"][number] & { file?: File };
const csv = (a: string[]) => a.join(", ");
/** Comma list that keeps what you type (a trailing comma isn't eaten) and reports the parsed list. */
function CsvBox({ value, onChange, max, rows = 3, placeholder }: { value: string[]; onChange: (v: string[]) => void; max: number; rows?: number; placeholder?: string }) {
  const [text, setText] = useState(csv(value));
  return <Textarea rows={rows} className="min-h-0" value={text} placeholder={placeholder} onChange={(e) => { setText(e.target.value); onChange(e.target.value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, max)); }} />;
}
const Row = ({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) => (
  <div className="relative grid gap-3 rounded-2xl border border-line p-4 sm:grid-cols-2">
    {children}
    <button type="button" onClick={onRemove} aria-label="Remove" className="absolute right-3 top-3 text-sale"><Trash2 className="size-4" /></button>
  </div>
);

export function PortfolioEditor({ initial, kind: k0, published, slug }: { initial: PortfolioData; kind: "person" | "company"; published: boolean; slug: string | null }) {
  const [state, action] = useActionState(savePortfolioAction, undefined);
  useActionToast(state);
  const [d, setD] = useState<PortfolioData>(initial);
  const [projects, setProjects] = useState<ProjRow[]>(initial.projects);
  const [photo, setPhoto] = useState<File | null>(null);
  const [kind, setKind] = useState(k0);
  const set = <K extends keyof PortfolioData>(key: K, v: PortfolioData[K]) => setD((x) => ({ ...x, [key]: v }));
  const upd = <K extends "experience" | "education" | "links">(key: K, i: number, patch: Partial<PortfolioData[K][number]>) =>
    setD((x) => ({ ...x, [key]: x[key].map((r, j) => (j === i ? { ...r, ...patch } : r)) as PortfolioData[K] }));
  const rm = (key: "experience" | "education" | "links", i: number) => setD((x) => ({ ...x, [key]: x[key].filter((_, j) => j !== i) as never }));

  return (
    <form
      action={(fd) => {
        fd.set("data", JSON.stringify({ ...d, projects: projects.map(({ file: _f, ...p }) => p) }));
        if (photo) fd.set("photo_file", photo);
        projects.forEach((p, i) => { if (p.file) fd.set(`proj_img_${i}`, p.file); });
        return action(fd);
      }}
      className="space-y-8"
    >
      <FormError message={state?.ok === false ? state.error : null} />
      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="This page is for"><Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as "person" | "company")}><option value="person">Me (a person: portfolio and resume)</option><option value="company">My studio or company</option></Select></Field>
        <Field label={kind === "person" ? "Your name" : "Studio or company name"}><Input value={d.name} onChange={(e) => set("name", e.target.value)} required maxLength={80} /></Field>
        <Field label="One line about what you do" className="sm:col-span-2"><Input value={d.headline} onChange={(e) => set("headline", e.target.value)} maxLength={140} placeholder="Product designer who turns messy ideas into simple apps" /></Field>
        <Field label="About" className="sm:col-span-2"><Textarea value={d.about} onChange={(e) => set("about", e.target.value)} maxLength={2500} placeholder="Two or three short paragraphs: who you are, what you're good at, what you're looking for." /></Field>
        <Field label="City"><Input value={d.city} onChange={(e) => set("city", e.target.value)} placeholder="Pune, India" /></Field>
        <Field label="Open to" hint="Shown as a badge."><Input value={d.open_to} onChange={(e) => set("open_to", e.target.value)} placeholder="Freelance projects · Full-time roles" /></Field>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-[13px] font-medium">Photo or logo</p>
          <div className="flex items-center gap-3">
            <div className="size-20 overflow-hidden rounded-2xl border border-line bg-mist">{/* eslint-disable-next-line @next/next/no-img-element */}{(photo || d.photo) && <img src={photo ? URL.createObjectURL(photo) : d.photo} alt="" className="size-full object-cover" />}</div>
            <label className="cursor-pointer rounded-xl border border-line px-4 py-2 text-[13px] font-semibold hover:border-brand">Choose<input type="file" accept="image/png,image/jpeg,image/webp,image/heic" className="sr-only" onChange={async (e) => { const [f] = await shrinkAll(Array.from(e.target.files ?? []).slice(0, 1)); if (f) setPhoto(f); }} /></label>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <h3 className="font-display text-lg font-bold sm:col-span-2">Skills &amp; services</h3>
        <Field label="Skills" hint="Comma separated. Recruiters search these."><CsvBox value={d.skills} onChange={(v) => set("skills", v)} max={40} rows={3} /></Field>
        <Field label="Services you offer" hint="Optional. Comma separated."><CsvBox value={d.services} onChange={(v) => set("services", v)} max={12} rows={3} /></Field>
        <Field label="Languages" className="sm:col-span-2"><CsvBox value={d.languages} onChange={(v) => set("languages", v)} max={10} rows={1} placeholder="English, Hindi, Marathi" /></Field>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between"><h3 className="font-display text-lg font-bold">Work &amp; projects</h3>
          <button type="button" onClick={() => setProjects([...projects, { title: "", url: "", image: "", summary: "" }].slice(0, 12))} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand"><Plus className="size-4" />Add project</button></div>
        {projects.map((p, i) => (
          <Row key={i} onRemove={() => setProjects(projects.filter((_, j) => j !== i))}>
            <Field label="Title"><Input value={p.title} onChange={(e) => setProjects(projects.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} /></Field>
            <Field label="Link (optional)"><Input value={p.url} onChange={(e) => setProjects(projects.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="https://" /></Field>
            <Field label="What it was and what you did" className="sm:col-span-2"><Textarea className="min-h-16" value={p.summary} onChange={(e) => setProjects(projects.map((x, j) => (j === i ? { ...x, summary: e.target.value } : x)))} /></Field>
            <div className="flex items-center gap-3 sm:col-span-2">
              <div className="size-14 overflow-hidden rounded-xl bg-mist">{/* eslint-disable-next-line @next/next/no-img-element */}{(p.file || p.image) && <img src={p.file ? URL.createObjectURL(p.file) : p.image} alt="" className="size-full object-cover" />}</div>
              <label className="cursor-pointer rounded-xl border border-line px-3 py-1.5 text-[13px] font-semibold hover:border-brand">Project image<input type="file" accept="image/png,image/jpeg,image/webp,image/heic" className="sr-only" onChange={async (e) => { const [f] = await shrinkAll(Array.from(e.target.files ?? []).slice(0, 1)); if (f) setProjects(projects.map((x, j) => (j === i ? { ...x, file: f } : x))); }} /></label>
            </div>
          </Row>
        ))}
      </section>

      {kind === "person" && (
        <>
          <section className="space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-display text-lg font-bold">Experience</h3>
              <button type="button" onClick={() => set("experience", [...d.experience, { role: "", org: "", from: "", to: "", summary: "" }].slice(0, 12))} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand"><Plus className="size-4" />Add job</button></div>
            {d.experience.map((e, i) => (
              <Row key={i} onRemove={() => rm("experience", i)}>
                <Field label="Role"><Input value={e.role} onChange={(ev) => upd("experience", i, { role: ev.target.value })} /></Field>
                <Field label="Company"><Input value={e.org} onChange={(ev) => upd("experience", i, { org: ev.target.value })} /></Field>
                <Field label="From"><Input value={e.from} onChange={(ev) => upd("experience", i, { from: ev.target.value })} placeholder="Jun 2022" /></Field>
                <Field label="To"><Input value={e.to} onChange={(ev) => upd("experience", i, { to: ev.target.value })} placeholder="Present" /></Field>
                <Field label="What you did and achieved" className="sm:col-span-2"><Textarea className="min-h-16" value={e.summary} onChange={(ev) => upd("experience", i, { summary: ev.target.value })} placeholder="Led a 4-person team; cut checkout drop-off by 18%." /></Field>
              </Row>
            ))}
          </section>
          <section className="space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-display text-lg font-bold">Education</h3>
              <button type="button" onClick={() => set("education", [...d.education, { degree: "", school: "", year: "" }].slice(0, 8))} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand"><Plus className="size-4" />Add</button></div>
            {d.education.map((e, i) => (
              <Row key={i} onRemove={() => rm("education", i)}>
                <Field label="Degree or course"><Input value={e.degree} onChange={(ev) => upd("education", i, { degree: ev.target.value })} /></Field>
                <Field label="School"><Input value={e.school} onChange={(ev) => upd("education", i, { school: ev.target.value })} /></Field>
                <Field label="Year"><Input value={e.year} onChange={(ev) => upd("education", i, { year: ev.target.value })} /></Field>
              </Row>
            ))}
          </section>
        </>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between"><h3 className="font-display text-lg font-bold">Links</h3>
          <button type="button" onClick={() => set("links", [...d.links, { label: "", url: "" }].slice(0, 8))} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand"><Plus className="size-4" />Add link</button></div>
        {d.links.map((l, i) => (
          <Row key={i} onRemove={() => rm("links", i)}>
            <Field label="Name"><Input value={l.label} onChange={(e) => upd("links", i, { label: e.target.value })} placeholder="LinkedIn, GitHub, Behance…" /></Field>
            <Field label="Address"><Input value={l.url} onChange={(e) => upd("links", i, { url: e.target.value })} placeholder="https://" /></Field>
          </Row>
        ))}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <h3 className="font-display text-lg font-bold sm:col-span-2">Contact &amp; look</h3>
        <Field label="Email for your resume"><Input type="email" value={d.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="Phone for your resume"><Input value={d.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <label className="flex items-start gap-2 rounded-2xl bg-mist p-3 text-[14px] sm:col-span-2"><input type="checkbox" checked={d.show_contact} onChange={(e) => set("show_contact", e.target.checked)} className="mt-1 size-4 accent-brand" />
          <span>Show my email and phone on the public page and the resume. <span className="text-muted">Off by default: visitors then use a “Message me” form and you get their note in Enquiries.</span></span></label>
        <Field label="Colour"><input type="color" value={d.accent} onChange={(e) => set("accent", e.target.value)} className="h-11 w-full rounded-xl border border-line" /></Field>
        <Field label="Style"><Select value={d.theme} onChange={(e) => set("theme", e.target.value as PortfolioData["theme"])}><option value="light">Clean light</option><option value="warm">Warm paper</option><option value="dark">Dark</option></Select></Field>
      </section>

      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-mist p-4">
        <label className="flex items-center gap-2 text-[14px] font-semibold"><input type="checkbox" name="publish" defaultChecked={published} className="size-4 accent-brand" /> Publish (anyone with the link, and Google, can see it)</label>
        <SubmitButton>Save</SubmitButton>
        {slug && <a href={`/p/${slug}`} target="_blank" className="text-[13px] font-semibold text-brand">View page ↗</a>}
        {slug && <a href={`/p/${slug}/resume`} target="_blank" className="text-[13px] font-semibold text-brand">View resume ↗</a>}
      </div>
    </form>
  );
}

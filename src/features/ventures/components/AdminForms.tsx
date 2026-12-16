"use client";

import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import { createVentureAction, deleteAutoQuestionAction, deleteRouteAction, deleteVentureAction, saveAutoQuestionAction, saveCategoryAction, saveRouteAction, saveVentureAction, toggleVentureAction, updateBriefAction, updateRequestAction } from "../admin-actions";
import { createGuideAction, deleteGuideAction, deleteGuideAnswerAction, deleteGuideQuestionAction, publishGuideAction, restoreGuideVersionAction, saveGuideAction, saveGuideAnswerAction, saveGuideQuestionAction } from "../guide-actions";
import { BRIEF_STATUSES, PIPELINE } from "../lib";
import type { GA, GQ, GuideFull } from "../admin-queries";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const area = "w-full rounded-xl border border-line bg-white p-3 font-mono text-[12.5px] leading-relaxed outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const lab = "block text-[11px] font-medium uppercase tracking-wider text-faint";
type Opt = { value: string | number; label: string };

function L({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return <label className={cn(lab, className)}>{label}<span className="mt-1 block normal-case tracking-normal">{children}</span>{hint && <span className="mt-1 block text-[11.5px] normal-case tracking-normal text-muted">{hint}</span>}</label>;
}
const Sel = ({ name, value, options, empty }: { name: string; value?: string | number | null; options: Opt[]; empty?: string }) => (
  <select name={name} defaultValue={value ?? ""} className={input}>{empty !== undefined && <option value="">{empty}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
);

export function NewVentureForm() {
  return (
    <ActionForm action={createVentureAction} className="flex flex-wrap items-end gap-2">
      <L label="New idea" className="w-64"><input name="name" required minLength={3} placeholder="e.g. Autonomous tractor service" className={input} /></L>
      <L label="Tagline" className="w-72 max-w-full"><input name="tagline" className={input} /></L>
      <SubmitButton size="sm" variant="dark" className="h-9">Create draft</SubmitButton>
    </ActionForm>
  );
}

export function PublishToggle({ id, on }: { id: number; on: boolean }) {
  return (
    <ActionForm action={toggleVentureAction} className="inline"><input type="hidden" name="id" value={id} />{!on && <input type="hidden" name="on" value="1" />}<SubmitButton size="xs" variant={on ? "outline" : "ok"}>{on ? "Unpublish" : "Publish"}</SubmitButton></ActionForm>
  );
}

export type EditorText = { capabilities: string; roi: string; faqs: string; compliance: string; team: string; stages: string; infra: string; plans: string; media: string };
export function VentureEditor({ v, text, categories, types, sectors, canDelete }: {
  v: { id: number; slug: string; name: string; tagline: string | null; status: string; category_id: number | null; motif: string | null; hero_image: string | null; hero_video: string | null; hero_poster: string | null; replaces_slug: string | null; replaces_label: string | null; replaces_sector: string | null; timeline_text: string | null; story: string | null; problem: string | null; solution: string | null; tags: string | null; seo_title: string | null; seo_description: string | null; is_published: number; is_featured: number; sort_order: number };
  text: EditorText; categories: Opt[]; types: Opt[]; sectors: Opt[]; canDelete: boolean;
}) {
  return (
    <div className="space-y-4">
      <ActionForm action={saveVentureAction} className="space-y-5">
        <input type="hidden" name="id" value={v.id} />
        <Fs title="The basics">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <L label="Name"><input name="name" defaultValue={v.name} required className={input} /></L>
            <L label="Web address (/future/…)"><input name="slug" defaultValue={v.slug} className={input} /></L>
            <L label="Status (the honest label)"><Sel name="status" value={v.status} options={[{ value: "concept", label: "Concept" }, { value: "roadmap", label: "Roadmap" }, { value: "available", label: "Available to plan" }]} /></L>
            <L label="Category"><Sel name="category_id" value={v.category_id} options={categories} empty="No category" /></L>
            <L label="Picture style (generated art)"><Sel name="motif" value={v.motif ?? "grid"} options={["drone", "factory", "cold", "shelves", "ev", "ai", "headset", "farm", "kitchen", "print", "solar", "store", "grid"].map((m) => ({ value: m, label: m }))} /></L>
            <L label="Order on the page"><input name="sort_order" type="number" defaultValue={v.sort_order} className={input} /></L>
          </div>
          <L label="Tagline"><input name="tagline" defaultValue={v.tagline ?? ""} maxLength={255} className={input} /></L>
          <div className="flex flex-wrap gap-5 text-[13px]">
            <label className="flex items-center gap-2"><input type="checkbox" name="is_published" defaultChecked={!!v.is_published} /> Published (visible to visitors)</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="is_featured" defaultChecked={!!v.is_featured} /> Featured first</label>
          </div>
        </Fs>
        <Fs title="Story, problem, solution">
          <L label="Story"><textarea name="story" rows={4} defaultValue={v.story ?? ""} className={area} /></L>
          <div className="grid gap-3 sm:grid-cols-2"><L label="The problem"><textarea name="problem" rows={3} defaultValue={v.problem ?? ""} className={area} /></L><L label="How it works"><textarea name="solution" rows={3} defaultValue={v.solution ?? ""} className={area} /></L></div>
          <L label="Timeline (say it is an estimate)"><input name="timeline_text" defaultValue={v.timeline_text ?? ""} className={input} /></L>
        </Fs>
        <Fs title="Modernises which old business">
          <div className="grid gap-3 sm:grid-cols-3">
            <L label="Business type"><Sel name="replaces_slug" value={v.replaces_slug} options={types} empty="None" /></L>
            <L label="Shown as"><input name="replaces_label" defaultValue={v.replaces_label ?? ""} className={input} /></L>
            <L label="Sector (drives “for your business”)"><Sel name="replaces_sector" value={v.replaces_sector} options={sectors} empty="None" /></L>
          </div>
        </Fs>
        <Fs title="Workflow stages" hint="One stage per line:  Title | What happens | Who | With what | level (manual, assisted, automated, autonomous) | Duration">
          <textarea name="stages" rows={9} defaultValue={text.stages} className={area} />
        </Fs>
        <Fs title="Infrastructure and equipment" hint="One per line:  kind (equipment, software, space, utility, people) | Name | Detail | Quantity">
          <textarea name="infra" rows={9} defaultValue={text.infra} className={area} />
        </Fs>
        <Fs title="Plans (price bands stay private until a request is approved)" hint="One plan per line:  Name | Best for | Summary | Min price in LAKH | Max price in LAKH | Includes separated by ;">
          <textarea name="plans" rows={5} defaultValue={text.plans} className={area} />
        </Fs>
        <div className="grid gap-5 lg:grid-cols-2">
          <Fs title="Capability bands" hint="Label | Band. Never promise earnings."><textarea name="capabilities" rows={5} defaultValue={text.capabilities} className={area} /></Fs>
          <Fs title="Return explainer (no prices)" hint="Title | Explanation"><textarea name="roi" rows={5} defaultValue={text.roi} className={area} /></Fs>
          <Fs title="FAQs" hint="Question | Answer"><textarea name="faqs" rows={5} defaultValue={text.faqs} className={area} /></Fs>
          <Fs title="Team and skills" hint="Role | Skills"><textarea name="team" rows={5} defaultValue={text.team} className={area} /></Fs>
        </div>
        <Fs title="Licence and compliance notes" hint="One per line. Keep them hedged - “verify locally”.">
          <textarea name="compliance" rows={4} defaultValue={text.compliance} className={area} />
        </Fs>
        <Fs title="Pictures and videos" hint="kind (image, video, diagram) | file path (/media/… or https://…) | poster path | caption. Videos may be placeholders that point at existing /media/video files.">
          <textarea name="media" rows={4} defaultValue={text.media} className={area} />
          <div className="grid gap-3 sm:grid-cols-3"><L label="Hero image"><input name="hero_image" defaultValue={v.hero_image ?? ""} className={input} /></L><L label="Hero video"><input name="hero_video" defaultValue={v.hero_video ?? ""} className={input} /></L><L label="Hero poster"><input name="hero_poster" defaultValue={v.hero_poster ?? ""} className={input} /></L></div>
        </Fs>
        <Fs title="Search">
          <div className="grid gap-3 sm:grid-cols-3"><L label="Tags"><input name="tags" defaultValue={v.tags ?? ""} className={input} /></L><L label="Page title"><input name="seo_title" defaultValue={v.seo_title ?? ""} className={input} /></L><L label="Description"><input name="seo_description" defaultValue={v.seo_description ?? ""} maxLength={255} className={input} /></L></div>
        </Fs>
        <div className="sticky bottom-3 z-10 flex items-center gap-3 rounded-2xl border border-line bg-white/95 p-3 shadow-card backdrop-blur"><SubmitButton>Save everything</SubmitButton><a href={`/future/${v.slug}`} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-brand">Open public page</a></div>
      </ActionForm>
      {canDelete && (
        <ActionForm action={deleteVentureAction} className="rounded-2xl border border-sale/30 p-4"><input type="hidden" name="id" value={v.id} /><p className="mb-2 text-[13px] text-muted">Deleting removes the idea, its stages, plans and everyone&apos;s picks. Requests stay on record.</p><ConfirmButton confirmLabel="Really delete?">Delete this idea</ConfirmButton></ActionForm>
      )}
    </div>
  );
}
function Fs({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return <fieldset className="space-y-3 rounded-2xl border border-line bg-white p-4"><legend className="px-1 text-[13px] font-semibold">{title}</legend>{hint && <p className="-mt-1 text-[12px] text-muted">{hint}</p>}{children}</fieldset>;
}

export function RequestActions({ r, staff }: { r: { id: number; status: string; assignee_staff_id: number | null; pipeline: string }; staff: Opt[] }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      {r.status !== "approved" && <ActionForm action={updateRequestAction} className="inline"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="intent" value="approve" /><SubmitButton size="sm" variant="ok">Approve &amp; unlock prices</SubmitButton></ActionForm>}
      {r.status === "pending" && (
        <ActionForm action={updateRequestAction} className="flex items-end gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="intent" value="decline" /><input name="reason" placeholder="Reason (shown to them)" className={cn(input, "w-52")} /><SubmitButton size="sm" variant="outline">Decline</SubmitButton></ActionForm>
      )}
      {r.status !== "pending" && <ActionForm action={updateRequestAction} className="inline"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="intent" value="reopen" /><SubmitButton size="sm" variant="ghost">Reopen</SubmitButton></ActionForm>}
      <ActionForm action={updateRequestAction} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="intent" value="assign" />
        <L label="Specialist" className="w-40"><Sel name="staff" value={r.assignee_staff_id} options={staff.map((s) => ({ value: s.value, label: s.label }))} empty="Unassigned" /></L>
        <L label="Stage" className="w-32"><Sel name="pipeline" value={r.pipeline} options={PIPELINE.map((p) => ({ value: p, label: p }))} /></L>
        <SubmitButton size="sm" variant="outline">Save</SubmitButton></ActionForm>
    </div>
  );
}

export function BriefForm({ b, staff }: { b: { id: number; status: string; assignee_staff_id: number | null; staff_note: string | null }; staff: Opt[] }) {
  return (
    <ActionForm action={updateBriefAction} className="space-y-3">
      <input type="hidden" name="id" value={b.id} />
      <div className="grid gap-3 sm:grid-cols-2"><L label="Status"><Sel name="status" value={b.status} options={BRIEF_STATUSES.map((s) => ({ value: s, label: s }))} /></L><L label="Specialist"><Sel name="staff" value={b.assignee_staff_id} options={staff} empty="Unassigned" /></L></div>
      <L label="Notes for the team"><textarea name="note" rows={4} defaultValue={b.staff_note ?? ""} className={cn(area, "font-sans text-[13px]")} /></L>
      <SubmitButton>Save</SubmitButton>
    </ActionForm>
  );
}

export function CategoryForm({ c }: { c?: { id: number; slug: string; name: string; blurb: string | null; motif: string; sort_order: number; is_active: number } }) {
  return (
    <ActionForm action={saveCategoryAction} resetOnSuccess={!c} className="grid items-end gap-2 sm:grid-cols-[1fr_1.5fr_90px_70px_auto_auto]">
      <input type="hidden" name="id" value={c?.id ?? 0} /><input type="hidden" name="slug" value={c?.slug ?? ""} />
      <L label="Category"><input name="name" defaultValue={c?.name} required className={input} /></L>
      <L label="One line"><input name="blurb" defaultValue={c?.blurb ?? ""} className={input} /></L>
      <L label="Art"><input name="motif" defaultValue={c?.motif ?? "grid"} className={input} /></L>
      <L label="Order"><input name="sort_order" type="number" defaultValue={c?.sort_order ?? 0} className={input} /></L>
      <label className="flex h-9 items-center gap-1.5 text-[12px]"><input type="checkbox" name="is_active" defaultChecked={c ? !!c.is_active : true} /> On</label>
      <SubmitButton size="sm" variant={c ? "outline" : "dark"} className="h-9">{c ? "Save" : "Add"}</SubmitButton>
    </ActionForm>
  );
}

export function RouteForm({ r }: { r?: { id: number; name: string; team_key: string; team_label: string; sectors: string | null; min_score: number; pro_offer: number; note: string | null; sort_order: number; is_active: number } }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <ActionForm action={saveRouteAction} resetOnSuccess={!r} className="grid items-end gap-2 sm:grid-cols-6">
        <input type="hidden" name="id" value={r?.id ?? 0} /><input type="hidden" name="team_key" value={r?.team_key ?? ""} />
        <L label="Rule name" className="sm:col-span-2"><input name="name" defaultValue={r?.name} required className={input} /></L>
        <L label="Team" className="sm:col-span-2"><input name="team_label" defaultValue={r?.team_label} className={input} /></L>
        <L label="From score"><input name="min_score" type="number" min={0} max={100} defaultValue={r?.min_score ?? 0} className={input} /></L>
        <L label="Order"><input name="sort_order" type="number" defaultValue={r?.sort_order ?? 0} className={input} /></L>
        <L label="Sectors (comma list, blank = any)" className="sm:col-span-3"><input name="sectors" defaultValue={r?.sectors ?? ""} className={input} /></L>
        <L label="Note" className="sm:col-span-3"><input name="note" defaultValue={r?.note ?? ""} className={input} /></L>
        <label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" name="pro_offer" defaultChecked={!!r?.pro_offer} /> Also offer to professional partners</label>
        <label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" name="is_active" defaultChecked={r ? !!r.is_active : true} /> On</label>
        <SubmitButton size="sm" variant={r ? "outline" : "dark"} className="h-9">{r ? "Save" : "Add route"}</SubmitButton>
      </ActionForm>
      {r && <ActionForm action={deleteRouteAction} className="mt-1 inline"><input type="hidden" name="id" value={r.id} /><ConfirmButton>Remove</ConfirmButton></ActionForm>}
    </div>
  );
}

export function AutoQuestionForm({ q, sectors }: { q?: { id: number; sector: string; grp: string; q_key: string; label: string; help: string | null; type: string; options: string | null; show_if: string | null; sort_order: number; is_active: number }; sectors: Opt[] }) {
  return (
    <details className="rounded-xl border border-line bg-white" open={!q}>
      <summary className="cursor-pointer list-none px-3 py-2 text-[13px] font-semibold">{q ? <><span className="text-faint">{q.sector || "all businesses"} · {q.grp} ·</span> {q.label}{!q.is_active && <span className="ml-2 text-warn">(off)</span>}</> : "Add a question"}</summary>
      <div className="border-t border-line p-3">
        <ActionForm action={saveAutoQuestionAction} resetOnSuccess={!q} className="space-y-2">
          <input type="hidden" name="id" value={q?.id ?? 0} />
          <div className="grid gap-2 sm:grid-cols-4">
            <L label="Asked of"><Sel name="sector" value={q?.sector ?? ""} options={sectors} empty="Every business" /></L>
            <L label="Group"><Sel name="grp" value={q?.grp ?? "processes"} options={["processes", "pain", "volume", "systems", "goal"].map((g) => ({ value: g, label: g }))} /></L>
            <L label="Type"><Sel name="type" value={q?.type ?? "choice"} options={["choice", "multi", "text", "textarea", "number"].map((g) => ({ value: g, label: g }))} /></L>
            <L label="Key"><input name="q_key" defaultValue={q?.q_key} className={input} /></L>
          </div>
          <L label="Question"><input name="label" defaultValue={q?.label} required className={input} /></L>
          <div className="grid gap-2 sm:grid-cols-3"><L label="Help"><input name="help" defaultValue={q?.help ?? ""} className={input} /></L><L label="Show only if (key=value)"><input name="show_if" defaultValue={q?.show_if ?? ""} className={input} /></L><L label="Order"><input name="sort_order" type="number" defaultValue={q?.sort_order ?? 100} className={input} /></L></div>
          <L label="Options" hint="One per line:  value | Label | points | idea-slug,idea-slug  (points drive the score; slugs drive the “where to look first” list)"><textarea name="options" rows={4} defaultValue={q?.options ?? ""} className={area} /></L>
          <div className="flex items-center gap-3"><label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" name="is_active" defaultChecked={q ? !!q.is_active : true} /> On</label><SubmitButton size="sm" variant={q ? "outline" : "dark"}>{q ? "Save" : "Add question"}</SubmitButton></div>
        </ActionForm>
        {q && <ActionForm action={deleteAutoQuestionAction} className="mt-2"><input type="hidden" name="id" value={q.id} /><ConfirmButton>Remove question</ConfirmButton></ActionForm>}
      </div>
    </details>
  );
}

/* ── guide editor ── */
export function NewGuideForm() {
  return (
    <ActionForm action={createGuideAction} className="flex flex-wrap items-end gap-2">
      <L label="New guide" className="w-64"><input name="name" required minLength={3} placeholder="e.g. FSSAI licence" className={input} /></L>
      <L label="Group" className="w-40"><input name="category" placeholder="registrations" className={input} /></L>
      <SubmitButton size="sm" variant="dark" className="h-9">Create draft</SubmitButton>
    </ActionForm>
  );
}

export function GuideMeta({ g, esc, cats, ventures }: { g: GuideFull; esc: string; cats: Opt[]; ventures: Opt[] }) {
  return (
    <ActionForm action={saveGuideAction} className="space-y-3">
      <input type="hidden" name="id" value={g.id} />
      <div className="grid gap-3 sm:grid-cols-3">
        <L label="Name"><input name="name" defaultValue={g.name} required className={input} /></L>
        <L label="Short name (slug)"><input name="slug" defaultValue={g.slug} className={input} /></L>
        <L label="Group"><input name="category" defaultValue={g.category} className={input} /></L>
        <L label="Summary" className="sm:col-span-2"><input name="summary" defaultValue={g.summary ?? ""} className={input} /></L>
        <L label="Linked idea"><Sel name="venture_slug" value={g.venture_slug} options={ventures} empty="None" /></L>
        <L label="Search words" className="sm:col-span-3"><input name="keywords" defaultValue={g.keywords ?? ""} className={input} /></L>
        <L label="“Create enquiry” sends to"><Sel name="enquiry_category" value={g.enquiry_category} options={cats} empty="No enquiry button" /></L>
        <L label="CRM interest tag"><input name="lead_interest" defaultValue={g.lead_interest ?? ""} className={input} /></L>
        <L label="Escalate to (team name)"><input name="escalate_team" defaultValue={g.escalate_team ?? ""} className={input} /></L>
      </div>
      <L label="Opening script"><textarea name="intro_script" rows={3} defaultValue={g.intro_script ?? ""} className={cn(area, "font-sans text-[13px]")} /></L>
      <L label="Closing script"><textarea name="closing_script" rows={2} defaultValue={g.closing_script ?? ""} className={cn(area, "font-sans text-[13px]")} /></L>
      <L label="Escalation rules" hint="One per line:  question key | eq, in, gte, lte or contains | value | what to tell the agent"><textarea name="escalation" rows={3} defaultValue={esc} className={area} /></L>
      <div className="flex items-center gap-4"><label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="is_active" defaultChecked={!!g.is_active} /> Show to agents</label><SubmitButton>Save details</SubmitButton></div>
    </ActionForm>
  );
}

const QTYPES = ["text", "textarea", "choice", "multi", "number", "yesno", "phone", "email", "city"];
export function GuideQuestionForm({ guideId, q }: { guideId: number; q?: GQ }) {
  return (
    <details className="rounded-xl border border-line bg-white" open={!q}>
      <summary className="cursor-pointer list-none px-3 py-2 text-[13px] font-semibold">{q ? <><span className="text-faint">{q.sort_order} · {q.type} ·</span> {q.label}{q.required ? <span className="text-sale"> *</span> : ""}</> : "Add a question"}</summary>
      <div className="space-y-2 border-t border-line p-3">
        <ActionForm action={saveGuideQuestionAction} resetOnSuccess={!q} className="space-y-2">
          <input type="hidden" name="id" value={q?.id ?? 0} /><input type="hidden" name="guide_id" value={guideId} />
          <div className="grid gap-2 sm:grid-cols-4">
            <L label="What we capture" className="sm:col-span-2"><input name="label" defaultValue={q?.label} required className={input} /></L>
            <L label="Type"><Sel name="type" value={q?.type ?? "text"} options={QTYPES.map((t) => ({ value: t, label: t }))} /></L>
            <L label="Key"><input name="q_key" defaultValue={q?.q_key} className={input} /></L>
          </div>
          <L label="Words to say"><input name="say" defaultValue={q?.say ?? ""} className={input} /></L>
          <L label="Hint for the agent"><input name="help" defaultValue={q?.help ?? ""} className={input} /></L>
          <L label="Options (choice / multi)" hint="One per line:  value | Label"><textarea name="options" rows={3} defaultValue={q?.options ?? ""} className={area} /></L>
          <div className="grid gap-2 sm:grid-cols-4"><L label="Checks" ><input name="rule_text" defaultValue={q?.rule_text ?? ""} placeholder="min=1;max=100;pattern=^[0-9]{6}$" className={input} /></L><L label="Show only if"><input name="show_if" defaultValue={q?.show_if ?? ""} placeholder="key=value" className={input} /></L><L label="Order"><input name="sort_order" type="number" defaultValue={q?.sort_order ?? 100} className={input} /></L><label className="flex items-end gap-1.5 pb-2 text-[12px]"><input type="checkbox" name="required" defaultChecked={!!q?.required} /> Must-have</label></div>
          <SubmitButton size="sm" variant={q ? "outline" : "dark"}>{q ? "Save question" : "Add question"}</SubmitButton>
        </ActionForm>
        {q && <ActionForm action={deleteGuideQuestionAction}><input type="hidden" name="id" value={q.id} /><input type="hidden" name="guide_id" value={guideId} /><ConfirmButton>Remove</ConfirmButton></ActionForm>}
      </div>
    </details>
  );
}

export function GuideAnswerForm({ guideId, a }: { guideId: number; a?: GA }) {
  return (
    <details className="rounded-xl border border-line bg-white" open={!a}>
      <summary className="cursor-pointer list-none px-3 py-2 text-[13px] font-semibold">{a ? <><span className="text-faint">{a.kind} ·</span> {a.title}</> : "Add an answer, objection or warning"}</summary>
      <div className="space-y-2 border-t border-line p-3">
        <ActionForm action={saveGuideAnswerAction} resetOnSuccess={!a} className="space-y-2">
          <input type="hidden" name="id" value={a?.id ?? 0} /><input type="hidden" name="guide_id" value={guideId} />
          <div className="grid gap-2 sm:grid-cols-4"><L label="Kind"><Sel name="kind" value={a?.kind ?? "faq"} options={[{ value: "faq", label: "FAQ answer" }, { value: "objection", label: "Objection handling" }, { value: "snippet", label: "Say this" }, { value: "warning", label: "Careful / do not" }]} /></L><L label="Title (the question, or “If they say…”)" className="sm:col-span-2"><input name="title" defaultValue={a?.title} required className={input} /></L><L label="Order"><input name="sort_order" type="number" defaultValue={a?.sort_order ?? 100} className={input} /></L></div>
          <L label="Answer"><textarea name="body" rows={3} defaultValue={a?.body} required className={cn(area, "font-sans text-[13px]")} /></L>
          <L label="Search words"><input name="keywords" defaultValue={a?.keywords ?? ""} className={input} /></L>
          <SubmitButton size="sm" variant={a ? "outline" : "dark"}>{a ? "Save" : "Add"}</SubmitButton>
        </ActionForm>
        {a && <ActionForm action={deleteGuideAnswerAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="guide_id" value={guideId} /><ConfirmButton>Remove</ConfirmButton></ActionForm>}
      </div>
    </details>
  );
}

export function PublishGuideForm({ id }: { id: number }) {
  return (
    <ActionForm action={publishGuideAction} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={id} /><L label="What changed?" className="w-72 max-w-full"><input name="note" className={input} placeholder="e.g. Added objection about price" /></L><SubmitButton size="sm" variant="dark" className="h-9">Save as new version</SubmitButton></ActionForm>
  );
}
export function RestoreForm({ id, version }: { id: number; version: number }) {
  return <ActionForm action={restoreGuideVersionAction} className="inline"><input type="hidden" name="id" value={id} /><input type="hidden" name="version" value={version} /><ConfirmButton confirmLabel="Restore this version?">Restore</ConfirmButton></ActionForm>;
}
export function DeleteGuideForm({ id }: { id: number }) {
  return <ActionForm action={deleteGuideAction}><input type="hidden" name="id" value={id} /><ConfirmButton confirmLabel="Really delete the guide?">Delete this guide</ConfirmButton></ActionForm>;
}

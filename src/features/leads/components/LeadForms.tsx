"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Circle, Flame, Trash2, X } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import {
  addActivityAction, addTaskAction, assignLeadAction, bulkLeadsAction, deleteAssignRuleAction, deleteLeadAction, deleteScoreRuleAction, deleteViewAction, importLeadsAction, mergeLeadAction,
  moveLeadAction, rescoreAllAction, runSweepAction, saveAssignRuleAction, saveLeadAction, saveScoreRuleAction, saveSourceAction, saveStageAction, saveViewAction, syncNowAction, tagLeadAction, toggleTaskAction,
} from "../actions";
import { ACTIVITY_KINDS, ACTIVITY_LABEL, OP_LABEL, PRIORITIES, SCORE_FIELDS, type LeadRow, type Source, type Stage } from "../types";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const area = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "block text-[11px] font-medium uppercase tracking-wider text-faint";
type Staff = { id: number; name: string };

/* ── Add / edit ───────────────────────────────────────────────────────────────────────────── */
export function LeadForm({ lead, staff, sources }: { lead?: LeadRow; staff: Staff[]; sources: Source[] }) {
  const router = useRouter();
  const local = (v: string | null) => (v ? v.replace(" ", "T").slice(0, 16) : "");
  return (
    <ActionForm action={saveLeadAction} resetOnSuccess={!lead} onSuccess={() => router.refresh()} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {lead && <input type="hidden" name="id" value={lead.id} />}
      <label className={label}>Name<input name="name" required minLength={2} maxLength={120} defaultValue={lead?.name} className={cn(input, "mt-1")} /></label>
      <label className={label}>Phone<input name="phone" inputMode="tel" maxLength={30} defaultValue={lead?.phone ?? ""} className={cn(input, "mt-1")} /></label>
      <label className={label}>E-mail<input name="email" type="email" maxLength={160} defaultValue={lead?.email ?? ""} className={cn(input, "mt-1")} /></label>
      <label className={label}>Company<input name="company" maxLength={160} defaultValue={lead?.company ?? ""} className={cn(input, "mt-1")} /></label>
      <label className={label}>City<input name="city" maxLength={80} defaultValue={lead?.city ?? ""} className={cn(input, "mt-1")} /></label>
      <label className={label}>State<input name="state" maxLength={80} defaultValue={lead?.state ?? ""} className={cn(input, "mt-1")} /></label>
      <label className={label}>Interested in<input name="interest" maxLength={40} defaultValue={lead?.interest ?? ""} placeholder="seller, plan, franchise…" className={cn(input, "mt-1")} /></label>
      <label className={label}>Deal value (₹)<input name="value_estimate" inputMode="numeric" defaultValue={lead?.value_estimate ?? ""} className={cn(input, "mt-1")} /></label>
      {!lead && (
        <label className={label}>Where from
          <select name="source" defaultValue="manual" className={cn(input, "mt-1")}>{sources.filter((s) => s.is_active).map((s) => <option key={s.source_key} value={s.source_key}>{s.label}</option>)}</select>
        </label>
      )}
      {!lead && (
        <label className={label}>Owner
          <select name="owner" defaultValue="auto" className={cn(input, "mt-1")}><option value="auto">Pick by the rules</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
      )}
      <label className={label}>Priority
        <select name="priority" defaultValue={lead?.priority ?? 2} className={cn(input, "mt-1")}>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
      </label>
      <label className={label}>Follow up on<input name="next_followup_at" type="datetime-local" defaultValue={local(lead?.next_followup_at ?? null)} className={cn(input, "mt-1")} /></label>
      <label className={cn(label, "sm:col-span-2 lg:col-span-4")}>What they said or need<textarea name="message" rows={3} maxLength={5000} defaultValue={lead?.message ?? ""} className={cn(area, "mt-1")} /></label>
      <div className="sm:col-span-2 lg:col-span-4"><SubmitButton>{lead ? "Save changes" : "Add lead"}</SubmitButton></div>
    </ActionForm>
  );
}

/* ── Stage / owner ────────────────────────────────────────────────────────────────────────── */
export function StageForm({ id, stage, stages }: { id: number; stage: string; stages: Stage[] }) {
  const router = useRouter();
  const [to, setTo] = useState(stage);
  const kind = stages.find((s) => s.stage_key === to)?.kind;
  return (
    <ActionForm action={moveLeadAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <label className={label}>Stage
        <select name="stage" value={to} onChange={(e) => setTo(e.target.value)} className={cn(input, "mt-1 w-44")}>{stages.filter((s) => s.is_active).map((s) => <option key={s.stage_key} value={s.stage_key}>{s.label}</option>)}</select>
      </label>
      {kind === "lost" && <label className={cn(label, "min-w-48 flex-1")}>Why lost?<input name="reason" required maxLength={160} className={cn(input, "mt-1")} /></label>}
      {kind === "won" && <label className={cn(label, "w-36")}>Deal value (₹)<input name="won_value" inputMode="numeric" className={cn(input, "mt-1")} /></label>}
      <SubmitButton variant="dark" size="sm" className="h-9">Move</SubmitButton>
    </ActionForm>
  );
}

export function AssignForm({ id, owner, staff }: { id: number; owner: number | null; staff: Staff[] }) {
  const router = useRouter();
  return (
    <ActionForm action={assignLeadAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <label className={label}>Owner
        <select name="owner" defaultValue={owner ?? "none"} className={cn(input, "mt-1 w-48")}>
          <option value="none">Nobody</option>
          <option value="auto">Pick by the rules</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <SubmitButton variant="dark" size="sm" className="h-9">Assign</SubmitButton>
    </ActionForm>
  );
}

/* ── Activity, tags, follow-ups ───────────────────────────────────────────────────────────── */
export function ActivityForm({ id }: { id: number }) {
  const router = useRouter();
  return (
    <ActionForm action={addActivityAction} resetOnSuccess onSuccess={() => router.refresh()} className="grid gap-2 sm:grid-cols-[9rem_1fr]">
      <input type="hidden" name="id" value={id} />
      <select name="kind" aria-label="What happened" className={input} defaultValue="call">{ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{ACTIVITY_LABEL[k]}</option>)}</select>
      <input name="body" required minLength={2} maxLength={1000} placeholder="What was said or agreed?" className={input} />
      <details className="sm:col-span-2">
        <summary className="cursor-pointer text-[12px] font-semibold text-brand">Set the next follow-up</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <input name="follow_title" maxLength={200} placeholder="What to do next (e.g. send the quote)" className={input} />
          <input name="follow_at" type="datetime-local" aria-label="Follow-up time" className={input} />
        </div>
      </details>
      <div className="sm:col-span-2"><SubmitButton size="sm" variant="dark" className="h-9">Log it</SubmitButton></div>
    </ActionForm>
  );
}

export function TagBar({ id, tags }: { id: number; tags: string[] }) {
  const router = useRouter();
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {tags.length === 0 && <span className="text-[12px] text-faint">No tags yet</span>}
        {tags.map((t) => (
          <ActionForm key={t} action={tagLeadAction} onSuccess={() => router.refresh()} className="inline">
            <input type="hidden" name="id" value={id} /><input type="hidden" name="tag" value={t} /><input type="hidden" name="op" value="remove" />
            <button className="group inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1 text-[12px] font-medium text-muted hover:bg-sale/10 hover:text-sale" title="Remove tag">#{t}<X className="size-3 opacity-50 group-hover:opacity-100" /></button>
          </ActionForm>
        ))}
      </div>
      <ActionForm action={tagLeadAction} resetOnSuccess onSuccess={() => router.refresh()} className="mt-2 flex gap-2">
        <input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="add" />
        <input name="tag" maxLength={40} placeholder="Add a tag" aria-label="New tag" className={cn(input, "max-w-44")} />
        <SubmitButton size="sm" variant="outline" className="h-9">Add</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function TaskForm({ id, staff }: { id: number; staff: Staff[] }) {
  const router = useRouter();
  return (
    <ActionForm action={addTaskAction} resetOnSuccess onSuccess={() => router.refresh()} className="grid gap-2 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <input name="title" required minLength={2} maxLength={200} placeholder="e.g. Call back with pricing" className={cn(input, "sm:col-span-2")} />
      <input name="due_at" type="datetime-local" required aria-label="Due" className={input} />
      <select name="staff" aria-label="Who" className={input} defaultValue=""><option value="">Me</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <div className="sm:col-span-2"><SubmitButton size="sm" variant="dark" className="h-9">Add follow-up</SubmitButton></div>
    </ActionForm>
  );
}

export function TaskToggle({ id, done, title }: { id: number; done: boolean; title: string }) {
  const router = useRouter();
  return (
    <ActionForm action={toggleTaskAction} onSuccess={() => router.refresh()} className="inline-flex">
      <input type="hidden" name="id" value={id} />
      <button aria-label={done ? `Reopen ${title}` : `Mark ${title} done`} className={cn("grid size-6 place-items-center rounded-full border", done ? "border-ok bg-ok text-white" : "border-line text-transparent hover:border-ok hover:text-ok")}>{done ? <Check className="size-3.5" /> : <Circle className="size-3.5" />}</button>
    </ActionForm>
  );
}

/* ── Merge / delete ───────────────────────────────────────────────────────────────────────── */
export function MergeForm({ id, others }: { id: number; others: { id: number; name: string }[] }) {
  const router = useRouter();
  if (!others.length) return null;
  return (
    <ActionForm action={mergeLeadAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="dup" aria-label="Lead to merge in" className={cn(input, "w-56")} defaultValue={others[0]!.id}>{others.map((o) => <option key={o.id} value={o.id}>#{o.id} {o.name}</option>)}</select>
      <ConfirmButton confirmLabel="Merge into this lead">Merge into this lead</ConfirmButton>
    </ActionForm>
  );
}
export function DeleteLead({ id }: { id: number }) {
  const router = useRouter();
  return (
    <ActionForm action={deleteLeadAction} onSuccess={() => router.push("/admin/leads")}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Click again to delete"><Trash2 className="size-3.5" /> Delete lead</ConfirmButton>
    </ActionForm>
  );
}

/* ── List with bulk actions ───────────────────────────────────────────────────────────────── */
export function LeadList({ rows, stages, sources, staff, canEdit, canDelete }: { rows: LeadRow[]; stages: Stage[]; sources: Record<string, string>; staff: Staff[]; canEdit: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [op, setOp] = useState("stage");
  const [sel, setSel] = useState<number[]>([]);
  const st = new Map(stages.map((s) => [s.stage_key, s]));
  const all = rows.length > 0 && sel.length === rows.length;
  return (
    <ActionForm action={bulkLeadsAction} onSuccess={() => { setSel([]); router.refresh(); }}>
      {canEdit && (
        <div className={cn("mb-2 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2.5", sel.length === 0 && "opacity-70")}>
          <label className="flex items-center gap-2 pl-1 text-[12px] font-semibold text-muted">
            <input type="checkbox" checked={all} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} className="size-4 accent-brand" /> {sel.length ? `${sel.length} ticked` : "Tick leads"}
          </label>
          <select name="op" value={op} onChange={(e) => setOp(e.target.value)} className={cn(input, "w-36")} aria-label="Bulk action">
            <option value="stage">Move to stage</option><option value="assign">Give to</option><option value="tag">Add tag</option><option value="untag">Remove tag</option><option value="priority">Set priority</option>{canDelete && <option value="delete">Delete</option>}
          </select>
          {op === "stage" && <select name="arg" className={cn(input, "w-40")} aria-label="Stage">{stages.filter((s) => s.is_active).map((s) => <option key={s.stage_key} value={s.stage_key}>{s.label}</option>)}</select>}
          {op === "assign" && <select name="arg" className={cn(input, "w-44")} aria-label="Staff"><option value="auto">Pick by the rules</option><option value="none">Nobody</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          {(op === "tag" || op === "untag") && <input name="arg" placeholder="tag" maxLength={40} className={cn(input, "w-36")} aria-label="Tag" />}
          {op === "priority" && <select name="arg" className={cn(input, "w-32")} aria-label="Priority">{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>}
          {op === "delete" ? <ConfirmButton confirmLabel="Delete ticked leads"><Trash2 className="size-3.5" /> Delete</ConfirmButton> : <SubmitButton size="sm" variant="dark" className="h-9">Apply</SubmitButton>}
        </div>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
        {rows.map((l) => {
          const s = st.get(l.stage_key);
          const late = s?.kind === "open" && !l.first_response_at && l.sla_due_at && new Date(l.sla_due_at.replace(" ", "T")).getTime() < Date.now() && !l.dup_of;
          return (
            <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-[13px] hover:bg-mist/40">
              {canEdit && <input type="checkbox" name="ids" value={l.id} checked={sel.includes(l.id)} onChange={(e) => setSel(e.target.checked ? [...sel, l.id] : sel.filter((x) => x !== l.id))} aria-label={`Tick ${l.name}`} className="size-4 accent-brand" />}
              <div className="min-w-0 flex-1 basis-48">
                <Link href={`/admin/leads/${l.id}`} className="font-semibold text-ink hover:text-brand">{l.name}</Link>
                {l.dup_of && <span className="ml-1.5 rounded-full bg-mist px-1.5 py-0.5 text-[10.5px] font-semibold text-muted">repeat of #{l.dup_of}</span>}
                <p className="truncate text-[12px] text-muted">{[l.company, l.city, l.phone, l.email].filter(Boolean).join(" · ") || "No contact details"}</p>
                {l.message && <p className="line-clamp-1 text-[12px] text-faint">{l.message}</p>}
              </div>
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">{sources[l.source_key] ?? l.source_key}</span>
              <span className={cn("inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums", l.score >= 60 ? "bg-ok/10 text-ok" : l.score >= 30 ? "bg-warn/10 text-warn" : "bg-mist text-muted")}>{l.score >= 60 && <Flame className="size-3" />}{l.score}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ring-line"><span className="size-2 rounded-full" style={{ background: s?.color }} />{s?.label ?? l.stage_key}</span>
              {late && <span className="rounded-full bg-sale/10 px-2 py-0.5 text-[11px] font-semibold text-sale">Late</span>}
              <span className="w-24 truncate text-[12px] text-muted">{l.owner_name?.trim() || <em className="text-warn not-italic">no owner</em>}</span>
              <span className="w-20 text-right text-[12px] text-faint tabular-nums">{new Date(l.created_at.replace(" ", "T")).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
            </li>
          );
        })}
      </ul>
    </ActionForm>
  );
}

/* ── Import / views / sweep ───────────────────────────────────────────────────────────────── */
export function ImportForm() {
  const router = useRouter();
  return (
    <ActionForm action={importLeadsAction} resetOnSuccess onSuccess={() => router.refresh()} className="space-y-3">
      <p className="text-[13px] text-muted">First row = column names. Recognised: <b>name</b>, email, phone, company, city, state, source, interest, message, value, tags. Every row needs a name and an e-mail or phone. Repeats are tagged, not dropped.</p>
      <input type="file" name="file" accept=".csv,text/csv,text/plain" className="block w-full text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-white" />
      <textarea name="csv" rows={4} placeholder={"name,phone,email,city,source\nAsha Rao,98765 43210,asha@example.in,Pune,partner_form"} className={cn(area, "font-mono text-[12px]")} />
      <SubmitButton variant="dark">Import leads</SubmitButton>
    </ActionForm>
  );
}

export function SaveViewForm({ filters, tab }: { filters: Record<string, string>; tab: string }) {
  const router = useRouter();
  return (
    <ActionForm action={saveViewAction} resetOnSuccess onSuccess={() => router.refresh()} className="flex flex-wrap items-center gap-2">
      {Object.entries(filters).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input type="hidden" name="tab" value={tab} />
      <input name="name" required minLength={2} maxLength={80} placeholder="Name this view" aria-label="View name" className={cn(input, "w-44")} />
      <label className="flex items-center gap-1.5 text-[12px] text-muted"><input type="checkbox" name="shared" value="1" className="size-4 accent-brand" /> share with team</label>
      <SubmitButton size="sm" variant="outline" className="h-9">Save view</SubmitButton>
    </ActionForm>
  );
}
export function DeleteView({ id }: { id: number }) {
  const router = useRouter();
  return (
    <ActionForm action={deleteViewAction} onSuccess={() => router.refresh()} className="inline">
      <input type="hidden" name="id" value={id} />
      <button aria-label="Remove view" className="text-faint hover:text-sale"><X className="size-3.5" /></button>
    </ActionForm>
  );
}
export function SweepButtons() {
  const router = useRouter();
  return (
    <div className="flex flex-wrap gap-2">
      <ActionForm action={runSweepAction} onSuccess={() => router.refresh()}><SubmitButton size="sm" variant="outline" className="h-9">Check for new leads &amp; late replies</SubmitButton></ActionForm>
      <ActionForm action={syncNowAction} onSuccess={() => router.refresh()}><SubmitButton size="sm" variant="ghost" className="h-9">Pull in forms &amp; call-backs</SubmitButton></ActionForm>
    </div>
  );
}

/* ── Rules ────────────────────────────────────────────────────────────────────────────────── */
export function StageEditor({ s }: { s?: Stage }) {
  const router = useRouter();
  return (
    <ActionForm action={saveStageAction} resetOnSuccess={!s} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <label className={label}>Key<input name="stage_key" required readOnly={!!s} defaultValue={s?.stage_key} placeholder="demo_booked" pattern="[a-z0-9_]+" className={cn(input, "mt-1 w-32", s && "bg-mist")} /></label>
      <label className={label}>Name<input name="label" required defaultValue={s?.label} maxLength={60} className={cn(input, "mt-1 w-36")} /></label>
      <label className={label}>Type<select name="kind" defaultValue={s?.kind ?? "open"} className={cn(input, "mt-1 w-24")}><option value="open">Open</option><option value="won">Won</option><option value="lost">Lost</option></select></label>
      <label className={label}>Colour<input name="color" type="color" defaultValue={s?.color ?? "#1463ff"} className="mt-1 block h-9 w-12 rounded-xl border border-line bg-white p-1" /></label>
      <label className={label}>Order<input name="sort_order" type="number" defaultValue={s?.sort_order ?? 50} className={cn(input, "mt-1 w-20")} /></label>
      <label className={label}>Shown<select name="is_active" defaultValue={s?.is_active ?? 1} className={cn(input, "mt-1 w-20")}><option value="1">Yes</option><option value="0">No</option></select></label>
      <SubmitButton size="sm" variant={s ? "outline" : "dark"} className="h-9">{s ? "Save" : "Add stage"}</SubmitButton>
    </ActionForm>
  );
}

export function SourceEditor({ s, roles }: { s: Source; roles: { role_key: string; label: string }[] }) {
  const router = useRouter();
  return (
    <ActionForm action={saveSourceAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="source_key" value={s.source_key} />
      <label className={label}>Source<input name="label" defaultValue={s.label} className={cn(input, "mt-1 w-44")} /></label>
      <label className={label}>Reply within (min)<input name="sla_minutes" type="number" min={5} defaultValue={s.sla_minutes} className={cn(input, "mt-1 w-28")} /></label>
      <label className={label}>Worked by<select name="default_role_key" defaultValue={s.default_role_key ?? ""} className={cn(input, "mt-1 w-44")}><option value="">Anyone</option>{roles.map((r) => <option key={r.role_key} value={r.role_key}>{r.label}</option>)}</select></label>
      <label className={label}>Spend / month (₹)<input name="monthly_cost" inputMode="numeric" defaultValue={s.monthly_cost || ""} className={cn(input, "mt-1 w-28")} /></label>
      <label className={label}>On<select name="is_active" defaultValue={s.is_active} className={cn(input, "mt-1 w-20")}><option value="1">Yes</option><option value="0">No</option></select></label>
      <SubmitButton size="sm" variant="outline" className="h-9">Save</SubmitButton>
    </ActionForm>
  );
}

export type ScoreRuleRow = { id: number; label: string; field: string; op: string; value: string; points: number; is_active: number };
export function ScoreRuleForm({ r }: { r?: ScoreRuleRow }) {
  const router = useRouter();
  const [f, setF] = useState<string>(r?.field ?? "has_phone");
  const def = SCORE_FIELDS.find((x) => x.key === f) ?? SCORE_FIELDS[0];
  const [op, setOp] = useState(r?.op ?? def.ops[0]);
  const needsValue = !["yes", "no"].includes(op);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <ActionForm action={saveScoreRuleAction} resetOnSuccess={!r} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
        {r && <input type="hidden" name="id" value={r.id} />}
        <label className={label}>Rule<input name="label" required defaultValue={r?.label} maxLength={120} placeholder="e.g. Wants a franchise" className={cn(input, "mt-1 w-56")} /></label>
        <label className={label}>If<select name="field" value={f} onChange={(e) => { setF(e.target.value); setOp(SCORE_FIELDS.find((x) => x.key === e.target.value)?.ops[0] ?? "yes"); }} className={cn(input, "mt-1 w-44")}>{SCORE_FIELDS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
        <label className={label}>Is<select name="op" value={op} onChange={(e) => setOp(e.target.value)} className={cn(input, "mt-1 w-32")}>{def.ops.map((o) => <option key={o} value={o}>{OP_LABEL[o]}</option>)}</select></label>
        {needsValue ? <label className={label}>Value<input name="value" defaultValue={r?.value} placeholder={op === "in" ? "a, b, c" : ""} className={cn(input, "mt-1 w-40")} /></label> : <input type="hidden" name="value" value="" />}
        <label className={label}>Points<input name="points" type="number" min={-100} max={100} defaultValue={r?.points ?? 10} className={cn(input, "mt-1 w-20")} /></label>
        {r && <label className={label}>On<select name="is_active" defaultValue={r.is_active} className={cn(input, "mt-1 w-20")}><option value="1">Yes</option><option value="0">No</option></select></label>}
        <SubmitButton size="sm" variant={r ? "outline" : "dark"} className="h-9">{r ? "Save" : "Add rule"}</SubmitButton>
      </ActionForm>
      {r && (
        <ActionForm action={deleteScoreRuleAction} onSuccess={() => router.refresh()}><input type="hidden" name="id" value={r.id} /><ConfirmButton confirmLabel="Remove?"><Trash2 className="size-3.5" /></ConfirmButton></ActionForm>
      )}
    </div>
  );
}
export function RescoreButton() {
  const router = useRouter();
  return <ActionForm action={rescoreAllAction} onSuccess={() => router.refresh()}><SubmitButton size="sm" variant="outline" className="h-9">Re-score all open leads</SubmitButton></ActionForm>;
}

export type AssignRuleRow = { id: number; label: string; priority: number; match_source: string | null; match_interest: string | null; match_state: string | null; match_city: string | null; min_score: number | null; role_key: string | null; staff_id: number | null; is_active: number };
export function AssignRuleForm({ r, roles, staff }: { r?: AssignRuleRow; roles: { role_key: string; label: string }[]; staff: Staff[] }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <ActionForm action={saveAssignRuleAction} resetOnSuccess={!r} onSuccess={() => router.refresh()} className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {r && <input type="hidden" name="id" value={r.id} />}
        <label className={cn(label, "lg:col-span-2")}>Rule name<input name="label" required defaultValue={r?.label} maxLength={120} className={cn(input, "mt-1")} /></label>
        <label className={label}>Order (lowest first)<input name="priority" type="number" defaultValue={r?.priority ?? 100} className={cn(input, "mt-1")} /></label>
        <label className={label}>Min. score<input name="min_score" type="number" defaultValue={r?.min_score ?? ""} placeholder="any" className={cn(input, "mt-1")} /></label>
        <label className={label}>Sources<input name="match_source" defaultValue={r?.match_source ?? ""} placeholder="callback, chat (empty = any)" className={cn(input, "mt-1")} /></label>
        <label className={label}>Interests<input name="match_interest" defaultValue={r?.match_interest ?? ""} placeholder="seller, franchise" className={cn(input, "mt-1")} /></label>
        <label className={label}>States<input name="match_state" defaultValue={r?.match_state ?? ""} placeholder="maharashtra, goa" className={cn(input, "mt-1")} /></label>
        <label className={label}>Cities<input name="match_city" defaultValue={r?.match_city ?? ""} placeholder="pune, mumbai" className={cn(input, "mt-1")} /></label>
        <label className={label}>Give to staff with role<select name="role_key" defaultValue={r?.role_key ?? ""} className={cn(input, "mt-1")}><option value="">—</option>{roles.map((x) => <option key={x.role_key} value={x.role_key}>{x.label}</option>)}</select></label>
        <label className={label}>…or this person<select name="staff_id" defaultValue={r?.staff_id ?? ""} className={cn(input, "mt-1")}><option value="">—</option>{staff.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        {r && <label className={label}>On<select name="is_active" defaultValue={r.is_active} className={cn(input, "mt-1")}><option value="1">Yes</option><option value="0">No</option></select></label>}
        <div className="flex items-end"><SubmitButton size="sm" variant={r ? "outline" : "dark"} className="h-9">{r ? "Save rule" : "Add rule"}</SubmitButton></div>
      </ActionForm>
      {r && <ActionForm action={deleteAssignRuleAction} onSuccess={() => router.refresh()}><input type="hidden" name="id" value={r.id} /><ConfirmButton confirmLabel="Remove?"><Trash2 className="size-3.5" /> Remove</ConfirmButton></ActionForm>}
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Trash2 } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import {
  addItemAction, addNoteAction, addReminderAction, assignCaseAction, bulkCasesAction, createCaseAction, deleteChecklistItemAction, deleteFileAction, deleteReminderAction, deleteTemplateAction, itemStatusAction,
  runDocSweepAction, saveChecklistItemAction, saveTemplateAction, saveTypeAction, setCaseStatusAction, staffUploadAction, syncFilingsAction, updateCaseAction,
} from "../actions";
import { CASE_STATUSES, CATEGORIES, CATEGORY_LABEL, ESIGN_LABEL, ITEM_LABEL, ITEM_STATUSES, RECUR_LABEL, RECURRENCES, STATUS_LABEL, type CaseRow } from "../types";
import type { CheckItem, DocType, Template } from "../queries";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const area = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "block text-[11px] font-medium uppercase tracking-wider text-faint";
export type Opt = { value: string; label: string };
const hid = (n: string, v: string | number) => <input type="hidden" name={n} value={v} />;

/* ── Cases ────────────────────────────────────────────────────────────────────────────────── */
export function NewCaseForm({ types, assignees }: { types: { code: string; name: string }[]; assignees: Opt[] }) {
  const router = useRouter();
  return (
    <ActionForm action={createCaseAction} resetOnSuccess onSuccess={() => router.refresh()} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className={label}>Kind of filing<select name="type" className={cn(input, "mt-1")} required>{types.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></label>
      <label className={label}>For<select name="client_role" className={cn(input, "mt-1")}><option value="entrepreneur">A business (Engine)</option><option value="customer">A shopper</option></select></label>
      <label className={label}>Their ID number<input name="client_id" type="number" min={1} required className={cn(input, "mt-1")} placeholder="e.g. 7" /></label>
      <label className={label}>Title (optional)<input name="title" maxLength={160} className={cn(input, "mt-1")} placeholder="GST return — March" /></label>
      <label className={label}>Looked after by<select name="assignee" className={cn(input, "mt-1")} defaultValue="none"><option value="none">Nobody yet</option>{assignees.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select></label>
      <label className={label}>Priority<select name="priority" defaultValue="2" className={cn(input, "mt-1")}><option value="1">Low</option><option value="2">Normal</option><option value="3">High</option></select></label>
      <div className="sm:col-span-2 lg:col-span-3"><SubmitButton variant="dark">Open case</SubmitButton></div>
    </ActionForm>
  );
}

export function CaseList({ rows, assignees, canEdit }: { rows: CaseRow[]; assignees: Opt[]; canEdit: boolean }) {
  const router = useRouter();
  const [op, setOp] = useState("assign");
  const [sel, setSel] = useState<number[]>([]);
  const all = rows.length > 0 && sel.length === rows.length;
  return (
    <ActionForm action={bulkCasesAction} onSuccess={() => { setSel([]); router.refresh(); }}>
      {canEdit && (
        <div className={cn("mb-2 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2.5", sel.length === 0 && "opacity-70")}>
          <label className="flex items-center gap-2 pl-1 text-[12px] font-semibold text-muted">
            <input type="checkbox" checked={all} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} className="size-4 accent-brand" /> {sel.length ? `${sel.length} ticked` : "Tick cases"}
          </label>
          <select name="op" value={op} onChange={(e) => setOp(e.target.value)} className={cn(input, "w-36")} aria-label="Bulk action"><option value="assign">Give to</option><option value="status">Move to</option></select>
          {op === "assign" ? (
            <select name="assignee" className={cn(input, "w-48")} aria-label="Assignee"><option value="none">Nobody</option>{assignees.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select>
          ) : (
            <select name="status" className={cn(input, "w-44")} aria-label="Status">{CASE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
          )}
          <SubmitButton size="sm" variant="dark" className="h-9">Apply</SubmitButton>
        </div>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
        {rows.map((c) => {
          const late = ["review", "filing"].includes(c.status) && c.due_at && new Date(c.due_at.replace(" ", "T")).getTime() < Date.now();
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-[13px] hover:bg-mist/40">
              {canEdit && <input type="checkbox" name="ids" value={c.id} checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} aria-label={`Tick ${c.code}`} className="size-4 accent-brand" />}
              <div className="min-w-0 flex-1 basis-52">
                <Link href={`/admin/documents/cases/${c.id}`} className="font-semibold hover:text-brand"><span className="font-mono text-[12px] text-muted">{c.code}</span> · {c.title}</Link>
                <p className="truncate text-[12px] text-muted">{c.client_name ?? `${c.client_role} #${c.client_id}`} · {c.type_name}</p>
              </div>
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">{STATUS_LABEL[c.status] ?? c.status}</span>
              {Number(c.items_pending) > 0 && !["done", "cancelled"].includes(c.status) && <span className="rounded-full bg-warn/10 px-2 py-0.5 text-[11px] font-semibold text-warn">{c.items_pending} paper{Number(c.items_pending) > 1 ? "s" : ""} needed</span>}
              {late && <span className="rounded-full bg-sale/10 px-2 py-0.5 text-[11px] font-semibold text-sale">Late</span>}
              {c.priority === 3 && <span className="rounded-full bg-sale/10 px-2 py-0.5 text-[11px] font-semibold text-sale">High</span>}
              <span className="w-28 truncate text-[12px] text-muted">{c.assignee_name?.trim() || <em className="text-warn not-italic">unassigned</em>}</span>
              <span className="w-20 text-right text-[12px] text-faint tabular-nums">{c.due_at ? new Date(c.due_at.replace(" ", "T")).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—"}</span>
            </li>
          );
        })}
      </ul>
    </ActionForm>
  );
}

export function StatusForm({ id, status }: { id: number; status: string }) {
  const router = useRouter();
  return (
    <ActionForm action={setCaseStatusAction} resetOnSuccess onSuccess={() => router.refresh()} className="space-y-2">
      {hid("id", id)}
      <label className={label}>Status<select name="status" defaultValue={status} className={cn(input, "mt-1")}>{CASE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
      <label className={label}>Note for the client (optional)<input name="note" maxLength={300} className={cn(input, "mt-1")} placeholder="Filed today — certificate in 3 days" /></label>
      <label className="flex items-center gap-2 text-[12px] text-muted"><input type="checkbox" name="share" value="1" className="size-4 accent-brand" defaultChecked /> Show this note to the client</label>
      <SubmitButton size="sm" variant="dark">Update status</SubmitButton>
    </ActionForm>
  );
}
export function AssignForm({ id, value, assignees }: { id: number; value: string; assignees: Opt[] }) {
  const router = useRouter();
  return (
    <ActionForm action={assignCaseAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      {hid("id", id)}
      <label className={cn(label, "min-w-0 flex-1")}>Looked after by<select name="assignee" defaultValue={value} className={cn(input, "mt-1")}><option value="none">Nobody</option>{assignees.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select></label>
      <SubmitButton size="sm" variant="outline" className="h-9">Save</SubmitButton>
    </ActionForm>
  );
}
export function EditForm({ c }: { c: CaseRow }) {
  const router = useRouter();
  const d = (v: string | null) => (v ? String(v).slice(0, 10) : "");
  return (
    <ActionForm action={updateCaseAction} onSuccess={() => router.refresh()} className="grid gap-3 sm:grid-cols-2">
      {hid("id", c.id)}
      <label className={cn(label, "sm:col-span-2")}>Title<input name="title" defaultValue={c.title} maxLength={160} className={cn(input, "mt-1")} /></label>
      <label className={label}>Priority<select name="priority" defaultValue={c.priority} className={cn(input, "mt-1")}><option value="1">Low</option><option value="2">Normal</option><option value="3">High</option></select></label>
      <label className={label}>Target date<input type="date" name="due_at" defaultValue={d(c.due_at)} className={cn(input, "mt-1")} /></label>
      <label className={label}>Registration / ARN number<input name="reference_no" defaultValue={c.reference_no ?? ""} maxLength={100} className={cn(input, "mt-1")} /></label>
      <label className={label}>Renews on<input type="date" name="renewal_due_at" defaultValue={d(c.renewal_due_at)} className={cn(input, "mt-1")} /></label>
      <label className={label}>Fee (₹)<input name="fee" type="number" min={0} step="0.01" defaultValue={Number(c.fee)} className={cn(input, "mt-1")} /></label>
      <label className={label}>Fee status<select name="fee_status" defaultValue={c.fee_status} className={cn(input, "mt-1")}>{["none", "pending", "paid", "waived"].map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
      <label className={cn(label, "sm:col-span-2")}>E-signature<select name="esign_status" defaultValue={c.esign_status} className={cn(input, "mt-1")}>{Object.entries(ESIGN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <span className="mt-1 block text-[11px] normal-case tracking-normal text-faint">Recorded here only. No signing provider is connected yet.</span></label>
      <div className="sm:col-span-2"><SubmitButton size="sm" variant="dark">Save details</SubmitButton></div>
    </ActionForm>
  );
}

/* ── Checklist, files, notes, reminders ───────────────────────────────────────────────────── */
export function ItemControl({ itemId, status }: { itemId: number; status: string }) {
  const router = useRouter();
  return (
    <ActionForm action={itemStatusAction} onSuccess={() => router.refresh()} className="flex flex-wrap items-center gap-1.5">
      {hid("item", itemId)}
      <select name="status" defaultValue={status} aria-label="Paper status" className={cn(input, "h-8 w-32 text-[12px]")}>{ITEM_STATUSES.map((s) => <option key={s} value={s}>{ITEM_LABEL[s]}</option>)}</select>
      <input name="note" placeholder="Note (needed if it needs a fix)" maxLength={255} className={cn(input, "h-8 w-44 text-[12px]")} />
      <SubmitButton size="xs" variant="outline">Set</SubmitButton>
    </ActionForm>
  );
}
export function AddItemForm({ id }: { id: number }) {
  const router = useRouter();
  return (
    <ActionForm action={addItemAction} resetOnSuccess onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      {hid("id", id)}
      <label className={cn(label, "min-w-0 flex-1 basis-48")}>Ask for another paper<input name="label" maxLength={160} required className={cn(input, "mt-1")} placeholder="Latest electricity bill" /></label>
      <label className="flex h-9 items-center gap-1.5 text-[12px] text-muted"><input type="checkbox" name="required" value="1" defaultChecked className="size-4 accent-brand" /> Required</label>
      <SubmitButton size="sm" variant="outline" className="h-9">Add</SubmitButton>
    </ActionForm>
  );
}
export function StaffUploadForm({ id, items }: { id: number; items: { id: number; label: string }[] }) {
  const router = useRouter();
  return (
    <ActionForm action={staffUploadAction} resetOnSuccess onSuccess={() => router.refresh()} className="grid gap-2 sm:grid-cols-2">
      {hid("id", id)}
      <label className={label}>For<select name="item" className={cn(input, "mt-1")}><option value="">A general paper</option>{items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select></label>
      <label className={label}>File<input type="file" name="file" required className="mt-1 block w-full text-[12px] file:mr-2 file:rounded-full file:border-0 file:bg-ink file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-white" /></label>
      <label className="flex items-center gap-2 text-[12px] text-muted sm:col-span-2"><input type="checkbox" name="deliverable" value="1" className="size-4 accent-brand" /> This is the finished paper for the client (certificate, acknowledgement)</label>
      <div className="sm:col-span-2"><SubmitButton size="sm" variant="dark">Upload</SubmitButton></div>
    </ActionForm>
  );
}
export function DeleteFile({ file }: { file: number }) {
  const router = useRouter();
  return (
    <ActionForm action={deleteFileAction} onSuccess={() => router.refresh()} className="inline">
      {hid("file", file)}
      <ConfirmButton confirmLabel="Remove?"><Trash2 className="size-3.5" /></ConfirmButton>
    </ActionForm>
  );
}
export function NoteForm({ id }: { id: number }) {
  const router = useRouter();
  return (
    <ActionForm action={addNoteAction} resetOnSuccess onSuccess={() => router.refresh()} className="space-y-2">
      {hid("id", id)}
      <textarea name="body" rows={3} maxLength={4000} required placeholder="Write a note…" className={area} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-[12px] text-muted"><input type="checkbox" name="client_visible" value="1" className="size-4 accent-brand" /> Show to the client</label>
        <SubmitButton size="sm" variant="dark">Add note</SubmitButton>
      </div>
    </ActionForm>
  );
}
export function ReminderForm({ id }: { id: number }) {
  const router = useRouter();
  return (
    <ActionForm action={addReminderAction} resetOnSuccess onSuccess={() => router.refresh()} className="grid gap-2 sm:grid-cols-2">
      {hid("id", id)}
      <label className={label}>When<input type="datetime-local" name="remind_at" required className={cn(input, "mt-1")} /></label>
      <label className={label}>Kind<select name="kind" className={cn(input, "mt-1")}>{["followup", "due", "expiry", "renewal", "custom"].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
      <label className={cn(label, "sm:col-span-2")}>Message to the client<input name="message" maxLength={300} required className={cn(input, "mt-1")} placeholder="Your GST return is due on the 20th — please send the sales sheet." /></label>
      <div className="sm:col-span-2"><SubmitButton size="sm" variant="dark">Set reminder</SubmitButton></div>
    </ActionForm>
  );
}
export function DeleteReminder({ id }: { id: number }) {
  const router = useRouter();
  return (
    <ActionForm action={deleteReminderAction} onSuccess={() => router.refresh()} className="inline">
      {hid("reminder", id)}
      <ConfirmButton confirmLabel="Remove?"><Trash2 className="size-3.5" /></ConfirmButton>
    </ActionForm>
  );
}
export function CopyText({ text }: { text: string }) {
  const { toast } = useToast();
  return (
    <button type="button" onClick={() => navigator.clipboard?.writeText(text).then(() => toast({ kind: "success", title: "Copied" }), () => toast({ kind: "error", title: "Couldn't copy" }))} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[12px] font-semibold hover:border-ink">
      <Copy className="size-3.5" /> Copy
    </button>
  );
}

/* ── Types, checklist, templates ──────────────────────────────────────────────────────────── */
export function TypeForm({ t }: { t?: DocType }) {
  const router = useRouter();
  return (
    <ActionForm action={saveTypeAction} resetOnSuccess={!t} onSuccess={() => router.refresh()} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {t && hid("id", t.id)}
      {!t && <label className={label}>Short code<input name="code" required maxLength={30} className={cn(input, "mt-1 uppercase")} placeholder="GST_RETURN" /></label>}
      <label className={cn(label, "lg:col-span-2")}>Name<input name="name" defaultValue={t?.name} required maxLength={120} className={cn(input, "mt-1")} /></label>
      <label className={label}>Group<select name="category" defaultValue={t?.category ?? "registration"} className={cn(input, "mt-1")}>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></label>
      <label className={cn(label, "sm:col-span-2 lg:col-span-4")}>What it is (shown to the client)<input name="description" defaultValue={t?.description ?? ""} maxLength={500} className={cn(input, "mt-1")} /></label>
      <label className={label}>Service fee (₹)<input name="fee" type="number" min={0} step="0.01" defaultValue={t ? Number(t.fee) : 0} className={cn(input, "mt-1")} /></label>
      <label className={label}>Target days<input name="sla_days" type="number" min={1} max={365} defaultValue={t?.sla_days ?? 7} className={cn(input, "mt-1")} /></label>
      <label className={label}>Lapses after (months)<input name="renewal_months" type="number" min={0} defaultValue={t?.renewal_months ?? ""} className={cn(input, "mt-1")} placeholder="never" /></label>
      <label className={label}>Repeats<select name="recurrence" defaultValue={t?.recurrence ?? "none"} className={cn(input, "mt-1")}>{RECURRENCES.map((r) => <option key={r} value={r}>{RECUR_LABEL[r]}</option>)}</select></label>
      <label className={label}>Remind before (days)<input name="remind_days_before" type="number" min={1} max={365} defaultValue={t?.remind_days_before ?? 30} className={cn(input, "mt-1")} /></label>
      <label className={label}>Order<input name="sort_order" type="number" defaultValue={t?.sort_order ?? 0} className={cn(input, "mt-1")} /></label>
      <label className="flex h-9 items-center gap-2 self-end text-[13px]"><input type="checkbox" name="is_active" value="1" defaultChecked={t ? !!t.is_active : true} className="size-4 accent-brand" /> Offered to clients</label>
      <div className="flex items-end"><SubmitButton size="sm" variant="dark">{t ? "Save type" : "Add type"}</SubmitButton></div>
    </ActionForm>
  );
}
export function ChecklistForm({ typeId, item }: { typeId: number; item?: CheckItem }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <ActionForm action={saveChecklistItemAction} resetOnSuccess={!item} onSuccess={() => router.refresh()} className="flex min-w-0 flex-1 flex-wrap items-end gap-2">
        {item && hid("id", item.id)}{hid("type_id", typeId)}
        <label className={cn(label, "min-w-0 flex-1 basis-48")}>{item ? "Paper" : "Add a paper"}<input name="label" defaultValue={item?.label} required maxLength={160} className={cn(input, "mt-1")} /></label>
        <label className={cn(label, "min-w-0 flex-1 basis-40")}>Hint<input name="help" defaultValue={item?.help ?? ""} maxLength={255} className={cn(input, "mt-1")} /></label>
        <label className={label}>Kind<select name="kind" defaultValue={item?.kind ?? "upload"} className={cn(input, "mt-1 w-24")}><option value="upload">Upload</option><option value="info">Info</option></select></label>
        <label className={label}>Order<input name="sort_order" type="number" defaultValue={item?.sort_order ?? ""} className={cn(input, "mt-1 w-16")} /></label>
        <label className="flex h-9 items-center gap-1.5 text-[12px] text-muted"><input type="checkbox" name="required" value="1" defaultChecked={item ? !!item.required : true} className="size-4 accent-brand" /> Required</label>
        <SubmitButton size="sm" variant={item ? "outline" : "dark"} className="h-9">{item ? "Save" : "Add"}</SubmitButton>
      </ActionForm>
      {item && (
        <ActionForm action={deleteChecklistItemAction} onSuccess={() => router.refresh()}>
          {hid("id", item.id)}<ConfirmButton confirmLabel="Remove?"><Trash2 className="size-3.5" /></ConfirmButton>
        </ActionForm>
      )}
    </div>
  );
}
export function TemplateForm({ t, types }: { t?: Template; types: { id: number; name: string }[] }) {
  const router = useRouter();
  return (
    <div className="space-y-2">
      <ActionForm action={saveTemplateAction} resetOnSuccess={!t} onSuccess={() => router.refresh()} className="grid gap-3 sm:grid-cols-2">
        {t && hid("id", t.id)}
        <label className={label}>Title<input name="title" defaultValue={t?.title} required maxLength={160} className={cn(input, "mt-1")} /></label>
        <label className={label}>Group<input name="category" defaultValue={t?.category ?? "general"} maxLength={30} className={cn(input, "mt-1")} /></label>
        <label className={label}>Goes with<select name="type_id" defaultValue={t?.type_id ?? ""} className={cn(input, "mt-1")}><option value="">Any filing</option>{types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className={label}>Order<input name="sort_order" type="number" defaultValue={t?.sort_order ?? 0} className={cn(input, "mt-1")} /></label>
        <label className={cn(label, "sm:col-span-2")}>One line about it<input name="description" defaultValue={t?.description ?? ""} maxLength={300} className={cn(input, "mt-1")} /></label>
        <label className={cn(label, "sm:col-span-2")}>Text <span className="normal-case tracking-normal text-faint">— placeholders: {"{{client_name}} {{business}} {{date}} {{case_code}} {{type}}"}</span>
          <textarea name="body" defaultValue={t?.body ?? ""} rows={t ? 8 : 5} className={cn(area, "mt-1 font-mono text-[12px]")} /></label>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="is_active" value="1" defaultChecked={t ? !!t.is_active : true} className="size-4 accent-brand" /> In use</label>
        <div className="flex items-center gap-2"><SubmitButton size="sm" variant="dark">{t ? "Save template" : "Add template"}</SubmitButton></div>
      </ActionForm>
      {t && <TemplateDelete id={t.id} />}
    </div>
  );
}
function TemplateDelete({ id }: { id: number }) {
  const router = useRouter();
  return (
    <ActionForm action={deleteTemplateAction} onSuccess={() => router.refresh()} className="inline">
      {hid("id", id)}<ConfirmButton confirmLabel="Delete template?"><Trash2 className="size-3.5" /> Delete</ConfirmButton>
    </ActionForm>
  );
}
export function SweepButtons() {
  const router = useRouter();
  return (
    <div className="flex flex-wrap gap-2">
      <ActionForm action={runDocSweepAction} onSuccess={() => router.refresh()}><SubmitButton size="sm" variant="outline">Run reminders now</SubmitButton></ActionForm>
      <ActionForm action={syncFilingsAction} onSuccess={() => router.refresh()}><SubmitButton size="sm" variant="outline">Bring in new filings</SubmitButton></ActionForm>
    </div>
  );
}

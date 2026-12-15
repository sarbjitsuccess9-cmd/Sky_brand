"use client";

import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { filterInput } from "@/features/admin/components/AdminUI";
import { deleteStarterAction, saveLimitsAction, saveStarterAction, toggleDesignerAction, toggleFontAction } from "./actions";

export function SwitchForm({ on, canEdit }: { on: boolean; canEdit: boolean }) {
  return (
    <ActionForm action={toggleDesignerAction}>
      <input type="hidden" name="enabled" value={on ? "0" : "1"} />
      <SubmitButton variant={on ? "outline" : "primary"} size="sm" >{canEdit ? (on ? "Turn off for everyone" : "Turn on for everyone") : "View only"}</SubmitButton>
    </ActionForm>
  );
}

export function FontToggle({ fontKey, active, canEdit }: { fontKey: string; active: boolean; canEdit: boolean }) {
  return (
    <ActionForm action={toggleFontAction}>
      <input type="hidden" name="font_key" value={fontKey} />
      <input type="hidden" name="active" value={active ? "0" : "1"} />
      {canEdit && <SubmitButton variant={active ? "outline" : "primary"} size="xs">{active ? "Hide" : "Show"}</SubmitButton>}
    </ActionForm>
  );
}

const LIMIT_FIELDS = [
  ["max_templates", "Designs"],
  ["max_pages", "Pages / design"],
  ["max_assets", "Library files"],
  ["max_upload_mb", "Upload MB (max 10)"],
  ["max_pdf_pages", "PDF pages to open"],
  ["max_bulk_rows", "Bulk copies"],
] as const;

export function LimitRow({ row, canEdit }: { row: { tier: string; label: string; max_templates: number; max_pages: number; max_assets: number; max_upload_mb: number; max_pdf_pages: number; max_bulk_rows: number }; canEdit: boolean }) {
  return (
    <ActionForm action={saveLimitsAction} className="flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-white p-3">
      <input type="hidden" name="tier" value={row.tier} />
      <div className="w-24 shrink-0 pb-2 text-[13px] font-semibold">{row.label}</div>
      {LIMIT_FIELDS.map(([k, label]) => (
        <label key={k} className="block w-[104px]">
          <span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wide text-faint">{label}</span>
          <input name={k} type="number" min={1} defaultValue={row[k]} disabled={!canEdit} className={`${filterInput} w-full rounded-lg`} />
        </label>
      ))}
      {canEdit && <SubmitButton size="sm">Save</SubmitButton>}
    </ActionForm>
  );
}

export function StarterRow({ s, canEdit, canDelete }: { s: { id: number; title: string; category: string; description: string | null; sort_order: number; active: number }; canEdit: boolean; canDelete: boolean }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <ActionForm action={saveStarterAction} className="flex flex-1 flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={s.id} />
        <label className="block min-w-[150px] flex-1"><span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wide text-faint">Name</span><input name="title" defaultValue={s.title} disabled={!canEdit} className={`${filterInput} w-full rounded-lg`} /></label>
        <label className="block w-28"><span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wide text-faint">Category</span><input name="category" defaultValue={s.category} disabled={!canEdit} className={`${filterInput} w-full rounded-lg`} /></label>
        <label className="block min-w-[150px] flex-[2]"><span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wide text-faint">Short description</span><input name="description" defaultValue={s.description ?? ""} disabled={!canEdit} className={`${filterInput} w-full rounded-lg`} /></label>
        <label className="block w-16"><span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wide text-faint">Order</span><input name="sort_order" type="number" defaultValue={s.sort_order} disabled={!canEdit} className={`${filterInput} w-full rounded-lg`} /></label>
        <label className="flex h-9 items-center gap-1.5 text-[13px] font-medium"><input type="checkbox" name="active" value="1" defaultChecked={!!s.active} disabled={!canEdit} className="size-4 accent-[#1463ff]" /> Show to users</label>
        {canEdit && <SubmitButton size="sm">Save</SubmitButton>}
      </ActionForm>
      {canDelete && (
        <ActionForm action={deleteStarterAction}>
          <input type="hidden" name="id" value={s.id} />
          <ConfirmButton confirmLabel="Sure?" className="h-8 rounded-full bg-sale/10 px-3 text-[12px] font-semibold text-sale hover:bg-sale hover:text-white">Delete</ConfirmButton>
        </ActionForm>
      )}
    </div>
  );
}

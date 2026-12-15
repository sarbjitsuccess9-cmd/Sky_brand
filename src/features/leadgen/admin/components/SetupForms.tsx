"use client";

import { useEffect, useState } from "react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { clearMemberSettingAction, deleteSetAction, memberSettingAction, pinSetAction, searchMembersAction, updateCapAction } from "../actions";
import { humanize } from "../types";

const inp = "h-9 rounded-full border border-line bg-white px-3.5 text-[13px] outline-none focus:border-brand";

export function CapForm({ capKey, label, perDay, canEdit }: { capKey: string; label: string; perDay: number; canEdit: boolean }) {
  return (
    <ActionForm action={updateCapAction} className="flex items-center gap-2">
      <input type="hidden" name="cap_key" value={capKey} />
      <span className="w-32 text-[13px] font-semibold">{label}</span>
      <input name="per_day" type="number" min={0} max={500} defaultValue={perDay} disabled={!canEdit} className={`${inp} w-24`} aria-label={`${label} leads per day`} />
      <span className="text-[12px] text-muted">a day</span>
      {canEdit && <SubmitButton size="sm" variant="outline">Save</SubmitButton>}
    </ActionForm>
  );
}

export function MemberSettingForm() {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ key: string; name: string; business: string | null; plan: string }[]>([]);
  const [pick, setPick] = useState<{ key: string; name: string } | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) return void setFound([]);
    const t = setTimeout(() => void searchMembersAction(q).then(setFound), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <ActionForm action={memberSettingAction} resetOnSuccess onSuccess={() => { setPick(null); setQ(""); }} className="space-y-2">
      <input type="hidden" name="member" value={pick?.key ?? ""} />
      {pick ? (
        <p className="text-[13px]"><b>{pick.name}</b> <button type="button" onClick={() => setPick(null)} className="ml-2 text-[12px] text-brand">change</button></p>
      ) : (
        <div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a member by name, business, e-mail or id…" className={`${inp} w-full`} aria-label="Find a member" />
          {found.length > 0 && (
            <ul className="mt-1 divide-y divide-line overflow-hidden rounded-xl border border-line">
              {found.map((f) => (
                <li key={f.key}><button type="button" onClick={() => { setPick({ key: f.key, name: f.name }); setFound([]); }} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] hover:bg-mist"><span className="truncate"><b>{f.name}</b>{f.business ? ` · ${f.business}` : ""}</span><span className="text-[11px] text-muted">{humanize(f.plan)}</span></button></li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input name="cap_override" type="number" min={0} max={500} placeholder="Own daily limit" className={`${inp} w-36`} aria-label="Daily limit override" />
        <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="paused" className="size-4" /> Pause Sky leads</label>
        <input name="note" maxLength={190} placeholder="Why (optional)" className={`${inp} min-w-0 flex-1 basis-40`} />
        <SubmitButton size="md" variant="dark">Save</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ClearSetting({ role, id }: { role: string; id: number }) {
  return <ActionForm action={clearMemberSettingAction}><input type="hidden" name="role" value={role} /><input type="hidden" name="id" value={id} /><ConfirmButton confirmLabel="Remove?">Reset</ConfirmButton></ActionForm>;
}

export function SetRowActions({ id, pinned, canDelete }: { id: number; pinned: boolean; canDelete: boolean }) {
  return (
    <div className="flex items-center gap-1">
      <ActionForm action={pinSetAction}><input type="hidden" name="id" value={id} /><SubmitButton size="xs" variant="ghost">{pinned ? "Unpin" : "Pin"}</SubmitButton></ActionForm>
      {canDelete && <ActionForm action={deleteSetAction}><input type="hidden" name="id" value={id} /><ConfirmButton confirmLabel="Delete set?">Delete</ConfirmButton></ActionForm>}
    </div>
  );
}

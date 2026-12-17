"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { Input, Select } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { ActionForm, ConfirmButton, SubmitButton } from "../../components/ActionForm";
import type { ActionResult } from "../../types";
import { deleteLoginTypeAction, deletePanelAction, deleteTeamAction, deleteTemplateAction, createRoleFromTemplateAction, inviteWithRoleAction, saveLoginTypeAction, saveRoleMetaAction, savePanelAction, saveTeamAction, saveTemplateFromRoleAction, setScopeAction } from "../actions";

type Opt = { value: string | number; label: string };
export type ModuleGroup = { group: string; modules: { key: string; label: string }[] };
const lbl = "mb-1 block text-[12px] font-semibold text-muted";

/* ── template card ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
export function UseTemplateForm({ templateId, defaultName }: { templateId: number; defaultName: string }) {
  return (
    <ActionForm action={createRoleFromTemplateAction} className="mt-3 flex flex-wrap items-center gap-2">
      <input type="hidden" name="template_id" value={templateId} />
      <Input name="name" defaultValue={defaultName} maxLength={80} aria-label="Role name" className="h-9 min-w-40 flex-1 rounded-full text-[13px]" />
      <SubmitButton>Create this role</SubmitButton>
    </ActionForm>
  );
}
export function DeleteTemplateForm({ templateId }: { templateId: number }) {
  return <ActionForm action={deleteTemplateAction}><input type="hidden" name="template_id" value={templateId} /><ConfirmButton>Delete template</ConfirmButton></ActionForm>;
}
export function SaveAsTemplateForm({ roleId, name }: { roleId: number; name: string }) {
  return (
    <ActionForm action={saveTemplateFromRoleAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="role_id" value={roleId} />
      <Input name="name" defaultValue={`${name} (template)`} maxLength={80} aria-label="Template name" className="h-9 min-w-48 flex-1 rounded-full text-[13px]" />
      <SubmitButton variant="outline">Save as template</SubmitButton>
    </ActionForm>
  );
}

/* ── role: landing, scope, panel ───────────────────────────────────────────────────────────────────────────────────────── */
export function RoleMetaForm({ roleId, landing, scope, panelId, landings, panels }: { roleId: number; landing: string | null; scope: string; panelId: number | null; landings: { href: string; label: string }[]; panels: { id: number; label: string }[] }) {
  return (
    <ActionForm action={saveRoleMetaAction} className="grid gap-4 sm:grid-cols-3">
      <input type="hidden" name="role_id" value={roleId} />
      <div><label className={lbl} htmlFor="rm-land">Landing page after sign-in</label>
        <Select id="rm-land" name="landing_route" defaultValue={landing ?? ""}><option value="">Default (overview, or My desk)</option>{landings.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</Select>
        <p className="mt-1 text-[11.5px] text-muted">Used when the role has no dashboard access.</p></div>
      <div><label className={lbl} htmlFor="rm-scope">Works within</label>
        <Select id="rm-scope" name="scope_kind" defaultValue={scope}><option value="none">Everything (no limit)</option><option value="office">One office</option><option value="city">One city</option><option value="team">One team</option></Select>
        <p className="mt-1 text-[11.5px] text-muted">Each person is given their office, city or team when invited. Hiring honours it today.</p></div>
      <div><label className={lbl} htmlFor="rm-panel">Panel (limits the menu)</label>
        <Select id="rm-panel" name="panel_id" defaultValue={panelId ?? ""}><option value="">No panel: everything the role allows</option>{panels.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select></div>
      <div className="sm:col-span-3"><SubmitButton>Save</SubmitButton></div>
    </ActionForm>
  );
}

/* ── panel editor ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
export function PanelEditor({ panel, groups }: { panel?: { id: number; label: string; description: string | null; modules: string[]; is_active: number; roles: number }; groups: ModuleGroup[] }) {
  const [picked, setPicked] = useState<string[]>(panel?.modules ?? []);
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  return (
    <div className="space-y-3">
      <ActionForm action={savePanelAction} className="space-y-4" resetOnSuccess={!panel}>
        {panel && <input type="hidden" name="id" value={panel.id} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className={lbl}>Panel name</label><Input name="label" required maxLength={80} defaultValue={panel?.label ?? ""} placeholder="Warehouse floor" /></div>
          <div><label className={lbl}>What it is for</label><Input name="description" maxLength={300} defaultValue={panel?.description ?? ""} /></div>
        </div>
        <div className="space-y-3">
          {groups.map((g) => (
            <fieldset key={g.group} className="rounded-xl border border-line p-3">
              <legend className="px-1 text-[11px] font-semibold uppercase tracking-wider text-faint">{g.group}</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {g.modules.map((m) => (
                  <label key={m.key} className={cn("flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-mist", picked.includes(m.key) && "bg-brand-50")}>
                    <input type="checkbox" name="modules" value={m.key} checked={picked.includes(m.key)} onChange={() => toggle(m.key)} className="size-4 accent-brand" /> {m.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        {panel && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="is_active" defaultChecked={!!panel.is_active} className="size-4 accent-brand" /> Panel is switched on</label>}
        <div className="flex flex-wrap items-center gap-3"><SubmitButton>{panel ? "Save panel" : "Create panel"}</SubmitButton><span className="text-[12.5px] text-muted">{picked.length} module{picked.length === 1 ? "" : "s"} in the menu. People still need permission for each one.</span></div>
      </ActionForm>
      {panel && <ActionForm action={deletePanelAction}><input type="hidden" name="id" value={panel.id} /><ConfirmButton>Delete panel</ConfirmButton></ActionForm>}
    </div>
  );
}

/* ── login type editor ─────────────────────────────────────────────────────────────────────────────────────────────────── */
export function LoginTypeEditor({ lt, roles, panels, landings }: { lt?: { id: number; slug: string; label: string; tagline: string | null; landing_route: string; panel_id: number | null; is_active: number; role_ids: number[] }; roles: { id: number; name: string }[]; panels: { id: number; label: string }[]; landings: { href: string; label: string }[] }) {
  return (
    <div className="space-y-3">
      <ActionForm action={saveLoginTypeAction} className="space-y-4" resetOnSuccess={!lt}>
        {lt && <input type="hidden" name="id" value={lt.id} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className={lbl}>Name on the sign-in page</label><Input name="label" required maxLength={80} defaultValue={lt?.label ?? ""} placeholder="HR sign in" /></div>
          <div><label className={lbl}>Web address</label><div className="flex items-center gap-1.5"><span className="text-[13px] text-muted">/staff/</span><Input name="slug" maxLength={40} defaultValue={lt?.slug ?? ""} placeholder="hr" /></div></div>
        </div>
        <div><label className={lbl}>Line under the title</label><Input name="tagline" maxLength={200} defaultValue={lt?.tagline ?? ""} placeholder="For the Sky HR team" /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className={lbl}>Landing page</label><Select name="landing_route" defaultValue={lt?.landing_route ?? "/admin"}>{landings.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</Select></div>
          <div><label className={lbl}>Visible modules (panel)</label><Select name="panel_id" defaultValue={lt?.panel_id ?? ""}><option value="">Whatever the role allows</option>{panels.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select></div>
        </div>
        <fieldset className="rounded-xl border border-line p-3"><legend className="px-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Who can sign in here</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">{roles.map((r) => <label key={r.id} className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="role_ids" value={r.id} defaultChecked={lt?.role_ids.includes(r.id)} className="size-4 accent-brand" /> {r.name}</label>)}</div></fieldset>
        {lt && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="is_active" defaultChecked={!!lt.is_active} className="size-4 accent-brand" /> Door is open</label>}
        <SubmitButton>{lt ? "Save login type" : "Create login type"}</SubmitButton>
      </ActionForm>
      {lt && <div className="flex flex-wrap items-center gap-3"><Link href={`/staff/${lt.slug}`} target="_blank" className="text-[13px] font-semibold text-brand">Open /staff/{lt.slug}</Link><ActionForm action={deleteLoginTypeAction}><input type="hidden" name="id" value={lt.id} /><ConfirmButton>Delete</ConfirmButton></ActionForm></div>}
    </div>
  );
}

/* ── people: invite, scope, teams ──────────────────────────────────────────────────────────────────────────────────────── */
type RoleOpt = { id: number; name: string; scope_kind: string };
export function InviteForm({ roles, offices, teams }: { roles: RoleOpt[]; offices: Opt[]; teams: Opt[] }) {
  const { toast } = useToast();
  const [roleId, setRoleId] = useState<number>(roles[0]?.id ?? 0);
  const [copied, setCopied] = useState(false);
  const [state, action, pending] = useActionState(async (p: (ActionResult & { link?: string }) | undefined, fd: FormData) => {
    const r = (await inviteWithRoleAction(p, fd)) as ActionResult & { link?: string };
    if (r) toast({ kind: r.ok ? "success" : "error", title: r.message });
    return r;
  }, undefined);
  const kind = roles.find((r) => r.id === roleId)?.scope_kind ?? "none";
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={lbl}>Full name</label><Input name="name" required maxLength={120} /></div>
        <div><label className={lbl}>Work e-mail</label><Input name="email" type="email" required maxLength={160} /></div>
        <div><label className={lbl}>Mobile (optional)</label><Input name="mobile" maxLength={20} /></div>
        <div><label className={lbl}>Role</label><Select name="role_id" value={roleId} onChange={(e) => setRoleId(Number(e.target.value))}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></div>
        {kind === "office" && <div><label className={lbl}>Office</label><Select name="scope_value" required defaultValue="">{[{ value: "", label: "Choose an office" }, ...offices].map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>}
        {kind === "team" && <div><label className={lbl}>Team</label><Select name="scope_value" required defaultValue="">{[{ value: "", label: "Choose a team" }, ...teams].map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>}
        {kind === "city" && <div><label className={lbl}>City</label><Input name="scope_value" required maxLength={80} placeholder="Pune" /></div>}
      </div>
      <button disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-[13px] font-semibold text-white disabled:opacity-60">{pending && <Loader2 className="size-3.5 animate-spin" />} Create and send invite</button>
      {state?.ok && state.link && (
        <div className="rounded-xl bg-mist p-3 text-[13px]">
          <p className="font-semibold">Set-password link (works once, 7 days)</p>
          <div className="mt-1.5 flex gap-2"><input readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 text-[12px]" aria-label="Invite link" />
            <button type="button" onClick={() => { navigator.clipboard?.writeText(state.link!).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => undefined); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3 text-[12px] font-semibold text-white">{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy"}</button></div>
        </div>
      )}
    </form>
  );
}

export function ScopeForm({ uid, kind, value, offices, teams }: { uid: number; kind: "office" | "city" | "team"; value: string; offices: Opt[]; teams: Opt[] }) {
  return (
    <ActionForm action={setScopeAction} className="flex items-center gap-1.5">
      <input type="hidden" name="uid" value={uid} /><input type="hidden" name="scope_kind" value={kind} />
      {kind === "city" ? <Input name="scope_value" defaultValue={value} placeholder="City" className="h-8 w-32 rounded-full text-[12px]" /> : (
        <Select name="scope_value" defaultValue={value} className="h-8 w-36 rounded-full py-0 text-[12px]"><option value="">No {kind}</option>{(kind === "office" ? offices : teams).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
      )}
      <SubmitButton size="sm" variant="outline">Set</SubmitButton>
    </ActionForm>
  );
}
export function TeamForm() {
  return (
    <ActionForm action={saveTeamAction} className="flex flex-wrap items-center gap-2" resetOnSuccess>
      <Input name="name" required maxLength={80} placeholder="Team name, e.g. Pune HR" className="h-9 w-64 rounded-full text-[13px]" /><SubmitButton>Add team</SubmitButton>
    </ActionForm>
  );
}
export function DeleteTeamForm({ id }: { id: number }) {
  return <ActionForm action={deleteTeamAction}><input type="hidden" name="id" value={id} /><ConfirmButton>Delete</ConfirmButton></ActionForm>;
}

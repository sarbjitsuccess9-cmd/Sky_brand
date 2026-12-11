import Link from "next/link";
import { Clock, MapPin, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { aiStatus } from "@/features/automation/ai"; // AU: AI draft for a request (draft only)
import { SuggestReply } from "@/features/automation/components/SuggestReply";
import { deleteOptionAction, assignRoleAction, reassignRequestAction, removeAssignmentAction, requestNoteAction, requestStatusAction, saveOptionAction, saveRoleAction } from "./actions";
import {
  listAllOptions, listAssignments, listRequests, listRoles, requestCounts, requestEvents, roleReports, staffReports, staffUsers,
} from "./queries";

const input = "h-9 rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-brand";
const when = (d: string | null) => (d ? formatDate(d, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
const mins = (m: number | null) => (m == null ? "—" : m < 90 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`);
const TONE = { requested: "warn", assigned: "brand", in_progress: "brand", done: "ok", cancelled: "muted" } as const;
const DAYS = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["7", "Sun"]] as const;

const DaysPicker = ({ value }: { value: string }) => (
  <span className="flex flex-wrap gap-2 text-[12px]">
    {DAYS.map(([n, l]) => (
      <label key={n} className="flex items-center gap-1"><input type="checkbox" name="days" value={n} defaultChecked={value.split(",").includes(n)} className="size-3.5 accent-brand" /> {l}</label>
    ))}
  </span>
);

/* ── Requests ─────────────────────────────────────────────────────────────────────── */
export async function RequestsTab({ status, role, t, href, meId }: { status?: string; role?: string; t?: number; href: (q: Record<string, string | undefined>) => string; meId: number }) {
  const [rows, counts, staff, roles] = await Promise.all([listRequests({ status: status ?? "open", role }), requestCounts(), staffUsers(), listRoles()]);
  const open = t ? rows.find((r) => r.id === t) : null;
  const events = open ? await requestEvents(open.id) : [];
  const ai = open ? await aiStatus().catch(() => ({ on: false, reason: "AI is unavailable." })) : null;
  const chips: [string, string, number | null][] = [["open", "Open", counts.open], ["unassigned", "Unassigned", counts.unassigned], ["breached", "SLA breached", counts.breached], ["done", "Done", null], ["cancelled", "Cancelled", null]];
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {chips.map(([k, l, n]) => (
          <Link key={k} href={href({ status: k, t: undefined })} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold ring-1", (status ?? "open") === k ? "bg-brand-50 text-brand ring-brand/30" : "bg-white ring-line")}>
            {l}{n ? <span className={cn("ml-1.5 rounded-full px-1.5", k === "breached" || k === "unassigned" ? "bg-sale text-white" : "bg-mist")}>{n}</span> : null}
          </Link>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Link href={href({ role: undefined, t: undefined })} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold ring-1", !role ? "bg-ink text-white ring-ink" : "bg-white ring-line")}>All roles</Link>
        {roles.map((r) => (
          <Link key={r.role_key} href={href({ role: r.role_key, t: undefined })} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold ring-1", role === r.role_key ? "bg-ink text-white ring-ink" : "bg-white ring-line")}>{r.label}</Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <Panel bodyClass="p-0">
          {rows.length === 0 ? <p className="p-8 text-center text-[13px] text-muted">Nothing here. 🎉</p> : (
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={href({ t: String(r.id) })} className={cn("block p-3.5 hover:bg-mist", r.id === t && "bg-brand-50")}>
                    <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
                      {r.label ?? r.topic} <Badge tone={TONE[r.status]}>{r.status.replace("_", " ")}</Badge>
                      {r.breached ? <Badge tone="sale">SLA</Badge> : null}{r.overloaded ? <Badge tone="warn">over capacity</Badge> : null}
                    </p>
                    <p className="text-[12.5px] text-muted">{r.name}{r.requester_role ? ` · ${r.requester_role}` : " · guest"} · role {r.role_key} · {r.staff_name ? `with ${r.staff_name}` : "unassigned"}</p>
                    <p className="flex flex-wrap gap-x-3 text-[11.5px] text-faint">
                      <span className="inline-flex items-center gap-1"><Clock className="size-3" /> due {when(r.due_at)}</span>
                      {r.mode === "in_person" && <span className="inline-flex items-center gap-1"><MapPin className="size-3" /> {r.city}</span>}
                      {r.preferred_at && <span>slot {when(r.preferred_at)}</span>}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {open ? (
          <Panel title={`#${open.id} · ${open.label ?? open.topic}`}>
            <p className="text-[13px]">{open.name} {open.phone && <a href={`tel:${open.phone}`} className="font-semibold text-brand">{open.phone}</a>} {open.email && <span className="text-muted">· {open.email}</span>}</p>
            {open.details && (
              <dl className="mt-2 space-y-1 rounded-xl bg-mist p-3 text-[12.5px]">
                {Object.entries(JSON.parse(open.details) as Record<string, string>).map(([k, v]) => (
                  <div key={k}><dt className="inline font-semibold">{k.replace(/_/g, " ")}: </dt><dd className="inline whitespace-pre-wrap">{String(v)}</dd></div>
                ))}
              </dl>
            )}
            <div className="mt-3"><SuggestReply kind="request" refId={open.id} off={ai && !ai.on ? ai.reason : null} label="Suggest a first response" /></div>
            <ActionForm action={reassignRequestAction} className="mt-3 flex gap-1.5">
              <input type="hidden" name="id" value={open.id} />
              <select name="to" defaultValue="auto" className={cn(input, "min-w-0 flex-1")}>
                <option value="auto">Auto — best available for role {open.role_key}</option>
                {staff.map((s) => <option key={s.id} value={`staff:${s.id}`}>{s.name}{s.id === meId ? " (me)" : ""}</option>)}
              </select>
              <SubmitButton size="xs" variant="outline">{open.assigned_staff ? "Reassign" : "Assign"}</SubmitButton>
            </ActionForm>
            <ActionForm action={requestStatusAction} className="mt-2 flex flex-wrap gap-1.5">
              <input type="hidden" name="id" value={open.id} />
              <select name="status" defaultValue={open.status === "requested" ? "assigned" : open.status} className={input}>
                {["assigned", "in_progress", "done", "cancelled"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
              </select>
              <input name="note" placeholder="Closing note" className={cn(input, "min-w-0 flex-1")} />
              <SubmitButton size="xs" variant="dark">Update</SubmitButton>
            </ActionForm>
            <ActionForm action={requestNoteAction} className="mt-2 flex gap-1.5">
              <input type="hidden" name="id" value={open.id} />
              <input name="note" placeholder="Internal note" className={cn(input, "min-w-0 flex-1")} />
              <SubmitButton size="xs" variant="ghost">Add note</SubmitButton>
            </ActionForm>
            <ol className="mt-3 space-y-1 border-t border-line pt-3 text-[12px] text-muted">
              {events.map((e, i) => <li key={i}><span className="font-semibold text-ink">{e.kind}</span>{e.staff ? ` · ${e.staff}` : ""}{e.detail ? ` — ${e.detail}` : ""} <span className="text-faint">{when(e.created_at)}</span></li>)}
            </ol>
          </Panel>
        ) : <Panel><p className="py-10 text-center text-[13px] text-muted">Pick a request to assign, update or add notes.</p></Panel>}
      </div>
    </div>
  );
}

/* ── Staff roles ──────────────────────────────────────────────────────────────────── */
export async function RolesTab() {
  const [roles, rows, staff] = await Promise.all([listRoles(), listAssignments(), staffUsers()]);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Roles — what staff can be">
        <ul className="space-y-2">
          {roles.map((r) => (
            <li key={r.role_key}>
              <ActionForm action={saveRoleAction} className="grid grid-cols-[110px_1fr_56px_auto_auto] items-center gap-1.5">
                <input type="hidden" name="role_key" value={r.role_key} />
                <code className="truncate text-[11.5px]" title={r.role_key}>{r.role_key}</code>
                <input name="label" defaultValue={r.label} className={input} /><input name="sort_order" type="number" defaultValue={r.sort_order} className={input} />
                <label className="flex items-center gap-1 text-[12px]"><input type="checkbox" name="is_active" defaultChecked={r.is_active === 1} className="size-3.5 accent-brand" /> on</label>
                <SubmitButton size="xs" variant="outline">Save</SubmitButton>
                <input name="description" defaultValue={r.description ?? ""} placeholder="What this role handles" className={cn(input, "col-span-5")} />
              </ActionForm>
            </li>
          ))}
        </ul>
        <ActionForm action={saveRoleAction} className="mt-3 grid grid-cols-[130px_1fr_auto] gap-1.5 border-t border-line pt-3">
          <input name="role_key" placeholder="new_role_key" className={input} /><input name="label" placeholder="Label" className={input} /><SubmitButton size="xs" variant="dark">Add role</SubmitButton>
          <input type="hidden" name="is_active" value="1" />
        </ActionForm>
      </Panel>
      <Panel title="Who holds which role">
        <ActionForm action={assignRoleAction} className="mb-4 space-y-2 rounded-2xl border border-line p-3 text-[12.5px]">
          <div className="flex flex-wrap gap-1.5">
            <select name="staff_id" className={input} defaultValue="">{[<option key="" value="" disabled>Staff…</option>, ...staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)]}</select>
            <select name="role_key" className={input} defaultValue="">{[<option key="" value="" disabled>Role…</option>, ...roles.map((r) => <option key={r.role_key} value={r.role_key}>{r.label}</option>)]}</select>
            <label className="flex items-center gap-1">max open <input name="max_open" type="number" min={1} max={50} defaultValue={5} className={cn(input, "w-16")} /></label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <input name="cities" placeholder="cities served (pune, mumbai)" className={cn(input, "min-w-0 flex-1")} /><input name="states" placeholder="states" className={cn(input, "w-32")} /><input name="languages" placeholder="languages" className={cn(input, "w-32")} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1">hours <input name="hours_start" type="number" min={0} max={24} placeholder="9" className={cn(input, "w-14")} />–<input name="hours_end" type="number" min={0} max={24} placeholder="21" className={cn(input, "w-14")} /></label>
            <DaysPicker value="1,2,3,4,5,6,7" />
            <label className="flex items-center gap-1"><input type="checkbox" name="online_ok" defaultChecked className="size-3.5 accent-brand" /> online ok</label>
            <input type="hidden" name="is_active" value="1" />
            <SubmitButton size="xs" variant="dark">Assign role</SubmitButton>
          </div>
        </ActionForm>
        {rows.length === 0 ? <p className="text-[13px] text-muted">Nobody holds a role yet — requests will wait in the queue until someone does.</p> : (
          <ul className="divide-y divide-line text-[13px]">
            {rows.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="font-semibold">{a.staff_name || `Staff #${a.staff_id}`}</span>
                <Badge tone={a.is_active ? "brand" : "muted"}>{a.role_key}</Badge>
                <span className="tabular-nums text-muted">{a.open_count}/{a.max_open} open</span>
                <span className="text-[12px] text-faint">{a.cities ? `📍 ${a.cities}` : "no city"}{a.online_ok ? " · online" : " · in-person only"}{a.hours_start != null ? ` · ${a.hours_start}–${a.hours_end}h` : ""}{a.languages ? ` · ${a.languages}` : ""}</span>
                <ActionForm action={removeAssignmentAction} className="ml-auto"><input type="hidden" name="id" value={a.id} /><SubmitButton size="xs" variant="ghost"><Trash2 className="size-3.5" /></SubmitButton></ActionForm>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/* ── Contact options ──────────────────────────────────────────────────────────────── */
export async function OptionsTab() {
  const [opts, roles] = await Promise.all([listAllOptions(), listRoles()]);
  const form = (o?: (typeof opts)[number]) => (
    <ActionForm action={saveOptionAction} className="grid gap-1.5 text-[12.5px] md:grid-cols-6">
      <input name="option_key" defaultValue={o?.option_key} readOnly={Boolean(o)} placeholder="option_key" className={cn(input, "md:col-span-1", o && "bg-mist")} />
      <input name="label" defaultValue={o?.label} placeholder="Label" className={cn(input, "md:col-span-2")} />
      <select name="kind" defaultValue={o?.kind ?? "request_form"} className={input}>{["chat", "callback", "voice_call", "video_call", "meeting", "request_form", "email"].map((k) => <option key={k}>{k}</option>)}</select>
      <input name="topic" defaultValue={o?.topic} placeholder="topic (documentation, mlm…)" className={input} />
      <input name="roles" defaultValue={o?.roles} list="role-keys" placeholder="staff role(s)" className={input} />
      <input name="blurb" defaultValue={o?.blurb ?? ""} placeholder="One-line description" className={cn(input, "md:col-span-3")} />
      <input name="audience" defaultValue={o?.audience ?? "member"} placeholder="any | member | entrepreneur,vendor…" className={cn(input, "md:col-span-2")} />
      <select name="min_plan" defaultValue={o?.min_plan ?? ""} className={input}>{["", "spark", "ignite", "ascend", "summit", "titan", "empire"].map((k) => <option key={k} value={k}>{k ? `plan ≥ ${k}` : "any plan"}</option>)}</select>
      <input name="hours_start" type="number" min={0} max={24} defaultValue={o?.hours_start ?? ""} placeholder="opens (h)" className={input} />
      <input name="hours_end" type="number" min={0} max={24} defaultValue={o?.hours_end ?? ""} placeholder="closes (h)" className={input} />
      <input name="sla_minutes" type="number" defaultValue={o?.sla_minutes ?? 1440} placeholder="SLA min" className={input} />
      <input name="icon" defaultValue={o?.icon ?? ""} placeholder="icon (FileText)" className={input} />
      <input name="contact_value" defaultValue={o?.contact_value ?? ""} placeholder="phone / email (voice, email)" className={cn(input, "md:col-span-2")} />
      <input name="sort_order" type="number" defaultValue={o?.sort_order ?? 200} className={input} />
      <textarea name="fields" defaultValue={o?.fields ? JSON.stringify(JSON.parse(o.fields), null, 1) : ""} placeholder='fields JSON for forms/meetings: [{"key":"notes","label":"Notes","type":"textarea"}]' rows={o ? 2 : 3} className="rounded-lg border border-line px-2.5 py-1.5 font-mono text-[11.5px] md:col-span-6" />
      <span className="flex flex-wrap items-center gap-3 md:col-span-6"><DaysPicker value={o?.days ?? "1,2,3,4,5,6,7"} /><label className="flex items-center gap-1"><input type="checkbox" name="is_active" defaultChecked={o ? o.is_active === 1 : true} className="size-3.5 accent-brand" /> on</label><SubmitButton size="xs" variant="dark">{o ? "Save" : "Add option"}</SubmitButton></span>
    </ActionForm>
  );
  return (
    <div className="space-y-3">
      <datalist id="role-keys">{roles.map((r) => <option key={r.role_key} value={r.role_key} />)}</datalist>
      <p className="text-[12.5px] text-muted">Every “Talk to us” card on /support, /engine/help and /seller/help comes from here. Audience: any (incl. guests), member (any signed-in), or roles. Plan limits apply to entrepreneurs. Topics can be <code>course:&lt;slug&gt;</code>, <code>platform:amazon</code>…</p>
      <Panel title="Add a contact option">{form()}</Panel>
      {opts.map((o) => (
        <details key={o.option_key} className="rounded-2xl border border-line bg-white">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-3 text-[13.5px]">
            <b>{o.label}</b><Badge tone="muted">{o.kind}</Badge><span className="text-muted">{o.topic} → {o.roles}</span><span className="text-[12px] text-faint">for {o.audience}{o.min_plan ? ` · ${o.min_plan}+` : ""} · SLA {mins(o.sla_minutes)}</span>
            {!o.is_active && <Badge tone="muted">off</Badge>}
          </summary>
          <div className="border-t border-line p-3">
            {form(o)}
            <ActionForm action={deleteOptionAction} className="mt-2"><input type="hidden" name="option_key" value={o.option_key} /><SubmitButton size="xs" variant="danger">Delete option</SubmitButton></ActionForm>
          </div>
        </details>
      ))}
    </div>
  );
}

/* ── Reports ──────────────────────────────────────────────────────────────────────── */
export async function ReportsTab() {
  const [roles, staff] = await Promise.all([roleReports(), staffReports()]);
  const th = "px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-faint";
  return (
    <div className="space-y-4">
      <Panel title="By role (last 30 days for finished work)" bodyClass="p-0">
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-[13px]">
          <thead className="border-b border-line bg-mist/60"><tr><th className={th}>Role</th><th className={th}>Staff</th><th className={th}>Open</th><th className={th}>Unassigned</th><th className={th}>Done</th><th className={th}>Cancelled</th><th className={th}>Avg time to done</th><th className={th}>SLA breaches</th></tr></thead>
          <tbody className="divide-y divide-line">
            {roles.map((r) => (
              <tr key={r.role_key}><td className="px-3 py-2 font-medium">{r.label}</td><td className="px-3 py-2 tabular-nums">{r.staff || <span className="font-semibold text-sale">none</span>}</td><td className="px-3 py-2 tabular-nums">{r.open}</td>
                <td className={cn("px-3 py-2 tabular-nums", r.unassigned > 0 && "font-bold text-sale")}>{r.unassigned}</td><td className="px-3 py-2 tabular-nums">{r.done30}</td><td className="px-3 py-2 tabular-nums">{r.cancelled30}</td><td className="px-3 py-2">{mins(r.avg_min)}</td>
                <td className={cn("px-3 py-2 tabular-nums", r.breaches > 0 && "font-bold text-sale")}>{r.breaches}</td></tr>
            ))}
          </tbody></table></div>
      </Panel>
      <Panel title="By staff member" bodyClass="p-0">
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-[13px]">
          <thead className="border-b border-line bg-mist/60"><tr><th className={th}>Staff</th><th className={th}>Open requests</th><th className={th}>Done (30 d)</th><th className={th}>Avg time</th><th className={th}>Chats (30 d)</th></tr></thead>
          <tbody className="divide-y divide-line">{staff.length === 0 ? <tr><td colSpan={5} className="p-6 text-center text-muted">No staff hold a role yet.</td></tr> : staff.map((s) => (
            <tr key={s.staff_id}><td className="px-3 py-2 font-medium">{s.name || `Staff #${s.staff_id}`}</td><td className="px-3 py-2 tabular-nums">{s.open}</td><td className="px-3 py-2 tabular-nums">{s.done30}</td><td className="px-3 py-2">{mins(s.avg_min)}</td><td className="px-3 py-2 tabular-nums">{s.chats30}</td></tr>
          ))}</tbody></table></div>
      </Panel>
    </div>
  );
}

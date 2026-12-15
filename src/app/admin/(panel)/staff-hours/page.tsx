import { Clock, Globe2 } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Panel, StatCard } from "@/features/admin/components/AdminUI";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge } from "@/components/ui/Bits";
import { listPositions, listTypes, loadOrg } from "@/features/staffv2/hierarchy";
import { listOffices, listRolesLite } from "@/features/staffv2/queries-org";
import { listHolidays, listIpRules, listLeaveAll, listPasses, listShifts, scopesInUse, weeklyText, type Scope } from "@/features/staffv2/queries-hours";
import { addHoliday, addIpRule, addShift, deleteHoliday, deleteIpRule, deleteShift, grantPass, revokePass, saveHoursSwitch, saveWeeklyHours } from "@/features/staffv2/actions-hours";
import { allSettings } from "@/features/staffv2/settings";
import { DAYS, fmtMin, istParts } from "@/features/staffv2/time";
import { Check, F, inp, sel } from "@/features/staffv2/components/ui";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Login hours" };
export const dynamic = "force-dynamic";
const TABS = [["hours", "Weekly hours"], ["holidays", "Holidays"], ["passes", "One-off passes"], ["network", "Network rules"], ["roster", "Roster"], ["leave", "Leave"]] as const;

export default async function HoursPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("staff", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : "hours";
  const [set, edit, org] = await Promise.all([allSettings(), can("staff", "edit"), loadOrg()]);
  const now = istParts();
  return (
    <div>
      <PageHeader title="Login hours" description="When each person, position, type or role may be in the console. All times are India time; Owners are never locked out. People get a warning 10 minutes before their shift ends, then are signed out." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="India time now" value={now.label} icon={<Clock className="size-4" />} hint={`${DAYS[now.weekday]} ${now.date}`} />
        <StatCard label="Hours rules" value={set.hours_enforce === "1" ? "On" : "Off"} tone={set.hours_enforce === "1" ? "ok" : "warn"} hint="No rules = no restriction" />
      </div>
      <LinkTabs items={TABS.map(([k, l]) => ({ key: k, label: l, href: `/admin/staff-hours?tab=${k}` }))} active={tab} />
      {tab === "hours" && <Hours sp={sp} edit={edit} set={set} />}
      {tab === "holidays" && <Holidays edit={edit} />}
      {tab === "passes" && <Passes people={[...org.nodes.values()].filter((n) => n.active && !n.isOwner)} />}
      {tab === "network" && <Network edit={edit} />}
      {tab === "roster" && <Roster edit={edit} people={[...org.nodes.values()].filter((n) => n.active)} />}
      {tab === "leave" && <Leave />}
    </div>
  );
}

async function Hours({ sp, edit, set }: { sp: Record<string, string | undefined>; edit: boolean; set: Record<string, string> }) {
  const [roles, positions, types, org, inUse] = await Promise.all([listRolesLite(), listPositions(), listTypes(), loadOrg(), scopesInUse()]);
  const scope = (["default", "role", "position", "type", "staff"].includes(sp.scope ?? "") ? sp.scope : "default") as Scope;
  const options: { id: number; name: string }[] = scope === "role" ? roles : scope === "position" ? positions : scope === "type" ? types : scope === "staff" ? [...org.nodes.values()].filter((n) => !n.isOwner).map((n) => ({ id: n.uid, name: n.name })) : [{ id: 0, name: "Everyone without a more specific rule" }];
  const id = scope === "default" ? 0 : Number(sp.id) || options[0]?.id || 0;
  const text = await weeklyText(scope, id);
  const nameOf = (s: string, i: number) => (s === "default" ? "Everyone" : (s === "role" ? roles : s === "position" ? positions : s === "type" ? types : [...org.nodes.values()].map((n) => ({ id: n.uid, name: n.name }))).find((o) => o.id === i)?.name ?? `#${i}`);
  return (
    <div className="space-y-4">
      <Panel title="Pick who the hours are for">
        <form className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value="hours" />
          <F label="Applies to"><select name="scope" defaultValue={scope} className={sel}><option value="default">Everyone (default)</option><option value="role">A role</option><option value="position">A position</option><option value="type">A staff type</option><option value="staff">One person</option></select></F>
          {scope !== "default" && <F label="Which"><select name="id" defaultValue={id} className={sel}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></F>}
          <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Show</button>
        </form>
        <p className="mt-2 text-[12px] text-muted">The most specific rule wins: person → type → position → role → everyone. Rules in use: {inUse.length ? inUse.map((r) => `${r.scope === "default" ? "everyone" : `${r.scope} ${nameOf(r.scope, r.scope_id)}`}`).join(" · ") : "none yet (nobody is restricted)"}.</p>
      </Panel>
      <Panel title={`Weekly hours — ${nameOf(scope, id)}`}>
        <ActionForm action={saveWeeklyHours} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="scope" value={scope} /><input type="hidden" name="scope_id" value={id} />
          {DAYS.map((d, i) => <F key={d} label={d} hint="09:00-13:00, 14:00-18:00"><input name={`day${i}`} defaultValue={text[i]} className={inp} placeholder="closed" disabled={!edit} /></F>)}
          {edit && <div className="sm:col-span-2 lg:col-span-4"><SubmitButton>Save hours</SubmitButton> <span className="ml-2 text-[12px] text-muted">Leave every day empty to remove the rule.</span></div>}
        </ActionForm>
      </Panel>
      {edit && (
        <Panel title="Switch">
          <ActionForm action={saveHoursSwitch} className="flex flex-wrap items-end gap-4">
            <Check name="hours_enforce" label="Enforce login hours and network rules" defaultChecked={set.hours_enforce === "1"} />
            <F label="Warn this many minutes before shift end"><input name="hours_warn_min" type="number" min={1} max={60} defaultValue={set.hours_warn_min} className={`${inp} w-24`} /></F>
            <SubmitButton variant="dark">Save</SubmitButton>
          </ActionForm>
        </Panel>
      )}
    </div>
  );
}

async function Holidays({ edit }: { edit: boolean }) {
  const [rows, offices] = await Promise.all([listHolidays(), listOffices()]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Holidays">
        <p className="mb-2 text-[12px] text-muted">On a holiday, people who have login hours cannot sign in unless they hold a one-off pass. People with no hours rules are not affected.</p>
        <ul className="divide-y divide-line text-[13px]">
          {rows.map((h) => (
            <li key={h.id} className="flex items-center gap-2 py-2"><span className="w-24 tabular-nums">{formatDate(h.d)}</span><span className="flex-1">{h.name}</span><Badge tone="muted">{h.office_id ? offices.find((o) => o.id === h.office_id)?.name ?? "office" : "all offices"}</Badge>
              {edit && <ActionForm action={deleteHoliday}><input type="hidden" name="id" value={h.id} /><ConfirmButton>Remove</ConfirmButton></ActionForm>}</li>
          ))}
          {rows.length === 0 && <li className="py-2 text-muted">No holidays set.</li>}
        </ul>
      </Panel>
      {edit && (
        <Panel title="Add a holiday">
          <ActionForm action={addHoliday} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
            <F label="Date"><input type="date" name="holiday_date" required className={inp} /></F>
            <F label="Name"><input name="name" required className={inp} placeholder="Diwali" /></F>
            <F label="Office"><select name="office_id" className={sel}><option value="0">All offices</option>{offices.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></F>
            <div className="flex items-end"><SubmitButton>Add</SubmitButton></div>
          </ActionForm>
        </Panel>
      )}
    </div>
  );
}

async function Passes({ people }: { people: { uid: number; name: string }[] }) {
  const rows = await listPasses();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Active passes">
        <ul className="divide-y divide-line text-[13px]">
          {rows.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-2 py-2"><b>{p.name}</b><span className="text-muted">until {new Date(p.until_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {p.reason} · by {p.by_name}</span>
            <ActionForm action={revokePass} className="ml-auto"><input type="hidden" name="id" value={p.id} /><ConfirmButton>Revoke</ConfirmButton></ActionForm></li>)}
          {rows.length === 0 && <li className="py-2 text-muted">No one holds a pass.</li>}
        </ul>
      </Panel>
      <Panel title="Let someone in outside their hours">
        <ActionForm action={grantPass} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
          <F label="Person"><select name="user_id" required className={sel}><option value="">Choose…</option>{people.map((p) => <option key={p.uid} value={p.uid}>{p.name}</option>)}</select></F>
          <F label="Until (India time)"><input type="datetime-local" name="until_at" required className={inp} /></F>
          <F label="Why" className="sm:col-span-2"><input name="reason" required minLength={5} className={inp} placeholder="Covering the festival rush" /></F>
          <SubmitButton>Grant pass</SubmitButton>
        </ActionForm>
        <p className="mt-2 text-[12px] text-muted">You can only grant a pass to someone below you in the ladder.</p>
      </Panel>
    </div>
  );
}

async function Network({ edit }: { edit: boolean }) {
  const [rules, roles, positions, types, org] = await Promise.all([listIpRules(), listRolesLite(), listPositions(), listTypes(), loadOrg()]);
  const nm = (s: string, i: number) => (s === "default" ? "Everyone" : (s === "role" ? roles : s === "position" ? positions : s === "type" ? types : [...org.nodes.values()].map((n) => ({ id: n.uid, name: n.name }))).find((o) => o.id === i)?.name ?? `#${i}`);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Allowed networks" action={<Globe2 className="size-4 text-faint" />}>
        <p className="mb-2 text-[12px] text-muted">Optional. Once a scope has any rule, people it covers can only sign in (and keep working) from a matching address. Exact IP, <code>1.2.3.*</code> or <code>10.0.0.0/24</code>.</p>
        <ul className="divide-y divide-line text-[13px]">
          {rules.map((r) => <li key={r.id} className="flex items-center gap-2 py-2"><Badge tone="brand">{r.scope}</Badge><span className="flex-1">{nm(r.scope, r.scope_id)} → <code>{r.pattern}</code> {r.note && <span className="text-muted">· {r.note}</span>}</span>{edit && <ActionForm action={deleteIpRule}><input type="hidden" name="id" value={r.id} /><ConfirmButton>Remove</ConfirmButton></ActionForm>}</li>)}
          {rules.length === 0 && <li className="py-2 text-muted">No network rules: sign-in works from anywhere.</li>}
        </ul>
      </Panel>
      {edit && (
        <Panel title="Add a rule">
          <ActionForm action={addIpRule} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
            <F label="Applies to"><select name="scope" className={sel}><option value="default">Everyone</option><option value="role">A role</option><option value="position">A position</option><option value="type">A staff type</option><option value="staff">One person</option></select></F>
            <F label="Which (id)" hint="Not needed for Everyone"><input name="scope_id" type="number" className={inp} /></F>
            <F label="Address"><input name="pattern" required className={inp} placeholder="203.0.113.*" /></F>
            <F label="Note"><input name="note" className={inp} placeholder="Delhi office" /></F>
            <SubmitButton>Add rule</SubmitButton>
          </ActionForm>
        </Panel>
      )}
    </div>
  );
}

async function Roster({ edit, people }: { edit: boolean; people: { uid: number; name: string }[] }) {
  const [rows, offices] = await Promise.all([listShifts(), listOffices()]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Upcoming shifts">
        <p className="mb-2 text-[12px] text-muted">A roster row replaces that person&apos;s weekly hours for that date.</p>
        <ul className="divide-y divide-line text-[13px]">
          {rows.map((s) => <li key={s.id} className="flex items-center gap-2 py-2"><span className="w-24 tabular-nums">{formatDate(s.d)}</span><b className="flex-1">{s.name}</b><span>{fmtMin(s.start_min)}–{fmtMin(s.end_min)}</span>{edit && <ActionForm action={deleteShift}><input type="hidden" name="id" value={s.id} /><ConfirmButton>×</ConfirmButton></ActionForm>}</li>)}
          {rows.length === 0 && <li className="py-2 text-muted">No shifts on the roster.</li>}
        </ul>
      </Panel>
      {edit && (
        <Panel title="Add a shift">
          <ActionForm action={addShift} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
            <F label="Person"><select name="user_id" required className={sel}><option value="">Choose…</option>{people.map((p) => <option key={p.uid} value={p.uid}>{p.name}</option>)}</select></F>
            <F label="Date"><input type="date" name="shift_date" required className={inp} /></F>
            <F label="Start"><input name="start" required className={inp} placeholder="10:00" /></F>
            <F label="End"><input name="end" required className={inp} placeholder="19:00" /></F>
            <F label="Office"><select name="office_id" className={sel}><option value="">—</option>{offices.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></F>
            <F label="Note"><input name="note" className={inp} /></F>
            <SubmitButton>Add shift</SubmitButton>
          </ActionForm>
        </Panel>
      )}
    </div>
  );
}

async function Leave() {
  const rows = await listLeaveAll();
  return (
    <Panel title="Leave (everyone)">
      <p className="mb-2 text-[12px] text-muted">People ask from My desk; their superior decides there. Approved leave blocks sign-in for people who have login hours.</p>
      <ul className="divide-y divide-line text-[13px]">
        {rows.map((l) => <li key={l.id} className="flex flex-wrap items-center gap-2 py-2"><b>{l.name}</b><span>{l.kind}</span><span className="text-muted">{formatDate(l.f)} → {formatDate(l.t)}</span><Badge tone={l.status === "approved" ? "ok" : l.status === "pending" ? "warn" : "muted"}>{l.status}</Badge><span className="text-muted">{l.reason}</span></li>)}
        {rows.length === 0 && <li className="py-2 text-muted">No leave requests.</li>}
      </ul>
    </Panel>
  );
}

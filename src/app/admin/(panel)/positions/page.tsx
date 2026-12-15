import { AlertTriangle, ArrowUpRight, CheckCircle2, Network, Plus } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Panel, StatCard } from "@/features/admin/components/AdminUI";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Avatar, Badge, EmptyState } from "@/components/ui/Bits";
import { loadOrg, listPositions, listTypes, type OrgNode } from "@/features/staffv2/hierarchy";
import { listChanges, listWarnings, listOffices, listRolesLite, contactRoles } from "@/features/staffv2/queries-org";
import { allSettings } from "@/features/staffv2/settings";
import { leaderboard, periodOf } from "@/features/staffv2/scoring";
import { askDownward, assignStaffOrg, decideChange, deletePosition, deleteStaffType, resolveWarning, saveStaffSettings, saveStaffType, savePosition } from "@/features/staffv2/actions-org";
import { Check, F, inp, Meter, scoreTone, sel } from "@/features/staffv2/components/ui";
import { formatDate, timeAgo } from "@/lib/format";

export const metadata = { title: "Positions & staff types" };
export const dynamic = "force-dynamic";

const TABS = ["ladder", "people", "types", "approvals", "warnings", "accountability", "settings"] as const;
const TAB_LABEL: Record<string, string> = { ladder: "Ladder", people: "People", types: "Staff types", approvals: "Approvals", warnings: "Warnings & plans", accountability: "Accountability", settings: "Rules" };
const SECTION_LABEL: Record<string, string> = { org: "Company overview", approvals: "Approvals", atrisk: "At risk", team: "My team", queue: "My queue", loans: "Loans", followups: "Follow-ups", score: "My score", notices: "Notices", training: "Training" };
const QUEUES = ["chats", "requests", "loans", "documents", "leads", "verification", "gst"];

export default async function PositionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("positions", "view");
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : "ladder";
  const [org, positions, types, canEdit, canDelete, pending] = await Promise.all([loadOrg(), listPositions(), listTypes(), can("positions", "edit"), can("positions", "delete"), listChanges("pending")]);
  const people = [...org.nodes.values()].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  const unplaced = people.filter((p) => p.active && !p.positionId && !p.isOwner).length;
  const tabs = TABS.map((t) => ({ key: t, label: TAB_LABEL[t]!, href: `/admin/positions?tab=${t}`, count: t === "approvals" && pending.length ? pending.length : undefined }));
  return (
    <div>
      <PageHeader title="Positions & staff types" description="Who reports to whom, who can approve whom, and what kind of work each person does. Higher positions answer for the people below them." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Positions" value={positions.filter((p) => p.is_active).length} icon={<Network className="size-4" />} />
        <StatCard label="Staff types" value={types.filter((t) => t.is_active).length} />
        <StatCard label="People without a position" value={unplaced} tone={unplaced ? "warn" : "ok"} hint={unplaced ? "Place them on the People tab" : "Everyone is placed"} />
        <StatCard label="Waiting for approval" value={pending.length} tone="warn" />
      </div>
      <LinkTabs items={tabs} active={tab} />
      {tab === "ladder" && <Ladder positions={positions} roles={await listRolesLite()} canEdit={canEdit} canDelete={canDelete} />}
      {tab === "people" && <People people={people} positions={positions} types={types} offices={await listOffices()} canEdit={canEdit} />}
      {tab === "types" && <Types types={types} roles={await listRolesLite()} contacts={await contactRoles()} canEdit={canEdit} canDelete={canDelete} />}
      {tab === "approvals" && <Approvals canEdit={await can("desk", "edit")} />}
      {tab === "warnings" && <Warnings />}
      {tab === "accountability" && <Accountability people={people} canEdit={canEdit} />}
      {tab === "settings" && <Rules canEdit={canEdit} />}
    </div>
  );
}

type Positions = Awaited<ReturnType<typeof listPositions>>;
function PositionForm({ p, positions, roles }: { p?: Positions[number]; positions: Positions; roles: { id: number; name: string }[] }) {
  const sections = (p?.desk_sections ?? "queue,score,followups,notices").split(",");
  return (
    <ActionForm action={savePosition} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" resetOnSuccess={!p}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <F label="Name"><input name="name" defaultValue={p?.name} required className={inp} placeholder="Senior agent" /></F>
      <F label="Key" hint={p ? "Fixed" : "e.g. senior_agent"}><input name="pos_key" defaultValue={p?.pos_key} readOnly={!!p} required={!p} className={inp} /></F>
      <F label="Rank (1 = top)"><input name="rank_level" type="number" min={1} max={20} defaultValue={p?.rank_level ?? 6} required className={inp} /></F>
      <F label="Reports to">
        <select name="parent_id" defaultValue={p?.parent_id ?? ""} className={sel}><option value="">— nobody —</option>{positions.filter((x) => x.id !== p?.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      </F>
      <F label="Suggested role" className="lg:col-span-2">
        <select name="default_role_id" defaultValue={p?.default_role_id ?? ""} className={sel}><option value="">— none —</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
      </F>
      <F label="What this position is" className="sm:col-span-2"><input name="description" defaultValue={p?.description ?? ""} className={inp} /></F>
      <div className="flex flex-wrap gap-x-4 sm:col-span-2 lg:col-span-4">
        <Check name="requires_2fa" label="Needs 2-step sign-in" defaultChecked={p?.requires_2fa === 1} />
        <Check name="can_approve" label="Can approve changes below" defaultChecked={p?.can_approve === 1} />
        <Check name="can_take_over" label="Can take over a chat or case" defaultChecked={p?.can_take_over === 1} />
        <Check name="can_break_glass" label="May use break-glass access" defaultChecked={p?.can_break_glass === 1} />
        {p && <Check name="is_active" value="on" label="Active" defaultChecked={p.is_active === 1} />}
      </div>
      <fieldset className="sm:col-span-2 lg:col-span-4">
        <legend className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint">My desk shows</legend>
        <div className="flex flex-wrap gap-x-4">{Object.entries(SECTION_LABEL).map(([k, v]) => <Check key={k} name="sections" value={k} label={v} defaultChecked={sections.includes(k)} />)}</div>
      </fieldset>
      <div className="sm:col-span-2 lg:col-span-4"><SubmitButton>{p ? "Save position" : "Add position"}</SubmitButton></div>
    </ActionForm>
  );
}

function Ladder({ positions, roles, canEdit, canDelete }: { positions: Positions; roles: { id: number; name: string }[]; canEdit: boolean; canDelete: boolean }) {
  const depth = (p: Positions[number]) => { let d = 0; let c: Positions[number] | undefined = p; while (c?.parent_id && d < 8) { c = positions.find((x) => x.id === c!.parent_id); d++; } return d; };
  return (
    <div className="space-y-3">
      <Panel title="The ladder" bodyClass="space-y-2">
        {positions.map((p) => (
          <details key={p.id} className="group rounded-xl border border-line bg-white" style={{ marginLeft: `${Math.min(depth(p), 5) * 10}px` }}>
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-2.5 marker:hidden">
              <span className="grid size-7 place-items-center rounded-lg bg-brand-50 text-[12px] font-bold text-brand">{p.rank_level}</span>
              <span className="font-semibold">{p.name}</span>
              {!p.is_active && <Badge tone="muted">off</Badge>}
              {p.requires_2fa === 1 && <Badge tone="warn">2-step</Badge>}
              {p.can_approve === 1 && <Badge tone="ok">approves</Badge>}
              {p.can_take_over === 1 && <Badge tone="brand">takes over</Badge>}
              <span className="ml-auto text-[12px] text-muted">{p.members} {p.members === 1 ? "person" : "people"}</span>
            </summary>
            <div className="border-t border-line p-3">
              {p.description && <p className="mb-2 text-[13px] text-muted">{p.description}</p>}
              {canEdit ? <PositionForm p={p} positions={positions} roles={roles} /> : <p className="text-[13px] text-muted">Desk: {p.desk_sections}</p>}
              {canDelete && !p.is_system && (
                <ActionForm action={deletePosition} className="mt-2"><input type="hidden" name="id" value={p.id} /><ConfirmButton>Delete position</ConfirmButton></ActionForm>
              )}
            </div>
          </details>
        ))}
      </Panel>
      {canEdit && (
        <details className="rounded-2xl border border-line bg-white">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold marker:hidden"><Plus className="size-4 text-brand" /> Add a position</summary>
          <div className="border-t border-line p-4"><PositionForm positions={positions} roles={roles} /></div>
        </details>
      )}
    </div>
  );
}

function People({ people, positions, types, offices, canEdit }: { people: OrgNode[]; positions: Positions; types: Awaited<ReturnType<typeof listTypes>>; offices: { id: number; name: string }[]; canEdit: boolean }) {
  const bosses = people.filter((p) => p.active);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {people.map((p) => (
        <section key={p.uid} className="rounded-2xl border border-line bg-white p-4">
          <div className="mb-3 flex items-center gap-3">
            <Avatar name={p.name} size={36} />
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><p className="truncate text-[12px] text-muted">{p.isOwner ? "Owner · " : ""}{p.positionName ?? "No position yet"}{p.typeName ? ` · ${p.typeName}` : ""}</p></div>
            {!p.active && <Badge tone="sale">{p.status === "active" ? "inactive" : p.status}</Badge>}
          </div>
          {canEdit ? (
            <ActionForm action={assignStaffOrg} className="grid grid-cols-2 gap-2">
              <input type="hidden" name="user_id" value={p.uid} />
              <F label="Position"><select name="position_id" defaultValue={p.positionId ?? ""} className={sel}><option value="">—</option>{positions.filter((x) => x.is_active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></F>
              <F label="Type of work"><select name="type_id" defaultValue={p.typeId ?? ""} className={sel}><option value="">—</option>{types.filter((x) => x.is_active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></F>
              <F label="Office"><select name="office_id" defaultValue={p.officeId ?? ""} className={sel}><option value="">—</option>{offices.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></F>
              <F label="Reports to" hint="Blank = next position up"><select name="reports_to" defaultValue={p.reportsTo ?? ""} className={sel}><option value="">— automatic —</option>{bosses.filter((x) => x.uid !== p.uid).map((x) => <option key={x.uid} value={x.uid}>{x.name}</option>)}</select></F>
              <F label="Employee code"><input name="employee_code" className={inp} /></F>
              <F label="Skills"><input name="skills" className={inp} placeholder="loans, hindi" /></F>
              <div className="col-span-2"><SubmitButton size="sm" variant="dark">Save {p.name.split(" ")[0]}</SubmitButton></div>
            </ActionForm>
          ) : <p className="text-[13px] text-muted">View only.</p>}
        </section>
      ))}
    </div>
  );
}

function TypeForm({ t, roles, contacts }: { t?: Awaited<ReturnType<typeof listTypes>>[number]; roles: { id: number; name: string }[]; contacts: { role_key: string; label: string }[] }) {
  const queues = (t?.queues ?? "").split(",");
  return (
    <ActionForm action={saveStaffType} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" resetOnSuccess={!t}>
      {t && <input type="hidden" name="id" value={t.id} />}
      <F label="Name"><input name="name" defaultValue={t?.name} required className={inp} placeholder="Insurance agent" /></F>
      <F label="Key"><input name="type_key" defaultValue={t?.type_key} readOnly={!!t} required={!t} className={inp} placeholder="insurance_agent" /></F>
      <F label="Default role"><select name="default_role_id" defaultValue={t?.default_role_id ?? ""} className={sel}><option value="">— none —</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></F>
      <F label="Customers reach them as" hint="Links to the contact registry"><select name="contact_role_key" defaultValue={t?.contact_role_key ?? ""} className={sel}><option value="">— not listed —</option>{contacts.map((c) => <option key={c.role_key} value={c.role_key}>{c.label}</option>)}</select></F>
      <F label="Skills" className="sm:col-span-2"><input name="skills" defaultValue={t?.skills ?? ""} className={inp} /></F>
      <F label="Working hours note"><input name="hours_note" defaultValue={t?.hours_note ?? ""} className={inp} placeholder="Mon–Sat 10:00–19:00" /></F>
      <F label="Commission % of amount"><input name="commission_pct" type="number" step="0.01" min={0} max={25} defaultValue={t?.commission_pct ?? 0} className={inp} /></F>
      <F label="Description" className="sm:col-span-2 lg:col-span-4"><input name="description" defaultValue={t?.description ?? ""} className={inp} /></F>
      <fieldset className="sm:col-span-2 lg:col-span-4"><legend className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint">Queues they work</legend>
        <div className="flex flex-wrap gap-x-4">{QUEUES.map((q) => <Check key={q} name="queues" value={q} label={q} defaultChecked={queues.includes(q)} />)}{t && <Check name="is_active" value="on" label="Active" defaultChecked={t.is_active === 1} />}</div>
      </fieldset>
      <div className="sm:col-span-2 lg:col-span-4"><SubmitButton>{t ? "Save type" : "Create type"}</SubmitButton></div>
    </ActionForm>
  );
}
function Types({ types, roles, contacts, canEdit, canDelete }: { types: Awaited<ReturnType<typeof listTypes>>; roles: { id: number; name: string }[]; contacts: { role_key: string; label: string }[]; canEdit: boolean; canDelete: boolean }) {
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">A staff type says what someone works on: which queues show on their desk, which role they start with, how customers can reach them (first name only — never a phone number), and their working hours (set them in <a className="font-semibold text-brand" href="/admin/staff-hours">Login hours</a>).</p>
      {types.map((t) => (
        <details key={t.id} className="rounded-2xl border border-line bg-white">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3 marker:hidden">
            <span className="font-semibold">{t.name}</span>{!t.is_active && <Badge tone="muted">off</Badge>}
            {t.queues.split(",").filter(Boolean).map((q) => <Badge key={q} tone="brand">{q}</Badge>)}
            {t.commission_pct > 0 && <Badge tone="ok">{t.commission_pct}% commission</Badge>}
            <span className="ml-auto text-[12px] text-muted">{t.members} {t.members === 1 ? "person" : "people"}</span>
          </summary>
          <div className="border-t border-line p-4">
            {canEdit ? <TypeForm t={t} roles={roles} contacts={contacts} /> : <p className="text-sm text-muted">{t.description}</p>}
            {canDelete && !t.is_system && <ActionForm action={deleteStaffType} className="mt-2"><input type="hidden" name="id" value={t.id} /><ConfirmButton>Delete type</ConfirmButton></ActionForm>}
          </div>
        </details>
      ))}
      {canEdit && (
        <details className="rounded-2xl border border-line bg-white">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold marker:hidden"><Plus className="size-4 text-brand" /> Create a staff type</summary>
          <div className="border-t border-line p-4"><TypeForm roles={roles} contacts={contacts} /></div>
        </details>
      )}
    </div>
  );
}

async function Approvals({ canEdit }: { canEdit: boolean }) {
  const [pending, all] = await Promise.all([listChanges("pending"), listChanges()]);
  const done = all.filter((c) => c.status !== "pending");
  return (
    <div className="space-y-4">
      <Panel title={`Waiting for a decision (${pending.length})`} bodyClass="space-y-3">
        {pending.length === 0 && <p className="text-sm text-muted">Nothing is waiting. Team leads and managers ask from <a className="font-semibold text-brand" href="/admin/desk">My desk</a>.</p>}
        {pending.map((c) => (
          <div key={c.id} className="rounded-xl border border-line p-3">
            <p className="text-[13px]"><b>{c.by_name}</b> asks to <b>{c.action}</b> <b>{c.staff_name}</b>{c.to_position ? ` → ${c.to_position}` : ""} <span className="text-muted">· {timeAgo(c.created_at)}</span></p>
            <p className="mt-1 text-[13px] text-muted">{c.reason}</p>
            {canEdit && (
              <ActionForm action={decideChange} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={c.id} />
                <input name="note" placeholder="Note (optional)" className={`${inp} max-w-xs`} />
                <SubmitButton name="decision" value="approve" variant="ok" size="sm">Approve</SubmitButton>
                <SubmitButton name="decision" value="reject" variant="danger" size="sm">Decline</SubmitButton>
              </ActionForm>
            )}
          </div>
        ))}
      </Panel>
      <Panel title="History">
        <ul className="divide-y divide-line text-[13px]">
          {done.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 py-2"><Badge tone={c.status === "approved" ? "ok" : "muted"}>{c.status}</Badge> <span>{c.by_name} → {c.action} {c.staff_name}{c.to_position ? ` (${c.to_position})` : ""}</span><span className="ml-auto text-muted">{c.decided_at ? formatDate(c.decided_at) : ""}</span></li>
          ))}
          {done.length === 0 && <li className="py-2 text-muted">No decisions yet.</li>}
        </ul>
      </Panel>
    </div>
  );
}

async function Warnings() {
  const [open, closed] = await Promise.all([listWarnings(true), listWarnings(false)]);
  const kind = { warning: "Warning", probation: "Probation", pip: "Improvement plan" } as Record<string, string>;
  return (
    <div className="space-y-4">
      <Panel title={`Open (${open.length})`} bodyClass="space-y-3">
        {open.length === 0 && <EmptyState icon={<CheckCircle2 className="size-5" />} title="No open warnings" body="Raise one from My desk → My team, or the system raises one when a standing falls." />}
        {open.map((w) => (
          <div key={w.id} className="rounded-xl border border-line p-3">
            <p className="flex flex-wrap items-center gap-2 text-[13px]"><Badge tone={w.kind === "pip" ? "sale" : "warn"}>{kind[w.kind]}</Badge><b>{w.staff_name}</b><span className="text-muted">by {w.by_name ?? "the system"} · {timeAgo(w.created_at)}{w.due_date ? ` · review ${formatDate(w.due_date)}` : ""}</span></p>
            <p className="mt-1 text-[13px]">{w.reason}</p>{w.plan && <p className="mt-1 text-[13px] text-muted">Plan: {w.plan}</p>}
            <ActionForm action={resolveWarning} className="mt-2 flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={w.id} />
              <input name="outcome" placeholder="Outcome" className={`${inp} max-w-xs`} />
              <SubmitButton name="status" value="met" variant="ok" size="sm">Met</SubmitButton><SubmitButton name="status" value="failed" variant="danger" size="sm">Not met</SubmitButton><SubmitButton name="status" value="withdrawn" variant="outline" size="sm">Withdraw</SubmitButton>
            </ActionForm>
          </div>
        ))}
      </Panel>
      <Panel title="Closed"><ul className="divide-y divide-line text-[13px]">{closed.map((w) => <li key={w.id} className="py-2"><Badge tone="muted">{w.status}</Badge> {kind[w.kind]} · {w.staff_name} — {w.reason.slice(0, 90)}</li>)}{closed.length === 0 && <li className="py-2 text-muted">None yet.</li>}</ul></Panel>
    </div>
  );
}

async function Accountability({ people, canEdit }: { people: OrgNode[]; canEdit: boolean }) {
  const period = periodOf();
  const [rows, org, set] = await Promise.all([leaderboard(period), loadOrg(), allSettings()]);
  const by = new Map(rows.map((r) => [r.staff_id, r]));
  const managers = people.filter((p) => p.active && org.reports(p.uid).length > 0).sort((a, b) => a.rank - b.rank);
  const risk = Number(set.at_risk_score);
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">A manager&apos;s standing is {set.team_weight}% their team&apos;s average, so a weak team shows up on the person who leads it. Scores are for {period}; below {risk} is &ldquo;at risk&rdquo;.</p>
      {managers.length === 0 && <EmptyState icon={<Network className="size-5" />} title="No teams yet" body="Place people on the People tab and set who they report to." />}
      {managers.map((m) => {
        const reps = org.reports(m.uid);
        const me = by.get(m.uid);
        return (
          <Panel key={m.uid} title={`${m.name} · ${m.positionName ?? "—"}`} action={me?.at_risk ? <Badge tone="sale"><AlertTriangle className="mr-1 inline size-3" />at risk</Badge> : undefined}>
            <div className="mb-3 grid gap-2 text-[13px] sm:grid-cols-3">
              <div><span className="text-muted">Standing</span><Meter value={me?.score ?? null} tone={scoreTone(me?.score ?? null, risk)} /></div>
              <div><span className="text-muted">Own work</span><Meter value={me?.own_score ?? null} tone={scoreTone(me?.own_score ?? null, risk)} /></div>
              <div><span className="text-muted">Team average</span><Meter value={me?.team_score ?? null} tone={scoreTone(me?.team_score ?? null, risk)} /></div>
            </div>
            <ul className="divide-y divide-line text-[13px]">
              {reps.map((r) => { const n = org.nodes.get(r)!; const s = by.get(r); return (
                <li key={r} className="flex flex-wrap items-center gap-2 py-2"><Avatar name={n.name} size={26} /><span className="min-w-[8rem] font-medium">{n.name}</span><span className="text-muted">{n.positionName ?? "—"}</span><span className="ml-auto"><Meter value={s?.score ?? null} tone={scoreTone(s?.score ?? null, risk)} /></span>{s?.at_risk ? <Badge tone="sale">at risk</Badge> : null}</li>
              ); })}
            </ul>
            {canEdit && (
              <ActionForm action={askDownward} className="mt-3 flex flex-wrap items-end gap-2" resetOnSuccess>
                <input type="hidden" name="to_staff" value={m.uid} />
                <input name="reason" required minLength={10} placeholder={`Ask ${m.name.split(" ")[0]} about their team…`} className={`${inp} min-w-0 flex-1 sm:max-w-md`} />
                <SubmitButton size="sm" variant="dark"><ArrowUpRight className="size-3.5" /> Ask</SubmitButton>
              </ActionForm>
            )}
          </Panel>
        );
      })}
    </div>
  );
}

async function Rules({ canEdit }: { canEdit: boolean }) {
  const s = await allSettings();
  const num = (k: string, label: string, hint: string) => <F key={k} label={label} hint={hint}><input name={k} type="number" min={0} defaultValue={s[k]} className={inp} disabled={!canEdit} /></F>;
  return (
    <Panel title="Rules for the whole team">
      <ActionForm action={saveStaffSettings} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {num("team_weight", "Team share of a manager's standing (%)", "0 = managers are scored on their own work only")}
        {num("at_risk_score", "At-risk below (score)", "Standing under this raises the flag")}
        {num("sla_chat_first_min", "First reply within (minutes)", "Chat SLA")}
        {num("sla_chat_resolve_min", "Chat closed within (minutes)", "Chat SLA")}
        {num("auto_escalate", "Auto-escalate missed SLAs (1 = on)", "Raises the chat to the person's superior")}
        {num("hours_enforce", "Enforce login hours (1 = on)", "Owners are always exempt")}
        {num("hours_warn_min", "Warn before shift end (minutes)", "Then sign out")}
        {num("twofa_grace_days", "2-step grace (days)", "For positions that require it")}
        {num("break_glass_minutes", "Break-glass lasts (minutes)", "Reason is mandatory")}
        {num("dual_control", "Dual control for exports (1 = on)", "A second person approves backup downloads")}
        {num("backup_keep_days", "Keep backups for (days)", "Then the file is deleted")}
        {num("attendance_grace_min", "Attendance grace (minutes)", "Used in the attendance view")}
        {canEdit && <div className="sm:col-span-2 lg:col-span-3"><SubmitButton>Save rules</SubmitButton></div>}
      </ActionForm>
    </Panel>
  );
}

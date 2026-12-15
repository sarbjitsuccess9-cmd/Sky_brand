import Link from "next/link";
import { AlertTriangle, BellRing, GraduationCap, Landmark, Siren, Users } from "lucide-react";
import { getStaffAccess } from "@/features/admin/rbac";
import { requirePermission } from "@/features/admin/access";
import { PageHeader, Panel, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { formatINR, timeAgo } from "@/lib/format";
import { one, query } from "@/lib/db";
import { loadOrg, listPositions } from "@/features/staffv2/hierarchy";
import { periodOf, scoreHistory } from "@/features/staffv2/scoring";
import { listChanges, listWarnings } from "@/features/staffv2/queries-org";
import { pendingLeaveFor } from "@/features/staffv2/actions-hours";
import { decideChange, requestChange, raiseWarning, resolveWarning } from "@/features/staffv2/actions-org";
import { decideLeave, requestLeave } from "@/features/staffv2/actions-hours";
import { claimLoan, completeFollowup } from "@/features/staffv2/actions-work";
import { endBreakGlass, readNotice, startBreakGlass, takeTraining } from "@/features/staffv2/actions-security";
import { area, F, inp, Meter, scoreTone, sel } from "@/features/staffv2/components/ui";
import { setting } from "@/features/staffv2/settings";

export const metadata = { title: "My desk" };
export const dynamic = "force-dynamic";
const DEFAULT_SECTIONS = ["queue", "followups", "score", "notices"];

export default async function DeskPage() {
  const s = await requirePermission("desk", "view");
  const acc = await getStaffAccess();
  const org = await loadOrg();
  const me = org.nodes.get(s.uid);
  const positions = await listPositions();
  const pos = positions.find((p) => p.id === me?.positionId) ?? (me?.isOwner ? positions.find((p) => p.pos_key === "owner") : undefined);
  const sections = pos?.desk_sections ? pos.desk_sections.split(",").map((x) => x.trim()).filter(Boolean) : DEFAULT_SECTIONS;
  const has = (k: string) => sections.includes(k);
  const type = me?.typeId ? await one<{ queues: string; name: string; commission_pct: number }>("SELECT queues, name, commission_pct FROM sky_staff_types WHERE id = ?", [me.typeId]) : null;
  const queues = (type?.queues ?? "chats").split(",").map((x) => x.trim());
  const reports = org.reports(s.uid, true);
  const sup = org.superior(s.uid);
  const period = periodOf();
  const atRisk = Number(await setting("at_risk_score")) || 60;
  const bg = await one<{ expires_at: string; reason: string }>("SELECT expires_at, reason FROM sky_break_glass WHERE user_id = ? AND ended_at IS NULL AND expires_at > NOW()", [s.uid]).catch(() => null);
  const canBreak = !!(me?.isOwner || pos?.can_break_glass);

  const [score, hist, myBadges, myWarnings, followups, notices, training, changes, leaves] = await Promise.all([
    one<{ own_score: number | null; team_score: number | null; score: number | null; metrics: string | null; at_risk: number }>("SELECT own_score, team_score, score, metrics, at_risk FROM sky_agent_scores WHERE staff_id = ? AND period = ?", [s.uid, period]).catch(() => null),
    scoreHistory(s.uid, 6),
    query<{ label: string; tone: string; period: string }>("SELECT b.label, b.tone, sb.period FROM sky_staff_badges sb JOIN sky_badges b ON b.badge_key = sb.badge_key WHERE sb.staff_id = ? ORDER BY sb.awarded_at DESC LIMIT 8", [s.uid]).catch(() => []),
    query<{ id: number; kind: string; reason: string; plan: string | null; due_date: string | null }>("SELECT id, kind, reason, plan, due_date FROM sky_staff_warnings WHERE staff_id = ? AND status = 'open' ORDER BY id DESC", [s.uid]).catch(() => []),
    query<{ id: number; note: string; due_at: string; subject_type: string | null; subject_id: string | null }>("SELECT id, note, due_at, subject_type, subject_id FROM sky_followups WHERE staff_id = ? AND status = 'open' ORDER BY due_at LIMIT 20", [s.uid]).catch(() => []),
    query<{ id: number; title: string; body: string; pinned: number; read_at: string | null }>(
      `SELECT n.id, n.title, n.body, n.pinned, r.read_at FROM sky_staff_notices n LEFT JOIN sky_staff_notice_reads r ON r.notice_id = n.id AND r.user_id = ?
       WHERE (n.starts_at IS NULL OR n.starts_at <= NOW()) AND (n.expires_at IS NULL OR n.expires_at > NOW()) AND (n.position_ids IS NULL OR n.position_ids = '' OR FIND_IN_SET(?, n.position_ids))
       ORDER BY n.pinned DESC, n.id DESC LIMIT 10`, [s.uid, me?.positionId ?? 0]).catch(() => []),
    has("training") || true ? query<{ id: number; title: string; body: string | null; quiz_json: string | null; pass_mark: number; passed: number | null; score: number | null }>(
      `SELECT m.id, m.title, m.body, m.quiz_json, m.pass_mark, r.passed, r.score FROM sky_training_modules m LEFT JOIN sky_training_records r ON r.module_id = m.id AND r.user_id = ?
       WHERE m.is_active = 1 AND (m.required_for IS NULL OR m.required_for = '' OR FIND_IN_SET(?, m.required_for)) ORDER BY m.id`, [s.uid, me?.positionKey ?? ""]).catch(() => []) : Promise.resolve([]),
    me?.canApprove || me?.isOwner ? listChanges("pending") : Promise.resolve([]),
    me?.canApprove || me?.isOwner ? pendingLeaveFor(s.uid) : Promise.resolve([]),
  ]);

  const myApprovals = changes.filter((c) => (me?.isOwner || (org.isAbove(s.uid, c.requested_by) && org.isAbove(s.uid, c.staff_id))) && c.staff_id !== s.uid);
  const myLeaves = leaves.filter((l) => me?.isOwner || org.isAbove(s.uid, l.user_id));
  const teamRows = reports.length ? await query<{ staff_id: number; score: number | null; own_score: number | null; at_risk: number }>(`SELECT staff_id, score, own_score, at_risk FROM sky_agent_scores WHERE period = ? AND staff_id IN (${reports.map(() => "?").join(",")})`, [period, ...reports]).catch(() => []) : [];
  const teamScore = new Map(teamRows.map((r) => [r.staff_id, r]));
  const teamWarn = reports.length ? await listWarnings(true).then((w) => w.filter((x) => reports.includes(x.staff_id))) : [];

  // queues
  const wantChats = queues.includes("chats") || has("queue") && queues.length === 0;
  const chats = has("queue") && wantChats ? await query<{ id: number; name: string | null; topic: string | null; status: string; last_message_at: string | null; assigned_admin: number | null }>("SELECT id, name, topic, status, last_message_at, assigned_admin FROM sky_chat_threads WHERE status <> 'closed' AND (assigned_admin = ? OR assigned_admin IS NULL) ORDER BY (assigned_admin = ?) DESC, last_message_at DESC LIMIT 12", [s.uid, s.uid]).catch(() => []) : [];
  const reqs = has("queue") && queues.includes("requests") ? await query<{ id: number; topic: string | null; name: string | null; status: string; due_at: string | null }>("SELECT id, topic, name, status, due_at FROM sky_requests WHERE assigned_staff = ? AND status IN ('assigned','in_progress','requested') ORDER BY due_at IS NULL, due_at LIMIT 12", [s.uid]).catch(() => []) : [];
  const leads = has("queue") && queues.includes("leads") ? await query<{ id: number; name: string | null; interest: string | null; stage_key: string | null; next_followup_at: string | null }>("SELECT id, name, interest, stage_key, next_followup_at FROM sky_leads WHERE owner_staff_id = ? AND closed_at IS NULL ORDER BY next_followup_at IS NULL, next_followup_at LIMIT 12", [s.uid]).catch(() => []) : [];
  const docs = has("queue") && (queues.includes("documents") || queues.includes("verification")) ? await query<{ id: number; code: string; title: string; status: string; due_at: string | null }>("SELECT id, code, title, status, due_at FROM sky_doc_cases WHERE assignee_kind = 'staff' AND assignee_id = ? AND completed_at IS NULL ORDER BY due_at IS NULL, due_at LIMIT 12", [s.uid]).catch(() => []) : [];
  const loans = has("loans") || queues.includes("loans") ? await query<{ id: number; ref: string; member_name: string; amount_requested: number; status: string; assigned_staff_id: number | null; created_at: string }>("SELECT id, ref, member_name, amount_requested, status, assigned_staff_id, created_at FROM sky_loan_applications WHERE is_open = 1 AND (assigned_staff_id = ? OR assigned_staff_id IS NULL) ORDER BY (assigned_staff_id = ?) DESC, id DESC LIMIT 12", [s.uid, s.uid]).catch(() => []) : [];
  const comm = has("loans") || queues.includes("loans") ? await one<{ total: number | null; n: number }>("SELECT SUM(amount) AS total, COUNT(*) AS n FROM sky_staff_commissions WHERE staff_id = ? AND status <> 'void'", [s.uid]).catch(() => null) : null;

  const unread = notices.filter((n) => !n.read_at).length;
  const metrics: Record<string, { value: number | null; score: number | null; n: number }> = score?.metrics ? JSON.parse(score.metrics) : {};

  return (
    <div>
      <PageHeader title={`Hello, ${s.name.split(" ")[0]}`} description={`${pos?.name ?? (me?.isOwner ? "Owner" : "No position yet")}${type ? ` · ${type.name}` : ""}${sup ? ` · reports to ${org.nodes.get(sup)?.name}` : ""}`} />
      {bg && <p className="mb-4 flex items-center gap-2 rounded-xl border border-sale/30 bg-sale/5 px-3.5 py-2.5 text-[13px]"><Siren className="size-4 text-sale" /> Emergency access is on until {new Date(bg.expires_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}. Reason: {bg.reason}
        <ActionForm action={endBreakGlass} className="ml-auto"><SubmitButton size="sm" variant="outline">End it</SubmitButton></ActionForm></p>}
      {myWarnings.length > 0 && (
        <div className="mb-4 space-y-2">
          {myWarnings.map((w) => <p key={w.id} className="flex items-start gap-2 rounded-xl border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-[13px]"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" /><span><b>{w.kind === "pip" ? "Improvement plan" : w.kind === "probation" ? "Probation" : "Warning"}:</b> {w.reason}{w.plan ? ` — Plan: ${w.plan}` : ""}{w.due_date ? ` (review ${w.due_date})` : ""}</span></p>)}
        </div>
      )}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={`Score · ${period}`} value={score?.score != null ? String(Math.round(score.score)) : "—"} hint={score?.score != null && score.score < atRisk ? "Needs attention" : "Out of 100"} />
        <StatCard label="Follow-ups due" value={String(followups.length)} />
        <StatCard label="Unread notices" value={String(unread)} />
        <StatCard label={reports.length ? "People in my team" : "Open chats"} value={String(reports.length || chats.filter((c) => c.assigned_admin === s.uid).length)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {has("approvals") && (
          <Panel title={`Needs my approval (${myApprovals.length + myLeaves.length})`} bodyClass="space-y-3" className="lg:col-span-2">
            <span id="approvals" />
            {myApprovals.length + myLeaves.length === 0 && <p className="text-[13px] text-muted">Nothing is waiting for you.</p>}
            {myApprovals.map((c) => (
              <div key={c.id} className="rounded-xl bg-mist p-3 text-[13px]">
                <p><b>{c.by_name}</b> asks to <b>{c.action}</b> <b>{c.staff_name}</b>{c.to_position ? ` → ${c.to_position}` : ""}</p>
                <p className="text-muted">{c.reason}</p>
                <ActionForm action={decideChange} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="id" value={c.id} /><input name="note" placeholder="Note (optional)" className={`${inp} min-w-0 flex-1`} />
                  <SubmitButton name="decision" value="approve" size="sm" variant="ok">Approve</SubmitButton><SubmitButton name="decision" value="reject" size="sm" variant="danger">Decline</SubmitButton></ActionForm>
              </div>
            ))}
            {myLeaves.map((l) => (
              <div key={`l${l.id}`} className="flex flex-wrap items-center gap-2 rounded-xl bg-mist p-3 text-[13px]"><span className="flex-1"><b>{l.name}</b> · {l.kind} leave {l.from_date} → {l.to_date}{l.reason ? ` — ${l.reason}` : ""}</span>
                <ActionForm action={decideLeave} className="flex gap-2"><input type="hidden" name="id" value={l.id} /><SubmitButton name="decision" value="approve" size="sm" variant="ok">Approve</SubmitButton><SubmitButton name="decision" value="reject" size="sm" variant="danger">Decline</SubmitButton></ActionForm></div>
            ))}
          </Panel>
        )}

        {has("atrisk") && (
          <Panel title="People at risk" action={<AlertTriangle className="size-4 text-warn" />}>
            {(() => {
              const risky = reports.filter((r) => teamScore.get(r)?.at_risk === 1 || teamWarn.some((w) => w.staff_id === r));
              if (!risky.length) return <p className="text-[13px] text-muted">Nobody in your team is at risk. A manager's own score also reflects their team, so this matters to you too.</p>;
              return <ul className="space-y-2 text-[13px]">{risky.map((r) => <li key={r} className="flex items-center gap-2"><b className="flex-1">{org.nodes.get(r)?.name}</b>{teamWarn.some((w) => w.staff_id === r) && <Badge tone="warn">open warning</Badge>}<Meter value={teamScore.get(r)?.score ?? null} tone={scoreTone(teamScore.get(r)?.score ?? null, atRisk)} /></li>)}</ul>;
            })()}
          </Panel>
        )}

        {has("team") && (
          <Panel title={`My team (${reports.length})`} action={<Users className="size-4 text-faint" />}>
            {reports.length === 0 ? <p className="text-[13px] text-muted">Nobody reports to you yet.</p> : (
              <ul className="space-y-2 text-[13px]">{reports.map((r) => { const n = org.nodes.get(r); const t = teamScore.get(r); return <li key={r} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate"><b>{n?.name}</b> <span className="text-muted">{n?.positionName}{n?.typeName ? ` · ${n.typeName}` : ""}</span></span><Meter value={t?.score ?? null} tone={scoreTone(t?.score ?? null, atRisk)} /></li>; })}</ul>
            )}
          </Panel>
        )}

        {has("org") && (
          <Panel title="Where I sit">
            <ol className="space-y-1 text-[13px]">{[...org.chainUp(s.uid)].reverse().map((u) => <li key={u} className="text-muted">↑ {[org.nodes.get(u)?.name, org.nodes.get(u)?.positionName].filter(Boolean).join(" · ")}</li>)}
              <li className="font-semibold">{s.name} · {pos?.name ?? "Owner"}</li>
              {org.reports(s.uid).map((u) => <li key={u} className="pl-4 text-muted">↳ {[org.nodes.get(u)?.name, org.nodes.get(u)?.positionName].filter(Boolean).join(" · ")}</li>)}</ol>
          </Panel>
        )}

        {has("queue") && (wantChats || queues.some((q) => ["requests", "leads", "documents", "verification"].includes(q))) && (
          <Panel title="My queue" className="lg:col-span-2" bodyClass="space-y-4">
            {wantChats && (
              <div><h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-faint">Chats</h3>
                {chats.length === 0 ? <p className="text-[13px] text-muted">No open chats.</p> : <ul className="space-y-1 text-[13px]">{chats.map((c) => <li key={c.id} className="flex items-center gap-2"><Link href={`/admin/team-chat?tab=case&thread=${c.id}`} className="font-semibold text-brand">#{c.id}</Link><span className="truncate">{c.name?.split(" ")[0] ?? "Guest"} · {c.topic}</span><Badge tone={c.assigned_admin === s.uid ? "ok" : "warn"}>{c.assigned_admin === s.uid ? "mine" : "waiting"}</Badge><span className="ml-auto text-muted">{c.last_message_at ? timeAgo(c.last_message_at) : ""}</span></li>)}</ul>}
                <Link href="/admin/support" className="mt-1 inline-block text-[12px] font-semibold text-brand">Open the live chat console →</Link></div>
            )}
            {queues.includes("requests") && <div><h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-faint">Help requests</h3>{reqs.length === 0 ? <p className="text-[13px] text-muted">None assigned.</p> : <ul className="space-y-1 text-[13px]">{reqs.map((r) => <li key={r.id}><Link href="/admin/support?view=requests" className="font-semibold text-brand">#{r.id}</Link> {r.topic} · {r.name?.split(" ")[0]} <Badge tone="muted">{r.status.replace("_", " ")}</Badge></li>)}</ul>}</div>}
            {queues.includes("leads") && <div><h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-faint">My leads</h3>{leads.length === 0 ? <p className="text-[13px] text-muted">No leads assigned.</p> : <ul className="space-y-1 text-[13px]">{leads.map((l) => <li key={l.id}><Link href={`/admin/leads/${l.id}`} className="font-semibold text-brand">#{l.id}</Link> {l.name?.split(" ")[0]} · {l.interest ?? "enquiry"} <Badge tone="muted">{l.stage_key}</Badge></li>)}</ul>}</div>}
            {(queues.includes("documents") || queues.includes("verification")) && <div><h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-faint">Document cases</h3>{docs.length === 0 ? <p className="text-[13px] text-muted">None assigned.</p> : <ul className="space-y-1 text-[13px]">{docs.map((d) => <li key={d.id}><Link href={`/admin/docs/${d.id}`} className="font-semibold text-brand">{d.code}</Link> {d.title} <Badge tone="muted">{d.status}</Badge></li>)}</ul>}</div>}
          </Panel>
        )}

        {(has("loans") || queues.includes("loans")) && (
          <Panel title="Loan applications" className="lg:col-span-2" action={<Landmark className="size-4 text-faint" />}>
            <p className="mb-2 text-[13px] text-muted">Pick up an application, call the applicant, collect documents and update the status in the <Link href="/admin/lender-desk" className="font-semibold text-brand">lender desk</Link>. {comm ? <>Commission so far: <b>{formatINR(Number(comm.total ?? 0))}</b> on {comm.n} loan(s){type?.commission_pct ? ` at ${type.commission_pct}%` : ""}.</> : null}</p>
            {loans.length === 0 ? <EmptyState title="No open applications" body="New applications show up here the moment they come in." /> : (
              <Table head={<><th className={th}>Ref</th><th className={th}>Applicant</th><th className={th}>Amount</th><th className={th}>Status</th><th className={th}></th></>}>
                {loans.map((l) => <tr key={l.id}><td className={`${td} font-mono text-[12px]`}>{l.ref}</td><td className={td}>{l.member_name.split(" ")[0]}</td><td className={td}>{formatINR(Number(l.amount_requested))}</td><td className={td}><Badge tone="muted">{l.status.replace("_", " ")}</Badge></td>
                  <td className={td}>{l.assigned_staff_id === s.uid ? <Link className="text-[12px] font-semibold text-brand" href="/admin/lender-desk">Open</Link> : <ActionForm action={claimLoan}><input type="hidden" name="id" value={l.id} /><SubmitButton size="sm">Pick up</SubmitButton></ActionForm>}</td></tr>)}
              </Table>
            )}
          </Panel>
        )}

        {has("followups") && (
          <Panel title="My follow-ups" action={<BellRing className="size-4 text-faint" />}>
            {followups.length === 0 ? <p className="text-[13px] text-muted">Nothing to follow up. Set reminders from a chat's notes.</p> : (
              <ul className="space-y-2 text-[13px]">{followups.map((f) => <li key={f.id} className="flex items-center gap-2"><span className="flex-1">{f.note}<span className="block text-[11px] text-muted">{new Date(f.due_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></span>
                <ActionForm action={completeFollowup}><input type="hidden" name="id" value={f.id} /><SubmitButton size="sm" variant="outline">Done</SubmitButton></ActionForm></li>)}</ul>
            )}
          </Panel>
        )}

        {has("score") && (
          <Panel title={`My score · ${period}`} bodyClass="space-y-3">
            <div className="flex flex-wrap items-center gap-3"><span className="font-display text-3xl font-bold tabular-nums">{score?.score != null ? Math.round(score.score) : "—"}</span>
              <span className="text-[12px] text-muted">{score?.own_score != null ? `Own ${Math.round(score.own_score)}` : "Not enough activity yet"}{score?.team_score != null ? ` · Team ${Math.round(score.team_score)}` : ""}</span>
              {score?.at_risk ? <Badge tone="warn">at risk</Badge> : null}</div>
            <ul className="space-y-1.5 text-[13px]">{Object.entries(metrics).filter(([, m]) => m.score !== null).map(([k, m]) => <li key={k} className="flex items-center gap-2"><span className="w-32 truncate capitalize text-muted">{k.replace(/_/g, " ")}</span><Meter value={m.score} tone={scoreTone(m.score, atRisk)} /><span className="text-[11px] text-faint">{m.n}</span></li>)}</ul>
            {hist.length > 1 && <p className="text-[12px] text-muted">History: {hist.map((h) => `${h.period.slice(5)}: ${h.score != null ? Math.round(h.score) : "—"}`).join("  ·  ")}</p>}
            {myBadges.length > 0 && <div className="flex flex-wrap gap-1.5">{myBadges.map((b, i) => <Badge key={i} tone="gold">{b.label}</Badge>)}</div>}
          </Panel>
        )}

        {has("notices") && (
          <Panel title="Notices" bodyClass="space-y-2">
            {notices.length === 0 && <p className="text-[13px] text-muted">No notices right now.</p>}
            {notices.map((n) => <div key={n.id} className="rounded-xl bg-mist p-3 text-[13px]"><p className="flex items-center gap-2 font-semibold">{n.pinned ? <Badge tone="gold">pinned</Badge> : null}{n.title}{!n.read_at && <Badge tone="sale">new</Badge>}</p><p className="whitespace-pre-wrap text-muted">{n.body}</p>
              {!n.read_at && <ActionForm action={readNotice} className="mt-1"><input type="hidden" name="id" value={n.id} /><SubmitButton size="sm" variant="outline">Got it</SubmitButton></ActionForm>}</div>)}
          </Panel>
        )}

        {(has("training") || training.some((t) => !t.passed)) && training.length > 0 && (
          <Panel title="Training" action={<GraduationCap className="size-4 text-faint" />} className="lg:col-span-2" bodyClass="space-y-3">
            {training.map((t) => {
              let quiz: { q: string; options: string[] }[] = [];
              try { quiz = JSON.parse(t.quiz_json ?? "[]"); } catch { /* */ }
              return (
                <details key={t.id} className="rounded-xl border border-line p-3 text-[13px]" open={!t.passed && has("training")}>
                  <summary className="flex cursor-pointer items-center gap-2 font-semibold marker:hidden"><span className="flex-1">{t.title}</span>{t.passed ? <Badge tone="ok">passed {t.score}%</Badge> : <Badge tone="warn">to do</Badge>}</summary>
                  <p className="mt-2 whitespace-pre-wrap text-muted">{t.body}</p>
                  {quiz.length > 0 && (
                    <ActionForm action={takeTraining} className="mt-3 space-y-3"><input type="hidden" name="module_id" value={t.id} />
                      {quiz.map((q, i) => <fieldset key={i}><legend className="font-semibold">{i + 1}. {q.q}</legend>{q.options.map((o, j) => <label key={j} className="flex min-h-8 items-center gap-2"><input type="radio" name={`a${i}`} value={j} required className="accent-[var(--color-brand)]" /> {o}</label>)}</fieldset>)}
                      <SubmitButton size="sm">Submit answers (pass mark {t.pass_mark}%)</SubmitButton></ActionForm>
                  )}
                </details>
              );
            })}
          </Panel>
        )}

        <Panel title="Ask for time off"><ActionForm action={requestLeave} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
          <F label="Kind"><select name="kind" className={sel}><option value="casual">Casual</option><option value="sick">Sick</option><option value="earned">Earned</option><option value="unpaid">Unpaid</option><option value="other">Other</option></select></F>
          <F label="Why" ><input name="reason" className={inp} /></F><F label="From"><input type="date" name="from_date" required className={inp} /></F><F label="To"><input type="date" name="to_date" required className={inp} /></F>
          <div className="sm:col-span-2"><SubmitButton>Send to my superior</SubmitButton></div></ActionForm></Panel>

        {(me?.isOwner || reports.length > 0) && (
          <Panel title="Ask for a change to someone in my team" bodyClass="space-y-3">
            <p className="text-[12px] text-muted">Promotions, demotions and suspensions are applied only after someone above you approves.</p>
            <ActionForm action={requestChange} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
              <F label="Person"><select name="user_id" className={sel} required><option value="">Choose…</option>{(me?.isOwner ? [...org.nodes.keys()].filter((u) => u !== s.uid) : reports).map((u) => <option key={u} value={u}>{org.nodes.get(u)?.name}</option>)}</select></F>
              <F label="What"><select name="action" className={sel}><option value="promote">Promote</option><option value="demote">Demote</option><option value="suspend">Suspend</option><option value="reinstate">Reinstate</option><option value="move">Move position</option></select></F>
              <F label="New position (promote, demote, move)"><select name="to_position_id" className={sel}><option value="">—</option>{positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></F>
              <F label="Why"><textarea name="reason" rows={2} required className={area} /></F>
              <div className="sm:col-span-2"><SubmitButton>Send for approval</SubmitButton></div>
            </ActionForm>
            <details><summary className="cursor-pointer text-[13px] font-semibold text-brand marker:hidden">Raise a warning, probation or improvement plan</summary>
              <ActionForm action={raiseWarning} className="mt-2 grid gap-3 sm:grid-cols-2" resetOnSuccess>
                <F label="Person"><select name="user_id" className={sel} required><option value="">Choose…</option>{(me?.isOwner ? [...org.nodes.keys()].filter((u) => u !== s.uid) : reports).map((u) => <option key={u} value={u}>{org.nodes.get(u)?.name}</option>)}</select></F>
                <F label="Kind"><select name="kind" className={sel}><option value="warning">Warning</option><option value="probation">Probation</option><option value="pip">Improvement plan</option></select></F>
                <F label="Concern"><textarea name="reason" rows={2} required className={area} /></F><F label="Plan (for an improvement plan)"><textarea name="plan" rows={2} className={area} /></F>
                <F label="Review date"><input type="date" name="due_date" className={inp} /></F><div className="self-end"><SubmitButton variant="dark">Record it</SubmitButton></div>
              </ActionForm></details>
            {teamWarn.length > 0 && <ul className="space-y-1 text-[13px]">{teamWarn.map((w) => <li key={w.id} className="flex items-center gap-2"><Badge tone="warn">{w.kind}</Badge><span className="flex-1 truncate">{w.staff_name}: {w.reason}</span>
              <ActionForm action={resolveWarning} className="flex gap-1"><input type="hidden" name="id" value={w.id} /><SubmitButton name="status" value="met" size="sm" variant="outline">Met</SubmitButton><SubmitButton name="status" value="withdrawn" size="sm" variant="outline">Withdraw</SubmitButton></ActionForm></li>)}</ul>}
          </Panel>
        )}

        {canBreak && !bg && (
          <Panel title="Emergency access" action={<Siren className="size-4 text-sale" />}>
            <p className="mb-2 text-[12px] text-muted">For a real emergency only: owner-level access for a short time. The reason is mandatory, every action is marked, and the Owners are told.</p>
            <ActionForm action={startBreakGlass} className="space-y-2"><textarea name="reason" required minLength={15} rows={2} className={area} placeholder="What is the emergency?" /><SubmitButton variant="danger">Start emergency access</SubmitButton></ActionForm>
          </Panel>
        )}
      </div>
      {acc && !pos && !me?.isOwner && <p className="mt-4 text-[12px] text-muted">You don't have a position yet, so this is the basic desk. Ask an Owner to place you.</p>}
    </div>
  );
}

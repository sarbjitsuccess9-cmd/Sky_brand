import Link from "next/link";
import { Download, Trophy } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { query } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { leaderboard, listMetrics, periodOf, scoreHistory } from "@/features/staffv2/scoring";
import { listPositions } from "@/features/staffv2/hierarchy";
import { addInternalReview, recomputeScores, saveBadge, saveTarget, saveWeights } from "@/features/staffv2/actions-scoring";
import { setting } from "@/features/staffv2/settings";
import { area, Check, F, inp, Meter, scoreTone, sel } from "@/features/staffv2/components/ui";

export const metadata = { title: "Scoring" };
export const dynamic = "force-dynamic";
const TABS = [["board", "Leaderboard"], ["reviews", "Reviews"], ["weights", "Formula"], ["targets", "Targets & badges"], ["report", "Monthly report"]] as const;

export default async function ScoringPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("scoring", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : "board";
  const period = /^\d{4}-\d{2}$/.test(sp.period ?? "") ? sp.period! : periodOf();
  const canEdit = await can("scoring", "edit");
  const canExport = await can("scoring", "export");
  const risk = Number(await setting("at_risk_score")) || 60;
  return (
    <div>
      <PageHeader title="Scoring" description="How each person is doing, in the open: customer ratings, speed, follow-through and quality — and how a manager's team lifts or drags them." />
      <LinkTabs items={TABS.map(([k, l]) => ({ key: k, label: l, href: `/admin/scoring?tab=${k}&period=${period}` }))} active={tab} />
      {tab === "board" && <Board period={period} canEdit={canEdit} risk={risk} />}
      {tab === "reviews" && <Reviews canEdit={canEdit} />}
      {tab === "weights" && <Weights canEdit={canEdit} />}
      {tab === "targets" && <Targets canEdit={canEdit} />}
      {tab === "report" && <Report period={period} canExport={canExport} risk={risk} />}
    </div>
  );
}

async function Board({ period, canEdit, risk }: { period: string; canEdit: boolean; risk: number }) {
  const rows = await leaderboard(period);
  const metrics = await listMetrics();
  const badges = await query<{ staff_id: number; label: string }>("SELECT sb.staff_id, b.label FROM sky_staff_badges sb JOIN sky_badges b ON b.badge_key = sb.badge_key WHERE sb.period = ?", [period]).catch(() => []);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <form className="flex items-center gap-2 text-[13px]"><input type="hidden" name="tab" value="board" /><label className="text-muted" htmlFor="period">Month</label><input id="period" type="month" name="period" defaultValue={period} className={`${inp} w-40`} /><button className="h-9 rounded-full bg-ink px-4 text-[12px] font-semibold text-white">Show</button></form>
        {canEdit && <ActionForm action={recomputeScores} className="ml-auto"><SubmitButton size="sm" variant="outline">Recompute now</SubmitButton></ActionForm>}
      </div>
      {rows.length === 0 ? <EmptyState icon={<Trophy className="size-5" />} title="No scores for this month yet" body="Scores are worked out from chats, requests, loans and ratings. Press Recompute now, or wait for tonight's run." /> : (
        <Table head={<><th className={th}>#</th><th className={th}>Person</th><th className={th}>Score</th><th className={th}>Own</th><th className={th}>Team</th>{metrics.filter((m) => m.enabled).map((m) => <th key={m.key} className={`${th} hidden xl:table-cell`}>{m.label.split(" ")[0]}</th>)}<th className={th}>Badges</th></>}>
          {rows.map((r, i) => {
            const m: Record<string, { score: number | null }> = r.metrics ? JSON.parse(r.metrics) : {};
            return (
              <tr key={r.staff_id}><td className={`${td} tabular-nums text-muted`}>{i + 1}</td>
                <td className={td}><b>{r.name}</b> {r.at_risk ? <Badge tone="warn">at risk</Badge> : null}<span className="block text-[12px] text-muted">{[r.position, r.type_name, r.office].filter(Boolean).join(" · ")}</span></td>
                <td className={td}><Meter value={r.score} tone={scoreTone(r.score, risk)} /></td><td className={`${td} tabular-nums`}>{r.own_score != null ? Math.round(r.own_score) : "—"}</td><td className={`${td} tabular-nums`}>{r.team_score != null ? Math.round(r.team_score) : "—"}</td>
                {metrics.filter((x) => x.enabled).map((x) => <td key={x.key} className={`${td} hidden tabular-nums xl:table-cell`}>{m[x.key]?.score != null ? Math.round(m[x.key]!.score!) : "—"}</td>)}
                <td className={td}><span className="flex flex-wrap gap-1">{badges.filter((b) => b.staff_id === r.staff_id).map((b, j) => <Badge key={j} tone="gold">{b.label}</Badge>)}</span></td></tr>
            );
          })}
        </Table>
      )}
    </div>
  );
}

async function Reviews({ canEdit }: { canEdit: boolean }) {
  const staff = await query<{ id: number; name: string }>("SELECT staff_id AS id, (SELECT TRIM(CONCAT(firstname,' ',lastname)) FROM users WHERE id = staff_id) AS name FROM (SELECT user_id AS staff_id FROM sky_staff_org) x ORDER BY name").catch(() => []);
  const feed = await query<{ id: number; kind: string; rating: number | null; comment: string | null; staff: string; by_name: string | null; submitted_at: string | null; status: string }>(
    `SELECT r.id, r.kind, r.rating, r.comment, r.status, r.submitted_at, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS staff, (SELECT TRIM(CONCAT(b.firstname,' ',b.lastname)) FROM users b WHERE b.id = r.reviewer_id) AS by_name
     FROM sky_agent_reviews r JOIN users u ON u.id = r.staff_id WHERE r.status = 'submitted' ORDER BY r.submitted_at DESC LIMIT 60`).catch(() => []);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-2">
        {feed.length === 0 && <EmptyState title="No reviews yet" body="Customers are asked to rate an agent when a chat is closed. Internal and QA reviews you write appear here too." />}
        {feed.map((r) => <div key={r.id} className="rounded-2xl border border-line bg-white p-3 text-[13px]"><p className="flex flex-wrap items-center gap-2"><Badge tone={r.kind === "customer" ? "ok" : "brand"}>{r.kind}</Badge><b>{r.staff}</b><span className="text-gold" aria-label={`${r.rating} stars`}>{"★".repeat(r.rating ?? 0)}<span className="text-line">{"★".repeat(5 - (r.rating ?? 0))}</span></span><span className="ml-auto text-muted">{r.submitted_at ? timeAgo(r.submitted_at) : ""}{r.by_name ? ` · by ${r.by_name}` : ""}</span></p>{r.comment && <p className="mt-1 text-muted">{r.comment}</p>}</div>)}
      </div>
      {canEdit && (
        <Panel title="Write a review">
          <ActionForm action={addInternalReview} className="space-y-3" resetOnSuccess>
            <F label="Person"><select name="staff_id" required className={sel}><option value="">Choose…</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></F>
            <F label="Kind"><select name="kind" className={sel}><option value="internal">Internal (my view)</option><option value="qa">QA audit of a conversation</option></select></F>
            <F label="Stars"><select name="rating" required className={sel}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select></F>
            <F label="What did you see?"><textarea name="comment" required rows={3} className={area} /></F>
            <SubmitButton>Save review</SubmitButton>
          </ActionForm>
        </Panel>
      )}
    </div>
  );
}

async function Weights({ canEdit }: { canEdit: boolean }) {
  const metrics = await listMetrics();
  const total = metrics.filter((m) => m.enabled).reduce((a, m) => a + m.weight, 0);
  const team = await setting("team_weight");
  return (
    <Panel title="Scoring formula" bodyClass="space-y-3">
      <p className="text-[13px] text-muted">Each measure is turned into 0–100 against its target, then averaged by weight (weights are rescaled to 100%; a measure with no data yet is left out). A manager's standing is <b>their own score {100 - Number(team)}% + their team's average {team}%</b> — change that on the <Link href="/admin/positions?tab=rules" className="font-semibold text-brand">Rules</Link> tab.</p>
      <ActionForm action={saveWeights} className="space-y-2">
        <div className="space-y-2">
          {metrics.map((m) => (
            <div key={m.key} className="grid items-center gap-2 rounded-xl border border-line p-3 text-[13px] sm:grid-cols-[1fr_90px_90px_70px]">
              <input type="hidden" name="metric_key" value={m.key} />
              <div><b>{m.label}</b><p className="text-[12px] text-muted">{m.description}</p></div>
              <F label="Weight"><input name={`w_${m.key}`} type="number" step="0.5" min="0" defaultValue={m.weight} disabled={!canEdit} className={inp} /></F>
              <F label="Target"><input name={`t_${m.key}`} type="number" step="0.5" min="0" defaultValue={m.target} disabled={!canEdit} className={inp} /></F>
              <Check name={`on_${m.key}`} label="On" defaultChecked={m.enabled} />
            </div>
          ))}
        </div>
        <p className="text-[12px] text-muted">Weights now add up to {Math.round(total)}.</p>
        {canEdit && <SubmitButton>Save formula</SubmitButton>}
      </ActionForm>
    </Panel>
  );
}

async function Targets({ canEdit }: { canEdit: boolean }) {
  const positions = await listPositions();
  const metrics = await listMetrics();
  const targets = await query<{ position_id: number; metric_key: string; target_value: number }>("SELECT * FROM sky_position_targets").catch(() => []);
  const badges = await query<{ badge_key: string; label: string; description: string | null; rule_type: string; rule_value: number; is_active: number }>("SELECT * FROM sky_badges ORDER BY badge_key").catch(() => []);
  const RULE: Record<string, string> = { min_score: "score of at least", top_n: "in the top", min_csat: "customer rating of at least", min_reviews: "at least this many reviews" };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Targets by position" bodyClass="space-y-3">
        <p className="text-[12px] text-muted">A trainee's response-time target can be gentler than a team lead's. Leave empty to use the formula's default.</p>
        {targets.length > 0 && <ul className="space-y-1 text-[13px]">{targets.map((t) => <li key={`${t.position_id}${t.metric_key}`}><b>{positions.find((p) => p.id === t.position_id)?.name}</b> · {metrics.find((m) => m.key === t.metric_key)?.label}: {Number(t.target_value)}</li>)}</ul>}
        {canEdit && <ActionForm action={saveTarget} className="grid gap-3 sm:grid-cols-3" resetOnSuccess>
          <F label="Position"><select name="position_id" required className={sel}>{positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></F>
          <F label="Measure"><select name="metric_key" className={sel}>{metrics.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select></F>
          <F label="Target" hint="Empty removes it"><input name="target_value" type="number" step="0.5" className={inp} /></F>
          <div className="sm:col-span-3"><SubmitButton size="sm">Save target</SubmitButton></div></ActionForm>}
      </Panel>
      <Panel title="Badges" bodyClass="space-y-3">
        <ul className="space-y-1 text-[13px]">{badges.map((b) => <li key={b.badge_key} className="flex items-center gap-2"><Badge tone={b.is_active ? "gold" : "muted"}>{b.label}</Badge><span className="text-muted">{RULE[b.rule_type]} {Number(b.rule_value)}</span></li>)}</ul>
        {canEdit && <ActionForm action={saveBadge} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
          <F label="Key"><input name="badge_key" required className={inp} placeholder="steady" /></F><F label="Name"><input name="label" required className={inp} /></F>
          <F label="Awarded when"><select name="rule_type" className={sel}><option value="min_score">Score is at least</option><option value="top_n">Rank is in the top</option><option value="min_csat">Customer rating % at least</option><option value="min_reviews">Reviews count at least</option></select></F>
          <F label="Value"><input name="rule_value" type="number" step="0.5" required className={inp} /></F>
          <F label="Description" className="sm:col-span-2"><input name="description" className={inp} /></F>
          <div className="sm:col-span-2"><SubmitButton size="sm">Save badge</SubmitButton></div></ActionForm>}
      </Panel>
    </div>
  );
}

async function Report({ period, canExport, risk }: { period: string; canExport: boolean; risk: number }) {
  const rows = await leaderboard(period);
  const scored = rows.filter((r) => r.score != null);
  const avg = scored.length ? scored.reduce((a, r) => a + Number(r.score), 0) / scored.length : null;
  const history = await Promise.all(scored.slice(0, 5).map(async (r) => ({ r, h: await scoreHistory(r.staff_id, 6) })));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <form className="flex items-center gap-2 text-[13px]"><input type="hidden" name="tab" value="report" /><input type="month" name="period" defaultValue={period} className={`${inp} w-40`} aria-label="Month" /><button className="h-9 rounded-full bg-ink px-4 text-[12px] font-semibold text-white">Show</button></form>
        {canExport && <a href={`/admin/scoring/report?period=${period}`} className="ml-auto inline-flex items-center gap-1 text-[13px] font-semibold text-brand"><Download className="size-4" /> Download CSV</a>}
      </div>
      <Panel title={`Report for ${period}`} bodyClass="space-y-2 text-[13px]">
        <p>{scored.length} people scored · average <b>{avg != null ? Math.round(avg) : "—"}</b> · {rows.filter((r) => r.at_risk).length} at risk (below {risk} or with an open warning) · {rows.filter((r) => Number(r.score) >= 80).length} at 80 or above.</p>
        {history.length > 0 && <><p className="pt-2 font-semibold">Top people, last six months</p><ul className="space-y-1">{history.map(({ r, h }) => <li key={r.staff_id}><b>{r.name}</b> — {h.map((x) => `${x.period.slice(5)}: ${x.score != null ? Math.round(x.score) : "—"}`).join("  ·  ")}</li>)}</ul></>}
      </Panel>
    </div>
  );
}

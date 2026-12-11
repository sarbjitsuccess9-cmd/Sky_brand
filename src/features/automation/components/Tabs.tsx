import Link from "next/link";
import { AlertTriangle, Bot, Download, FlaskConical, Pencil, Play, Plus, Search, Sparkles } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Pager, Panel, StatCard, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { FlagSwitch } from "@/features/admin/components/FlagControls";
import { Badge } from "@/components/ui/Bits";
import { formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { aiStatus } from "../ai";
import { aiSettings } from "../ai/settings";
import { listPrompts } from "../ai/prompts";
import { PROVIDER_MAP } from "../ai/providers";
import { PROVIDERS } from "../ai/types";
import { activatePromptAction, deleteEndpointAction, deleteRuleAction, duplicateRuleAction, resendDeliveryAction, runJobNowAction, savePromptAction, saveAiSettingsAction, setTaskStatusAction, testAiAction, testEndpointAction, toggleJobAction, toggleRuleAction } from "../actions";
import { actionSchema } from "../catalog";
import { safeJson } from "../conditions";
import type { ActionDef } from "../catalog";
import { listAiCalls, listDeliveries, listEndpoints, listEvents, listJobs, listRules, listRuns, listTasks, overview, recentJobRuns, recentTags, PAGE } from "../queries";
import { ActionSwitch, EndpointForm, RotateSecret } from "./Controls";

const when = (d: string | null) => (d ? formatDate(d, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
const TONE: Record<string, "ok" | "warn" | "sale" | "muted" | "brand"> = { ok: "ok", processed: "ok", done: "ok", pending: "warn", processing: "warn", failed: "sale", error: "sale", dead: "sale", skipped: "muted", test: "brand", dry: "muted", waiting: "warn", open: "warn", dismissed: "muted" };
const clip = (s: string | null | undefined, n: number) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s ?? "");
type Sp = Record<string, string | undefined>;

/** A GET filter form: search + optional status select + CSV export link. */
function Filters({ tab, sp, statuses, exportKey, canExport, extra }: { tab: string; sp: Sp; statuses?: string[]; exportKey?: string; canExport?: boolean; extra?: React.ReactNode }) {
  const qs = new URLSearchParams();
  if (sp.q) qs.set("q", sp.q);
  if (sp.status) qs.set("status", sp.status);
  return (
    <form method="get" className="mb-3 flex flex-wrap items-center gap-2">
      <input type="hidden" name="tab" value={tab} />
      <span className="relative min-w-0 flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
        <input name="q" defaultValue={sp.q} placeholder="Search…" aria-label="Search" className={cn(filterInput, "w-full pl-8")} />
      </span>
      {statuses && (
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className={filterInput}>
          <option value="">Any status</option>
          {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      )}
      {extra}
      <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
      {exportKey && canExport && (
        <a href={`/admin/automation/export?what=${exportKey}&${qs}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> CSV</a>
      )}
    </form>
  );
}

const StepSummary = ({ actions }: { actions: ActionDef[] }) => (
  <span className="flex flex-wrap gap-1">{actions.map((a, i) => <Badge key={i} tone="muted">{actionSchema(a.type)?.label ?? a.type}</Badge>)}</span>
);

/* ── Overview ─────────────────────────────────────────────────────────────────────────── */
export async function OverviewTab({ canExport }: { canExport: boolean }) {
  const [o, ai, jobs, ev, runs] = await Promise.all([overview(), aiStatus(), listJobs(), listEvents({ page: 1 }), listRuns({ page: 1 })]);
  const lastJob = jobs.map((j) => j.last_run_at).filter(Boolean).sort().at(-1) ?? null;
  const stale = !lastJob || Date.now() - new Date(lastJob.replace(" ", "T")).getTime() > 15 * 60_000;
  void canExport;
  return (
    <div className="space-y-4">
      {stale && (
        <div className="flex items-start gap-2 rounded-2xl border border-warn/40 bg-warn/5 p-3.5 text-[13px]" data-testid="scheduler-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
          <p><b>The scheduler is not running.</b> Reminders, “chat waiting” alerts and webhook retries need a call to <code>/api/automation/run</code> every minute. Add a cron line: <code className="break-all">* * * * * cd /path/to/Sky_brand &amp;&amp; node --env-file-if-exists=.env.local scripts/automation-run.mjs</code>. You can also press “Run due jobs now” in the Jobs tab.</p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard label="Rules on" value={`${o.rulesOn}/${o.rulesAll}`} tone="brand" href="/admin/automation?tab=rules" />
        <StatCard label="Events (24 h)" value={o.events24.toLocaleString("en-IN")} tone="dark" href="/admin/automation?tab=events" />
        <StatCard label="Rule runs (24 h)" value={o.runs24.toLocaleString("en-IN")} tone="ok" href="/admin/automation?tab=runs" />
        <StatCard label="Run errors (24 h)" value={o.errors24} tone={o.errors24 ? "sale" : "ok"} href="/admin/automation?tab=runs&status=error" />
        <StatCard label="Webhooks failing" value={o.failedHooks + o.deadHooks} tone={o.failedHooks + o.deadHooks ? "sale" : "ok"} href="/admin/automation?tab=webhooks" />
        <StatCard label="Open tasks" value={o.openTasks} tone="warn" href="/admin/automation?tab=tasks" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Panel title="Latest events" action={<Link href="/admin/automation?tab=events" className="text-[12.5px] font-semibold text-brand">All events</Link>}>
          <ul className="divide-y divide-line text-[13px]">
            {ev.rows.slice(0, 8).map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2"><code className="text-[12px] font-semibold">{e.type}</code><Badge tone={TONE[e.status] ?? "muted"}>{e.status}</Badge><span className="text-muted">{e.matched} rule{e.matched === 1 ? "" : "s"}</span><span className="ml-auto text-[12px] text-faint">{timeAgo(e.created_at)}</span></li>
            ))}
            {ev.rows.length === 0 && <li className="py-6 text-center text-muted">No events yet — they appear as people use the site.</li>}
          </ul>
          <h3 className="mb-1 mt-4 text-[12px] font-semibold uppercase tracking-wider text-faint">Latest rule runs</h3>
          <ul className="divide-y divide-line text-[13px]">
            {runs.rows.slice(0, 6).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2"><span className="font-semibold">{r.rule_name ?? `Rule #${r.rule_id}`}</span><Badge tone={TONE[r.status] ?? "muted"}>{r.status}</Badge><span className="text-muted">{r.duration_ms} ms</span><span className="ml-auto text-[12px] text-faint">{timeAgo(r.created_at)}</span></li>
            ))}
            {runs.rows.length === 0 && <li className="py-6 text-center text-muted">No rule has run yet.</li>}
          </ul>
        </Panel>
        <Panel title="AI assistant" action={<Link href="/admin/automation?tab=ai" className="text-[12.5px] font-semibold text-brand">Settings</Link>}>
          <p className="flex items-center gap-2 text-[14px] font-semibold"><Sparkles className="size-4 text-brand" />{ai.on ? <span className="text-ok">On — {PROVIDER_MAP[ai.provider].label}</span> : <span className="text-muted">Off</span>}</p>
          {ai.reason && <p className="mt-1 text-[12.5px] text-muted">{ai.reason}</p>}
          <p className="mt-2 text-[12.5px] text-muted">Today: ₹{ai.spentTodayInr.toFixed(2)} of ₹{ai.budgetInr} · {ai.callsToday} call{ai.callsToday === 1 ? "" : "s"}</p>
          <p className="mt-3 flex items-center gap-2 text-[13px]"><Bot className="size-4 text-muted" /> {o.drafts} AI draft{o.drafts === 1 ? "" : "s"} waiting for staff</p>
          <p className="mt-3 text-[12px] text-faint">Scheduler last ran {lastJob ? timeAgo(lastJob) : "never"}{o.jobsFailed ? ` · ${o.jobsFailed} job(s) failing` : ""}.</p>
        </Panel>
      </div>
    </div>
  );
}

/* ── Rules ────────────────────────────────────────────────────────────────────────────── */
export async function RulesTab({ sp, canEdit, canDelete }: { sp: Sp; canEdit: boolean; canDelete: boolean }) {
  const rows = await listRules({ q: sp.q, state: sp.status });
  return (
    <div>
      <Filters tab="rules" sp={sp} statuses={["on", "off"]} extra={canEdit ? <Link href="/admin/automation/rules/new" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white" data-testid="new-rule"><Plus className="size-3.5" /> New rule</Link> : undefined} />
      <Table head={<><th className={th}>Rule</th><th className={th}>When</th><th className={th}>Then</th><th className={th}>On</th><th className={th}>24 h</th><th className={th} /></>}>
        {rows.map((r) => (
          <tr key={r.id} className="align-top">
            <td className={cn(td, "max-w-[320px]")}>
              <Link href={`/admin/automation/rules/${r.id}`} className="font-semibold text-ink hover:text-brand">{r.name}</Link>
              {r.description && <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{r.description}</p>}
              {r.is_system ? <Badge tone="muted" className="mt-1">built-in</Badge> : null}
            </td>
            <td className={td}><code className="text-[12px]">{r.event_pattern}</code>{r.conditions && <p className="text-[11.5px] text-faint">+ conditions</p>}</td>
            <td className={td}><StepSummary actions={safeJson<ActionDef[]>(r.actions, [])} /></td>
            <td className={td}><ActionSwitch action={toggleRuleAction} fields={{ id: String(r.id) }} enabled={r.enabled === 1} label={r.name} disabled={!canEdit} /></td>
            <td className={cn(td, "whitespace-nowrap tabular-nums")}>{r.runs_24h}{r.errors_24h ? <span className="text-sale"> · {r.errors_24h} err</span> : null}<p className="text-[11.5px] text-faint">{r.last_run_at ? timeAgo(r.last_run_at) : "never run"}</p></td>
            <td className={td}>
              <span className="flex items-center gap-1">
                <Link href={`/admin/automation/rules/${r.id}`} aria-label="Edit rule" className="grid size-8 place-items-center rounded-full hover:bg-mist"><Pencil className="size-3.5" /></Link>
                {canEdit && <ActionForm action={duplicateRuleAction}><input type="hidden" name="id" value={r.id} /><SubmitButton size="xs" variant="ghost">Copy</SubmitButton></ActionForm>}
                {canDelete && <ActionForm action={deleteRuleAction}><input type="hidden" name="id" value={r.id} /><ConfirmButton confirmLabel="Delete?">Delete</ConfirmButton></ActionForm>}
              </span>
            </td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted">No rules match.</td></tr>}
      </Table>
    </div>
  );
}

/* ── Events ───────────────────────────────────────────────────────────────────────────── */
export async function EventsTab({ sp, canExport }: { sp: Sp; canExport: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listEvents({ q: sp.q, status: sp.status, page });
  return (
    <div>
      <Filters tab="events" sp={sp} statuses={["pending", "processing", "processed", "failed"]} exportKey="events" canExport={canExport} />
      <Table head={<><th className={th}>Event</th><th className={th}>Status</th><th className={th}>Rules</th><th className={th}>Who</th><th className={th}>When</th><th className={th}>Data</th></>}>
        {rows.map((e) => (
          <tr key={e.id}>
            <td className={td}><code className="text-[12px] font-semibold">{e.type}</code><p className="text-[11px] text-faint">#{e.id}</p></td>
            <td className={td}><Badge tone={TONE[e.status] ?? "muted"}>{e.status}</Badge>{e.error && <p className="max-w-[200px] text-[11.5px] text-sale">{clip(e.error, 80)}</p>}</td>
            <td className={cn(td, "tabular-nums")}>{e.matched}</td>
            <td className={cn(td, "text-[12px] text-muted")}>{e.actor_role ? `${e.actor_role} #${e.actor_id}` : "system"}</td>
            <td className={cn(td, "whitespace-nowrap text-[12px] text-muted")}>{when(e.created_at)}</td>
            <td className={cn(td, "max-w-[320px]")}><details><summary className="cursor-pointer text-[12px] font-semibold text-brand">{clip(e.payload, 48)}</summary><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-mist p-2 text-[11.5px]">{safePretty(e.payload)}</pre></details></td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted">No events match.</td></tr>}
      </Table>
      <Pager page={page} total={total} pageSize={PAGE} basePath="/admin/automation" params={{ tab: "events", q: sp.q, status: sp.status }} />
    </div>
  );
}
const safePretty = (raw: string | null) => {
  try {
    return JSON.stringify(JSON.parse(raw ?? "{}"), null, 2);
  } catch {
    return raw ?? "";
  }
};

/* ── Runs ─────────────────────────────────────────────────────────────────────────────── */
export async function RunsTab({ sp, canExport }: { sp: Sp; canExport: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listRuns({ q: sp.q, status: sp.status, rule: Number(sp.rule) || undefined, page });
  return (
    <div>
      <Filters tab="runs" sp={sp} statuses={["ok", "error", "skipped", "test"]} exportKey="runs" canExport={canExport} />
      <Table head={<><th className={th}>Rule</th><th className={th}>Event</th><th className={th}>Result</th><th className={th}>Took</th><th className={th}>When</th><th className={th}>What happened</th></>}>
        {rows.map((r) => {
          const steps = safeJson<{ type: string; status: string; message: string }[]>(r.result, []);
          return (
            <tr key={r.id} className="align-top">
              <td className={td}><Link href={`/admin/automation/rules/${r.rule_id}`} className="font-semibold hover:text-brand">{r.rule_name ?? `Rule #${r.rule_id}`}</Link></td>
              <td className={td}><code className="text-[12px]">{r.event_type ?? "—"}</code>{r.event_id ? <p className="text-[11px] text-faint">#{r.event_id}</p> : null}</td>
              <td className={td}><Badge tone={TONE[r.status] ?? "muted"}>{r.status}</Badge></td>
              <td className={cn(td, "whitespace-nowrap tabular-nums text-muted")}>{r.duration_ms} ms</td>
              <td className={cn(td, "whitespace-nowrap text-[12px] text-muted")}>{when(r.created_at)}</td>
              <td className={cn(td, "min-w-[260px]")}>
                <ol className="space-y-0.5 text-[12px]">{steps.map((s, i) => <li key={i} className={s.status === "error" ? "text-sale" : s.status === "skipped" ? "text-muted" : ""}>{i + 1}. {s.message}</li>)}</ol>
              </td>
            </tr>
          );
        })}
        {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted">No runs match.</td></tr>}
      </Table>
      <Pager page={page} total={total} pageSize={PAGE} basePath="/admin/automation" params={{ tab: "runs", q: sp.q, status: sp.status, rule: sp.rule }} />
    </div>
  );
}

/* ── Webhooks ─────────────────────────────────────────────────────────────────────────── */
export async function WebhooksTab({ sp, canEdit, canDelete, canExport }: { sp: Sp; canEdit: boolean; canDelete: boolean; canExport: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const [eps, del] = await Promise.all([listEndpoints(), listDeliveries({ q: sp.q, status: sp.status, endpoint: Number(sp.endpoint) || undefined, page })]);
  return (
    <div className="space-y-4">
      <Panel title="Endpoints">
        <p className="mb-3 text-[12.5px] text-muted">Each call is signed: <code>X-Sky-Signature: t=…,v1=HMAC-SHA256(secret, t + &quot;.&quot; + body)</code>. Personal data (e-mail, phone, ID numbers) is replaced by placeholders before sending. Failed calls retry after 1 min, 5 min, 30 min, 2 h and 6 h.</p>
        <ul className="divide-y divide-line">
          {eps.map((e) => (
            <li key={e.id} className="py-3">
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-[13.5px]">
                  <b>{e.name}</b>
                  <Badge tone={e.enabled ? "ok" : "muted"}>{e.enabled ? "on" : "off"}</Badge>
                  <span className="min-w-0 truncate text-[12px] text-muted">{e.url}</span>
                  <span className="ml-auto text-[12px] text-faint">{e.sent} sent · {e.failed} failing{e.last_at ? ` · last ${timeAgo(e.last_at)}` : ""}</span>
                </summary>
                {canEdit && (
                  <div className="mt-3 space-y-3 rounded-xl bg-mist/60 p-3">
                    <EndpointForm endpoint={e} />
                    <div className="flex flex-wrap items-center gap-2">
                      <ActionForm action={testEndpointAction}><input type="hidden" name="id" value={e.id} /><SubmitButton size="sm" variant="outline"><FlaskConical className="size-3.5" /> Send a test</SubmitButton></ActionForm>
                      <RotateSecret id={e.id} />
                      {canDelete && <ActionForm action={deleteEndpointAction}><input type="hidden" name="id" value={e.id} /><ConfirmButton confirmLabel="Delete it and its log?">Delete</ConfirmButton></ActionForm>}
                    </div>
                  </div>
                )}
              </details>
            </li>
          ))}
          {eps.length === 0 && <li className="py-4 text-[13px] text-muted">No endpoints yet. Add one below, then pick it in a rule&apos;s “Call a webhook” step — or give it event patterns to receive events automatically.</li>}
        </ul>
        {canEdit && <div className="mt-3 border-t border-line pt-3"><h3 className="mb-2 text-[13px] font-semibold">Add an endpoint</h3><EndpointForm /></div>}
      </Panel>
      <Panel title="Delivery log" bodyClass="p-3">
        <Filters tab="webhooks" sp={sp} statuses={["pending", "ok", "failed", "dead"]} exportKey="deliveries" canExport={canExport} />
        <Table head={<><th className={th}>Event</th><th className={th}>Endpoint</th><th className={th}>Status</th><th className={th}>Tries</th><th className={th}>Answer</th><th className={th}>When</th><th className={th} /></>}>
          {del.rows.map((d) => (
            <tr key={d.id} className="align-top">
              <td className={td}><code className="text-[12px] font-semibold">{d.event_type}</code>{d.is_test ? <Badge tone="brand" className="ml-1">test</Badge> : null}<p className="text-[11px] text-faint">#{d.id}</p></td>
              <td className={cn(td, "text-[12.5px]")}>{d.endpoint_name ?? `#${d.endpoint_id}`}</td>
              <td className={td}><Badge tone={TONE[d.status] ?? "muted"}>{d.status}</Badge>{d.next_attempt_at && d.status === "failed" && <p className="text-[11px] text-faint">retry {timeAgo(d.next_attempt_at).replace("ago", "").trim() || "soon"}</p>}</td>
              <td className={cn(td, "tabular-nums")}>{d.attempts}</td>
              <td className={cn(td, "max-w-[260px] text-[12px]")}>{d.response_code ? <b>{d.response_code}</b> : null} {clip(d.error ?? d.response_snippet, 90)}{d.duration_ms != null && <span className="text-faint"> · {d.duration_ms} ms</span>}</td>
              <td className={cn(td, "whitespace-nowrap text-[12px] text-muted")}>{when(d.created_at)}</td>
              <td className={td}>
                <details><summary className="cursor-pointer text-[12px] font-semibold text-brand">Body</summary><pre className="mt-1 max-h-40 w-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-mist p-2 text-[11px]">{safePretty(d.body)}</pre></details>
                {canEdit && (d.status === "failed" || d.status === "dead") && <ActionForm action={resendDeliveryAction}><input type="hidden" name="id" value={d.id} /><SubmitButton size="xs" variant="outline">Send again</SubmitButton></ActionForm>}
              </td>
            </tr>
          ))}
          {del.rows.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">Nothing delivered yet.</td></tr>}
        </Table>
        <Pager page={page} total={del.total} pageSize={PAGE} basePath="/admin/automation" params={{ tab: "webhooks", q: sp.q, status: sp.status }} />
      </Panel>
    </div>
  );
}

/* ── AI ───────────────────────────────────────────────────────────────────────────────── */
export async function AiTab({ sp, canEdit, canSettingsEdit, canExport }: { sp: Sp; canEdit: boolean; canSettingsEdit: boolean; canExport: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const [st, s, prompts, calls] = await Promise.all([aiStatus(), aiSettings(), listPrompts(), listAiCalls({ q: sp.q, status: sp.status, page })]);
  const keys = [...new Set(prompts.map((p) => p.prompt_key))];
  const pct = st.budgetInr ? Math.min(100, (st.spentTodayInr / st.budgetInr) * 100) : 0;
  const sel = "h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-brand";
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Status">
          <p className={cn("flex items-center gap-2 text-[16px] font-bold", st.on ? "text-ok" : "text-muted")} data-testid="ai-status"><Sparkles className="size-4" /> {st.on ? `On — ${PROVIDER_MAP[st.provider].label}, ${st.model}` : "Off"}</p>
          {st.reason && <p className="mt-1 text-[13px] text-muted">{st.reason}</p>}
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-mist"><div className={cn("h-full rounded-full", pct > 85 ? "bg-sale" : "bg-brand")} style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 text-[12px] text-muted">Today ₹{st.spentTodayInr.toFixed(2)} of ₹{st.budgetInr} budget · {st.callsToday} of {st.callCap} calls (cost is an estimate)</p>
          <ul className="mt-4 space-y-3 border-t border-line pt-3 text-[13px]">
            <li className="flex items-center justify-between gap-3"><span><b>AI assistant</b> — master switch &amp; kill switch<br /><span className="text-[12px] text-muted">Suggested replies for staff. Off = nothing leaves the server.</span></span><FlagSwitch flagKey="ai_assistant" label="AI assistant mode" enabled={st.flagOn} disabled={!canSettingsEdit} /></li>
            <li className="flex items-center justify-between gap-3"><span><b>Auto-reply to FAQ chats</b><br /><span className="text-[12px] text-muted">Answers simple questions while nobody has replied; hands over to a person when unsure. Also needs the rule “answer simple FAQ questions”.</span></span><FlagSwitch flagKey="ai_auto_reply" label="AI auto-reply" enabled={st.autoReplyFlag} disabled={!canSettingsEdit} /></li>
          </ul>
          {canEdit && <ActionForm action={testAiAction} className="mt-3"><SubmitButton size="sm" variant="outline"><Play className="size-3.5" /> Test the connection</SubmitButton></ActionForm>}
          <p className="mt-3 text-[12px] text-faint">Every request is cleaned of e-mail addresses, phone numbers, PAN/GSTIN/Aadhaar-like numbers and token links first. Keys are read from the server environment only: ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY.</p>
        </Panel>
        <Panel title="Provider & limits">
          <ActionForm action={saveAiSettingsAction} className="space-y-3">
            <label className="block text-[13px]"><span className="mb-1 block text-[12px] font-semibold text-muted">Provider</span>
              <select name="provider" defaultValue={s.provider} className={sel} disabled={!canEdit}>
                {PROVIDERS.map((p) => {
                  const pr = PROVIDER_MAP[p];
                  const has = pr.envKey ? Boolean(process.env[pr.envKey]) : true;
                  return <option key={p} value={p}>{pr.label}{pr.envKey ? (has ? " — key found" : ` — ${pr.envKey} not set`) : ""}</option>;
                })}
              </select>
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["anthropic", "openai", "gemini"] as const).map((p) => (
                <label key={p} className="block text-[12px]"><span className="mb-1 block font-semibold text-muted">{PROVIDER_MAP[p].label.split(" ")[0]} model</span><input name={`${p}_model`} defaultValue={s[`${p}_model` as "anthropic_model"]} className={sel} disabled={!canEdit} /></label>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="block text-[12px]"><span className="mb-1 block font-semibold text-muted">Daily budget (₹)</span><input name="daily_budget_inr" type="number" min={0} step="1" defaultValue={s.daily_budget_inr} className={sel} disabled={!canEdit} /></label>
              <label className="block text-[12px]"><span className="mb-1 block font-semibold text-muted">Daily call limit</span><input name="daily_call_cap" type="number" min={0} defaultValue={s.daily_call_cap} className={sel} disabled={!canEdit} /></label>
              <label className="block text-[12px]"><span className="mb-1 block font-semibold text-muted">Max tokens / answer</span><input name="max_tokens" type="number" min={50} max={4000} defaultValue={s.max_tokens} className={sel} disabled={!canEdit} /></label>
              <label className="block text-[12px]"><span className="mb-1 block font-semibold text-muted">Auto-reply confidence ≥</span><input name="auto_reply_min_confidence" type="number" min={0.5} max={1} step="0.05" defaultValue={s.auto_reply_min_confidence} className={sel} disabled={!canEdit} /></label>
              <label className="block text-[12px]"><span className="mb-1 block font-semibold text-muted">Auto-replies per chat</span><input name="auto_reply_max_per_chat" type="number" min={1} max={10} defaultValue={s.auto_reply_max_per_chat} className={sel} disabled={!canEdit} /></label>
            </div>
            {canEdit && <SubmitButton variant="dark">Save AI settings</SubmitButton>}
          </ActionForm>
        </Panel>
      </div>

      <Panel title="Prompts (versioned)">
        <p className="mb-3 text-[12.5px] text-muted">Saving creates a new version and makes it active; every call in the log records the version it used. Placeholders such as <code>{"{{transcript}}"}</code> are filled by the app.</p>
        <div className="space-y-2">
          {keys.map((k) => {
            const versions = prompts.filter((p) => p.prompt_key === k);
            const active = versions.find((v) => v.is_active) ?? versions[0]!;
            return (
              <details key={k} className="rounded-xl border border-line">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 p-3 text-[13.5px]"><b>{active.title}</b><code className="text-[11.5px] text-muted">{k}</code><Badge tone="brand">v{active.version} active</Badge><span className="text-[12px] text-faint">{versions.length} version{versions.length === 1 ? "" : "s"}</span></summary>
                <div className="border-t border-line p-3">
                  {canEdit ? (
                    <ActionForm action={savePromptAction} className="space-y-2">
                      <input type="hidden" name="prompt_key" value={k} />
                      <input name="title" defaultValue={active.title} className={sel} aria-label="Title" />
                      <label className="block text-[12px] font-semibold text-muted">Instructions to the model<textarea name="system_text" defaultValue={active.system_text} rows={6} className="mt-1 w-full rounded-lg border border-line px-2.5 py-2 text-[12.5px] font-normal text-ink" /></label>
                      <label className="block text-[12px] font-semibold text-muted">Message template<textarea name="user_template" defaultValue={active.user_template} rows={4} className="mt-1 w-full rounded-lg border border-line px-2.5 py-2 font-mono text-[12px] font-normal text-ink" /></label>
                      <div className="flex flex-wrap items-center gap-2"><input name="max_tokens" type="number" defaultValue={active.max_tokens} className={cn(sel, "w-28")} aria-label="Max tokens" /><input name="note" placeholder="What changed? (optional)" className={cn(sel, "min-w-0 flex-1")} /><SubmitButton size="sm" variant="dark">Save as new version</SubmitButton></div>
                    </ActionForm>
                  ) : <pre className="whitespace-pre-wrap text-[12px]">{active.system_text}</pre>}
                  <ul className="mt-3 divide-y divide-line text-[12.5px]">
                    {versions.map((v) => (
                      <li key={v.id} className="flex items-center gap-2 py-1.5"><b>v{v.version}</b><span className="text-muted">{when(v.created_at)}</span><span className="min-w-0 flex-1 truncate text-faint">{v.note}</span>{v.is_active ? <Badge tone="ok">active</Badge> : canEdit ? <ActionForm action={activatePromptAction}><input type="hidden" name="prompt_key" value={k} /><input type="hidden" name="version" value={v.version} /><SubmitButton size="xs" variant="outline">Make active</SubmitButton></ActionForm> : null}</li>
                    ))}
                  </ul>
                </div>
              </details>
            );
          })}
        </div>
      </Panel>

      <Panel title="Call log" bodyClass="p-3">
        <Filters tab="ai" sp={sp} statuses={["ok", "failed"]} exportKey="ai" canExport={canExport} />
        <Table head={<><th className={th}>Purpose</th><th className={th}>Model</th><th className={th}>Prompt</th><th className={th}>Tokens</th><th className={th}>Cost ≈</th><th className={th}>Time</th><th className={th}>Result</th><th className={th}>When</th></>}>
          {calls.rows.map((c) => (
            <tr key={c.id}>
              <td className={td}><b className="text-[12.5px]">{c.purpose}</b>{c.ref_type && <p className="text-[11px] text-faint">{c.ref_type} #{c.ref_id}</p>}</td>
              <td className={cn(td, "text-[12px]")}>{c.provider}<p className="text-faint">{c.model}</p></td>
              <td className={cn(td, "text-[12px] text-muted")}>{c.prompt_key ? `${c.prompt_key} v${c.prompt_version}` : "—"}</td>
              <td className={cn(td, "tabular-nums text-[12px]")}>{c.tokens_in}→{c.tokens_out}{c.redactions ? <p className="text-faint">{c.redactions} redacted</p> : null}</td>
              <td className={cn(td, "tabular-nums text-[12px]")}>₹{Number(c.cost_inr).toFixed(3)}</td>
              <td className={cn(td, "tabular-nums text-[12px]")}>{c.latency_ms} ms</td>
              <td className={td}><Badge tone={c.ok ? "ok" : "sale"}>{c.ok ? "ok" : "failed"}</Badge>{c.error && <p className="max-w-[200px] text-[11.5px] text-sale">{clip(c.error, 70)}</p>}</td>
              <td className={cn(td, "whitespace-nowrap text-[12px] text-muted")}>{when(c.created_at)}</td>
            </tr>
          ))}
          {calls.rows.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-muted">No AI calls yet.</td></tr>}
        </Table>
        <Pager page={page} total={calls.total} pageSize={PAGE} basePath="/admin/automation" params={{ tab: "ai", q: sp.q, status: sp.status }} />
      </Panel>
    </div>
  );
}

/* ── Jobs ─────────────────────────────────────────────────────────────────────────────── */
export async function JobsTab({ canEdit }: { canEdit: boolean }) {
  const [jobs, runs] = await Promise.all([listJobs(), recentJobRuns(12)]);
  return (
    <div className="space-y-4">
      <Panel title="Scheduled jobs" action={canEdit ? <ActionForm action={runJobNowAction}><input type="hidden" name="job_key" value="" /><SubmitButton size="sm" variant="dark"><Play className="size-3.5" /> Run due jobs now</SubmitButton></ActionForm> : undefined}>
        <p className="mb-3 text-[12.5px] text-muted">An outside clock calls the runner every minute: <code>POST /api/automation/run</code> with header <code>x-automation-secret</code>, or <code>node scripts/automation-run.mjs</code> from cron. Each job runs when its next time has come.</p>
        <Table head={<><th className={th}>Job</th><th className={th}>Every</th><th className={th}>On</th><th className={th}>Last run</th><th className={th}>Next</th><th className={th} /></>}>
          {jobs.map((j) => (
            <tr key={j.id} className="align-top">
              <td className={cn(td, "max-w-[340px]")}><b className="text-[13px]">{j.label}</b><p className="text-[11.5px] text-faint"><code>{j.job_key}</code> — {j.description}</p></td>
              <td className={td}>
                {canEdit ? (
                  <ActionForm action={toggleJobAction} className="flex items-center gap-1"><input type="hidden" name="job_key" value={j.job_key} /><input type="hidden" name="enabled" value={j.enabled} /><input name="every_minutes" type="number" min={1} defaultValue={j.every_minutes} className="h-8 w-20 rounded-lg border border-line px-2 text-[12.5px]" aria-label="Minutes" /><span className="text-[11.5px] text-muted">min</span><SubmitButton size="xs" variant="ghost">Set</SubmitButton></ActionForm>
                ) : `${j.every_minutes} min`}
              </td>
              <td className={td}><ActionSwitch action={toggleJobAction} fields={{ job_key: j.job_key }} enabled={j.enabled === 1} label={j.label} disabled={!canEdit} /></td>
              <td className={cn(td, "text-[12px]")}>{j.last_run_at ? <><Badge tone={j.last_status === "ok" ? "ok" : "sale"}>{j.last_status}</Badge> {timeAgo(j.last_run_at)}<p className="max-w-[240px] text-[11.5px] text-muted">{clip(j.last_result, 90)}</p></> : <span className="text-faint">never</span>}</td>
              <td className={cn(td, "whitespace-nowrap text-[12px] text-muted")}>{j.enabled ? (j.next_run_at ? when(j.next_run_at) : "next call") : "—"}</td>
              <td className={td}>{canEdit && <ActionForm action={runJobNowAction}><input type="hidden" name="job_key" value={j.job_key} /><SubmitButton size="xs" variant="outline">Run now</SubmitButton></ActionForm>}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Recent job runs">
        <ul className="divide-y divide-line text-[12.5px]">
          {runs.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-x-3 py-1.5"><code className="font-semibold">{r.job_key}</code><Badge tone={r.status === "ok" ? "ok" : "sale"}>{r.status}</Badge><span className="min-w-0 flex-1 truncate text-muted">{r.result ?? r.error}</span><span className="text-faint">{r.duration_ms} ms · {timeAgo(r.started_at)}</span></li>)}
          {runs.length === 0 && <li className="py-4 text-muted">Nothing has run yet.</li>}
        </ul>
      </Panel>
    </div>
  );
}

/* ── Tasks & tags ─────────────────────────────────────────────────────────────────────── */
export async function TasksTab({ sp, canEdit }: { sp: Sp; canEdit: boolean }) {
  const [tasks, tags] = await Promise.all([listTasks({ status: sp.status ?? "open", q: sp.q }), recentTags()]);
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <Filters tab="tasks" sp={{ ...sp, status: sp.status ?? "open" }} statuses={["open", "done", "dismissed"]} />
        <Table head={<><th className={th}>Task</th><th className={th}>Priority</th><th className={th}>Assigned</th><th className={th}>Due</th><th className={th} /></>}>
          {tasks.map((t) => (
            <tr key={t.id} className="align-top">
              <td className={cn(td, "max-w-[340px]")}>{t.link ? <Link href={t.link} className="font-semibold hover:text-brand">{t.title}</Link> : <b>{t.title}</b>}{t.body && <p className="text-[12px] text-muted">{clip(t.body, 120)}</p>}</td>
              <td className={td}><Badge tone={t.priority === "high" ? "sale" : t.priority === "low" ? "muted" : "brand"}>{t.priority}</Badge></td>
              <td className={cn(td, "text-[12.5px]")}>{t.staff_name || <span className="text-faint">unassigned</span>}</td>
              <td className={cn(td, "whitespace-nowrap text-[12px] text-muted")}>{when(t.due_at)}</td>
              <td className={td}>{canEdit && (t.status === "open" ? (
                <span className="flex gap-1"><ActionForm action={setTaskStatusAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="done" /><SubmitButton size="xs" variant="ok">Done</SubmitButton></ActionForm><ActionForm action={setTaskStatusAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="dismissed" /><SubmitButton size="xs" variant="ghost">Dismiss</SubmitButton></ActionForm></span>
              ) : <ActionForm action={setTaskStatusAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="open" /><SubmitButton size="xs" variant="outline">Re-open</SubmitButton></ActionForm>)}</td>
            </tr>
          ))}
          {tasks.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted">No tasks here. Rules with a “Create a staff task” step fill this list.</td></tr>}
        </Table>
      </div>
      <Panel title="Latest tags from rules">
        <ul className="divide-y divide-line text-[12.5px]">
          {tags.map((g, i) => <li key={i} className="py-1.5"><Badge tone="brand">{g.tag}</Badge> <span className="text-muted">{g.entity_type} #{g.entity_id}</span><p className="text-[11px] text-faint">{g.rule_name} · {timeAgo(g.created_at)}</p></li>)}
          {tags.length === 0 && <li className="py-3 text-muted">No tags yet.</li>}
        </ul>
      </Panel>
    </div>
  );
}

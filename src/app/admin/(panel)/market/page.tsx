import Link from "next/link";
import { Activity, Database, Eye, Gauge } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { flag } from "@/features/admin/flags";
import { PageHeader, Panel, StatCard, Table, td, th, LinkTabs } from "@/features/admin/components/AdminUI";
import { ActionForm, AutoSubmitSelect, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge } from "@/components/ui/Bits";
import { Field, Input } from "@/components/ui/Form";
import { getConfig, getDisplayConfig } from "@/features/market/config";
import { activeKeyframes, mapRevision, platformNow, realIndex, recentMapHistory, storedDisplay } from "@/features/market/map";
import { MapEditor } from "@/features/market/components/MapEditor";
import { dayDrill, listSeries, marketSnapshot, marketStats, recentRuns, seriesTicks } from "@/features/market/queries";
import { purgeIllustrative, refreshNow, saveDisplaySettings, saveIndexSettings, saveTicker } from "@/features/market/actions";
import { arrow, DISCLAIMER, DAY, DOWN, fmtLevel, fmtPct, fmtStamp, METRIC_LABEL, METRICS, PANELS, UP } from "@/features/market/shared";
import { MarketChart } from "@/features/market/components/MarketChart";
import { Heatmap } from "@/features/market/components/Heatmap";
import { Ticker } from "@/features/market/components/Ticker";
import { MarketSwitch } from "@/features/market/components/MarketSwitch";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Sky market" };
export const dynamic = "force-dynamic";

const TABS = [
  { key: "overview", label: "Chart & drill-down" },
  { key: "map", label: "Map the chart" },
  { key: "switches", label: "On / off switches" },
  { key: "index", label: "Index & refresh" },
  { key: "ticker", label: "Ticker & sectors" },
  { key: "export", label: "Export" },
];
const col = (v: number) => (v > 0.05 ? UP : v < -0.05 ? DOWN : undefined);

export default async function AdminMarketPage({ searchParams }: { searchParams: Promise<{ tab?: string; series?: string; day?: string }> }) {
  await requirePermission("market", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "overview";
  const [canEdit, canDelete, canExport] = await Promise.all([can("market", "edit"), can("market", "delete"), can("market", "export")]);
  const [snap, stats, runs, cfg, list, globalOn, panelOn] = await Promise.all([
    marketSnapshot(), marketStats(), recentRuns(6), getConfig(), listSeries(), flag("market_chart"),
    Promise.all(PANELS.map(async (p) => [p.key, await flag(p.flag, true)] as const)),
  ]);
  const panels = Object.fromEntries(panelOn);
  const tabs = TABS.map((t) => ({ key: t.key, label: t.label, href: `/admin/market?tab=${t.key}` }));
  const lastReal = stats.real ? "real activity" : "illustrative only";

  return (
    <div>
      <PageHeader
        eyebrow="Insight"
        title="Sky market"
        description="The platform activity index shown in the users' panels and on /market. Switch it, define it, drill into it."
        actions={<Link href="/market" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold hover:border-ink"><Eye className="size-4" /> Open public page</Link>}
      />
      <p role="note" className="mb-4 rounded-2xl border border-line bg-mist px-4 py-2.5 text-[13px] font-medium">{DISCLAIMER}</p>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Chart for users" value={globalOn ? "On" : "Off"} hint={globalOn ? "Visible in the allowed panels" : "Hidden for everyone"} icon={<Eye className="size-4" />} tone={globalOn ? "ok" : "sale"} />
        <StatCard label="Index now" value={snap.index ? fmtLevel(snap.index.value) : "—"} hint={snap.index ? <span style={{ color: col(snap.index.chg24) }}>{arrow(snap.index.chg24)} {fmtPct(snap.index.chg24)} in 24 h · {fmtPct(snap.index.chg7)} in 7 d</span> : "no data yet"} icon={<Gauge className="size-4" />} />
        <StatCard label="Last refresh" value={snap.lastRun ? timeAgo(snap.lastRun.at) : "never"} hint={snap.lastRun ? `${snap.lastRun.mode} · ${snap.lastRun.status}${snap.quiet ? " · quiet platform" : ""}` : "runs hourly, or on demand"} icon={<Activity className="size-4" />} tone="warn" />
        <StatCard label="Stored points" value={stats.total.toLocaleString("en-IN")} hint={`${stats.series} series · ${stats.real.toLocaleString("en-IN")} real, ${stats.seed.toLocaleString("en-IN")} illustrative · ${lastReal}`} icon={<Database className="size-4" />} tone="dark" />
      </div>

      <LinkTabs items={tabs} active={tab} />

      {tab === "overview" && <Overview sp={sp} snap={snap} list={list} />}
      {tab === "map" && <MapTab canEdit={canEdit} />}

      {tab === "switches" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Turn the Sky market chart off for everyone">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[14px] font-semibold">Sky market chart (global)</p>
                <p className="mt-0.5 text-[13px] text-muted">Off hides the card in every panel and makes /market disappear (it returns “not found”). The numbers keep being collected, so turning it on again shows an unbroken chart.</p>
                <p className="mt-1 font-mono text-[11px] text-faint">flag(&quot;market_chart&quot;)</p>
              </div>
              <MarketSwitch flagKey="market_chart" label="Sky market chart" enabled={globalOn} disabled={!canEdit} />
            </div>
          </Panel>
          <Panel title="Per panel" bodyClass="p-0">
            <ul className="divide-y divide-line">
              {PANELS.map((p) => (
                <li key={p.key} className="flex items-center justify-between gap-4 px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold">{p.label}</p>
                    <p className="font-mono text-[11px] text-faint">flag(&quot;{p.flag}&quot;){!globalOn ? " · global switch is off, so this has no effect yet" : ""}</p>
                  </div>
                  <MarketSwitch flagKey={p.flag} label={p.label} enabled={panels[p.key] ?? true} disabled={!canEdit} />
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      {tab === "index" && (
        <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
          <Panel title="Index definition and refresh">
            <ActionForm action={saveIndexSettings} className="space-y-5">
              <fieldset disabled={!canEdit} className="space-y-5">
                <div>
                  <p className="mb-2 text-[13px] font-semibold">Weights (0–100) — how much each kind of activity moves the overall index</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {METRICS.map((m) => <Field key={m} label={METRIC_LABEL[m]}><Input name={`w_${m}`} type="number" min={0} max={100} defaultValue={cfg.weights[m]} inputMode="numeric" /></Field>)}
                  </div>
                  <p className="mt-1.5 text-[12px] text-muted">A metric with no activity at all in the base period is skipped automatically and the others share its weight.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Look-back window (hours)" hint="Each hourly level sums this many hours."><Input name="window_hours" type="number" min={6} max={336} defaultValue={cfg.windowHours} /></Field>
                  <Field label="Smoothing (0.05 smooth – 1 raw)" hint="Share of the new level taken each hour."><Input name="smoothing" type="number" step="0.05" min={0.05} max={1} defaultValue={cfg.smoothing} /></Field>
                  <Field label="Base period (days)" hint="Defines what 100 means (frozen until rebuilt)."><Input name="base_days" type="number" min={7} max={180} defaultValue={cfg.baseDays} /></Field>
                  <Field label="History to compute (days)" hint="First run and “Rebuild history”."><Input name="backfill_days" type="number" min={7} max={120} defaultValue={cfg.backfillDays} /></Field>
                  <Field label="Refresh every (minutes)" hint="Server aggregation; pages refresh it lazily."><Input name="refresh_minutes" type="number" min={5} max={1440} defaultValue={cfg.refreshMinutes} /></Field>
                  <Field label="Open page re-reads every (seconds)" hint="0 = never. Minimum 15."><Input name="client_refresh_sec" type="number" min={0} max={3600} defaultValue={cfg.clientRefreshSec} /></Field>
                  <Field label="Quiet-platform threshold (events)" hint="Below this much real activity the illustrative curve continues."><Input name="min_activity" type="number" min={0} max={10000} defaultValue={cfg.minActivity} /></Field>
                  <Field label="Ticker length (items)" hint="Most items shown in the strip."><Input name="ticker_max" type="number" min={0} max={20} defaultValue={cfg.tickerMax} /></Field>
                </div>
                {canEdit && <SubmitButton>Save settings</SubmitButton>}
              </fieldset>
            </ActionForm>
          </Panel>
          <div className="space-y-4">
            <Panel title="Refresh">
              <p className="mb-3 text-[13px] text-muted">The index refreshes by itself every {cfg.refreshMinutes} minutes (when someone opens a page showing it) and via <code className="rounded bg-mist px-1">POST /api/market/refresh</code> for cron.</p>
              <div className="flex flex-wrap gap-2">
                <ActionForm action={refreshNow}><SubmitButton variant="dark" size="sm">Refresh now</SubmitButton></ActionForm>
                <ActionForm action={refreshNow}><input type="hidden" name="rebuild" value="1" /><ConfirmButton confirmLabel="Re-draw all history?">Rebuild history</ConfirmButton></ActionForm>
                {canDelete && <ActionForm action={purgeIllustrative}><ConfirmButton confirmLabel="Delete starter data?">Remove illustrative data</ConfirmButton></ActionForm>}
              </div>
              <p className="mt-2 text-[12px] text-muted">Rebuild re-computes the last {cfg.backfillDays} days with today&rsquo;s weights and a fresh base. Removing illustrative data only works once real history exists.</p>
            </Panel>
            <Panel title="Recent runs" bodyClass="p-0">
              <ul className="divide-y divide-line text-[13px]">
                {runs.map((r) => (
                  <li key={r.id} className="px-4 py-2.5">
                    <p className="flex items-center gap-2"><Badge tone={r.status === "ok" ? "ok" : r.status === "failed" ? "sale" : "warn"}>{r.status}</Badge><span className="font-semibold">{r.mode}</span><span className="text-muted">{timeAgo(r.started_at)}</span></p>
                    {r.note && <p className="mt-0.5 text-[12px] text-muted">{r.note}</p>}
                  </li>
                ))}
                {!runs.length && <li className="px-4 py-3 text-muted">No run yet.</li>}
              </ul>
            </Panel>
          </div>
        </div>
      )}

      {tab === "ticker" && (
        <div>
          <div className="mb-4"><Ticker items={snap.ticker} /></div>
          <Panel title="Ticker items and sector list" bodyClass="p-0">
            <ActionForm action={saveTicker}>
              <fieldset disabled={!canEdit}>
                <Table head={<><th className={th}>Series</th><th className={th}>Kind</th><th className={th}>In ticker</th><th className={th}>Shown in map</th><th className={th}>Order</th><th className={th}>Data</th></>}>
                  {list.map((s) => (
                    <tr key={s.series}>
                      <td className={td}><span className="font-semibold">{s.label}</span><span className="block font-mono text-[11px] text-faint">{s.series}</span></td>
                      <td className={td}>{s.kind}</td>
                      <td className={td}><input type="checkbox" name={`t:${s.series}`} value="1" defaultChecked={s.ticker === 1} className="size-5 accent-brand" aria-label={`${s.label} in ticker`} /></td>
                      <td className={td}>{s.series === "index" ? <span className="text-muted">always</span> : <input type="checkbox" name={`e:${s.series}`} value="1" defaultChecked={s.enabled === 1} className="size-5 accent-brand" aria-label={`${s.label} in map`} />}</td>
                      <td className={td}><input name={`o:${s.series}`} type="number" min={0} max={999} defaultValue={s.sort_order} className="h-9 w-20 rounded-lg border border-line px-2" aria-label={`${s.label} order`} /></td>
                      <td className={td}>{s.source === "seed" ? <Badge tone="muted">illustrative</Badge> : <Badge tone="ok">real</Badge>}</td>
                    </tr>
                  ))}
                </Table>
                {canEdit && <div className="border-t border-line p-4"><SubmitButton>Save ticker and sectors</SubmitButton></div>}
              </fieldset>
            </ActionForm>
          </Panel>
          <p className="mt-2 text-[12px] text-muted">The ticker shows ticked items in order, up to {cfg.tickerMax}. Sectors found automatically are picked from real orders; unticking one in the map hides it everywhere.</p>
        </div>
      )}

      {tab === "export" && (
        <Panel title="Export hourly data (CSV)">
          {canExport ? (
            <form action="/admin/market/export" method="get" className="flex flex-wrap items-end gap-3">
              <Field label="Series">
                <select name="series" className="h-11 w-64 max-w-full rounded-xl border border-line bg-white px-3 text-[15px]">
                  <option value="index">Overall index</option>
                  <option value="all">Everything (all series)</option>
                  {list.filter((s) => s.kind !== "index").map((s) => <option key={s.series} value={s.series}>{s.label} ({s.kind})</option>)}
                </select>
              </Field>
              <Field label="Last (days)"><Input name="days" type="number" min={1} max={365} defaultValue={30} className="w-28" /></Field>
              <SubmitButton variant="dark" size="md">Download CSV</SubmitButton>
            </form>
          ) : <p className="text-[13px] text-muted">You can view this page but not export. Ask for the “export” permission on Sky market.</p>}
          <p className="mt-3 text-[12px] text-muted">Columns: series, label, kind, hour, index value, raw (unsmoothed) level, orders, GMV (₹), sign-ups, searches, visits, illustrative (yes = starter history, not real activity). Each export is recorded in the audit log.</p>
        </Panel>
      )}
    </div>
  );
}

async function Overview({ sp, snap, list }: { sp: { series?: string; day?: string }; snap: Awaited<ReturnType<typeof marketSnapshot>>; list: Awaited<ReturnType<typeof listSeries>> }) {
  const series = list.some((s) => s.series === sp.series) ? sp.series! : "index";
  const label = list.find((s) => s.series === series)?.label ?? "Sky Brand activity index";
  const ticks = await seriesTicks(series, Date.now() - 120 * DAY);
  const day = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : null;
  const drill = day ? await dayDrill(series, day) : null;
  const seedUntil = ticks.filter((t) => t.seed).at(-1)?.t ?? null;
  const base = `/admin/market?tab=overview&series=${encodeURIComponent(series)}`;
  return (
    <div className="space-y-4">
      <Panel
        title={label}
        action={
          <form method="get" action="/admin/market" className="flex items-center gap-2">
            <input type="hidden" name="tab" value="overview" />
            <AutoSubmitSelect name="series" defaultValue={series} aria-label="Series" className="max-w-[220px]">
              {list.filter((s) => s.enabled === 1 || s.series === series).map((s) => <option key={s.series} value={s.series}>{s.kind === "index" ? "Overall index" : `${s.label} (${s.kind})`}</option>)}
            </AutoSubmitSelect>
          </form>
        }
      >
        {ticks.length ? <MarketChart points={ticks} seedUntil={seedUntil} drillBase={base} defaultRange="30D" title={label} /> : <p className="py-10 text-center text-[13px] text-muted">No ticks for this series yet.</p>}
        <p className="mt-2 text-[12px] text-muted">Click a candle or point to see what happened that day. Use the arrow keys to move along the line, Enter to drill down.</p>
      </Panel>

      {drill && (
        <Panel title={`Drill-down · ${label} · ${day}`} action={<Link href={base} className="text-[12px] font-semibold text-brand">Close</Link>}>
          <Table head={<><th className={th}>Hour</th><th className={th}>Index</th><th className={th}>Raw level</th><th className={th}>Orders</th><th className={th}>GMV</th><th className={th}>Sign-ups</th><th className={th}>Searches</th><th className={th}>Visits</th></>}>
            {drill.hours.map((h) => (
              <tr key={h.t}><td className={td}>{fmtStamp(h.t)}{h.seed && <Badge tone="muted" className="ml-1.5">illustrative</Badge>}</td><td className={`${td} tabular-nums`}>{fmtLevel(h.v)}</td><td className={`${td} tabular-nums`}>{fmtLevel(h.a)}</td><td className={`${td} tabular-nums`}>{h.orders}</td><td className={`${td} tabular-nums`}>₹{Math.round(h.gmv).toLocaleString("en-IN")}</td><td className={`${td} tabular-nums`}>{h.signups}</td><td className={`${td} tabular-nums`}>{h.searches}</td><td className={`${td} tabular-nums`}>{h.visits}</td></tr>
            ))}
            {!drill.hours.length && <tr><td className={td} colSpan={8}>No ticks on that day.</td></tr>}
          </Table>
          {series === "index" && drill.sectors.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-[13px] font-semibold">What contributed that day</h3>
              <Table head={<><th className={th}>Sector</th><th className={th}>Kind</th><th className={th}>Orders</th><th className={th}>GMV</th><th className={th}>Sign-ups</th><th className={th}>Searches</th><th className={th}>Visits</th><th className={th}>Index move</th></>}>
                {drill.sectors.map((s) => {
                  const mv = s.first_v ? (Number(s.last_v) / Number(s.first_v) - 1) * 100 : 0;
                  return <tr key={s.series}><td className={td}><Link href={`/admin/market?tab=overview&series=${encodeURIComponent(s.series)}&day=${day}`} className="font-semibold hover:text-brand">{s.label}</Link></td><td className={td}>{s.kind}</td><td className={`${td} tabular-nums`}>{s.orders}</td><td className={`${td} tabular-nums`}>₹{Math.round(Number(s.gmv)).toLocaleString("en-IN")}</td><td className={`${td} tabular-nums`}>{s.signups}</td><td className={`${td} tabular-nums`}>{s.searches}</td><td className={`${td} tabular-nums`}>{s.visits}</td><td className={`${td} tabular-nums font-semibold`} style={{ color: col(mv) }}>{arrow(mv)} {fmtPct(mv)}</td></tr>;
                })}
              </Table>
            </div>
          )}
        </Panel>
      )}

      <Panel title="Sector heat map" action={<span className="text-[12px] text-muted">Click a tile to chart that sector</span>}>
        <Heatmap tiles={snap.tiles} drillBase="/admin/market?tab=overview" />
      </Panel>
    </div>
  );
}

const MAP_FROM_DAYS = 45;
async function MapTab({ canEdit }: { canEdit: boolean }) {
  const nowMs = await platformNow();
  const [keys, rev, dcfg, real, stored, history] = await Promise.all([
    activeKeyframes(), mapRevision(), getDisplayConfig(), realIndex(nowMs - MAP_FROM_DAYS * DAY), storedDisplay(nowMs - MAP_FROM_DAYS * DAY), recentMapHistory(8),
  ]);
  return (
    <div className="space-y-4">
      <p role="note" className="rounded-2xl border border-line bg-white px-4 py-3 text-[13px] text-muted">
        <b className="text-ink">What this does.</b> Users see one line: the <b>real</b> index, unless you map it here. Draw a path (time &rarr; level), hold a level for a while, or pause the line. Users&rsquo; line then glides to your path slowly and naturally &mdash;
        never faster than the caps below, with a tiny bounded wobble &mdash; and hours users have already seen are never rewritten unless you tick &ldquo;re-draw history&rdquo;. Every change is written to the audit log. <b>Reset to real</b> returns everyone to the real data.
      </p>
      <MapEditor nowMs={nowMs} real={real} stored={stored} keys={keys} cfg={dcfg} rev={rev} canEdit={canEdit} />
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Panel title="Display rules">
          <ActionForm action={saveDisplaySettings} className="space-y-4">
            <fieldset disabled={!canEdit} className="space-y-4">
              <label className="flex items-start gap-3 text-[14px]"><input type="checkbox" name="map_enabled" value="1" defaultChecked={dcfg.mapEnabled} className="mt-0.5 size-5 accent-brand" /><span><b>Apply the map</b><span className="block text-[12.5px] text-muted">Off = users see the real index only (the keyframes are kept). Switching takes effect from this hour on; the line glides, it does not jump.</span></span></label>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Max change per hour (%)" hint="Speed cap on every hour."><Input name="max_step_pct" type="number" step="0.1" min={0.2} max={5} defaultValue={dcfg.maxStepPct} /></Field>
                <Field label="Max change per 24 h (%)" hint="Longer-horizon cap."><Input name="max_day_pct" type="number" step="1" min={2} max={60} defaultValue={dcfg.maxDayPct} /></Field>
                <Field label="Natural wobble (±%)" hint="Tiny bounded noise on mapped parts."><Input name="noise_pct" type="number" step="0.05" min={0} max={1.5} defaultValue={dcfg.noisePct} /></Field>
              </div>
              {canEdit && <SubmitButton>Save display rules</SubmitButton>}
            </fieldset>
          </ActionForm>
        </Panel>
        <Panel title="Recent map changes" bodyClass="p-0">
          <ul className="divide-y divide-line text-[13px]">
            {history.map((h) => (
              <li key={h.id} className="px-4 py-2.5">
                <p className="flex flex-wrap items-center gap-2"><Badge tone={h.status === "active" ? "ok" : "muted"}>{h.status}</Badge><span className="font-semibold">{h.kind}</span>{h.value !== null && <span className="tabular-nums">{fmtLevel(Number(h.value))}</span>}</p>
                <p className="text-[12px] text-muted">{h.at.slice(0, 16)}{h.until ? ` → ${h.until.slice(0, 16)}` : ""} · {h.cleared_at ? `cleared ${timeAgo(h.cleared_at)}` : `saved ${timeAgo(h.updated_at)}`}</p>
              </li>
            ))}
            {!history.length && <li className="px-4 py-3 text-muted">Nothing mapped yet.</li>}
          </ul>
          <p className="border-t border-line px-4 py-2.5 text-[12px] text-muted">The full before/after of every save is in the <Link href="/admin/audit" className="font-semibold text-brand">audit log</Link> (module market).</p>
        </Panel>
      </div>
    </div>
  );
}

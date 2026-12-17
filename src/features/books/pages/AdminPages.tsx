import Link from "next/link";
import { HBarList, LineSeriesChart } from "@/features/admin/components/Charts";
import { ActionForm, Badge, Empty, Field, Filters, FormGrid, Money, Pager, Panel, StatCard, StatusBadge, SubmitButton, Table, inputCls, q1, selectCls, selSm, td, th } from "../components/kit";
import { oversight, payoutLiabilities, platformRevenue, refundsRegister } from "../admin";
import { allConfig } from "../config";
import { allRates } from "../tax";
import { addRateAction, saveConfigAction } from "../actions";
import { FILING_KINDS, FILING_STATUSES, FILING_STATUS_LABEL, MONTHS, currentFy, fmtDate, fyLabel, fyOptions, inr, todayISO } from "../types";
import { FilingTable } from "./Filings";
import { pageNo, type Ctx } from "./ctx";

function FySelect({ base, path, fy }: { base: string; path: string; fy: number }) {
  return <form action={`${base}/${path}`} className="mb-4 flex items-center gap-2"><select name="fy" defaultValue={String(fy)} className={selSm}>{fyOptions(6).map((y) => <option key={y} value={y}>{fyLabel(y)}</option>)}</select><button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Show</button></form>;
}

export async function Revenue({ base, sp }: Ctx) {
  const fy = Number(q1(sp.fy)) || currentFy();
  const r = await platformRevenue(fy);
  const months = Array.from({ length: 12 }, (_, i) => { const m = ((3 + i) % 12) + 1; return `${m >= 4 ? fy : fy + 1}-${String(m).padStart(2, "0")}`; });
  return (
    <>
      <FySelect base={base} path="revenue" fy={fy} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Collected (incl. GST)" value={<Money v={r.totals.total} dp={0} />} tone="ok" /><StatCard label="Revenue before GST" value={<Money v={r.totals.base} dp={0} />} /><StatCard label="GST collected" value={<Money v={r.totals.gst} dp={0} />} tone="warn" /><StatCard label="Held for customers" value={<Money v={r.held.total} dp={0} />} hint={`${r.held.count} ad-wallet / creator top-up(s) - not revenue`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="By purpose">{r.byPurpose.length ? <HBarList items={r.byPurpose.map((x) => ({ label: x.label, value: x.total, sub: `${x.count} sale(s)` }))} format={(v) => inr(v)} /> : <p className="py-4 text-center text-[13px] text-muted">No paid payments in {fyLabel(fy)}.</p>}</Panel>
        <Panel title="By plan">{r.byPlan.length ? <HBarList color="#7c5cff" items={r.byPlan.map((x) => ({ label: x.label, value: x.total, sub: `${x.count} sale(s)` }))} format={(v) => inr(v)} /> : <p className="py-4 text-center text-[13px] text-muted">No plan sales yet.</p>}</Panel>
      </div>
      <Panel title="Month by month" className="mt-4"><LineSeriesChart labels={months.map((m) => MONTHS[Number(m.slice(5)) - 1]!)} series={[{ name: "Collected", values: months.map((m) => r.byMonth.find((x) => x.ym === m)?.total ?? 0), color: "#12b76a" }, { name: "Before GST", values: months.map((m) => r.byMonth.find((x) => x.ym === m)?.base ?? 0), color: "#0a6ad8" }]} format={(v) => `₹${v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : Math.round(v)}`} /></Panel>
      <div className="mt-4"><Table head={<><th className={th}>Purpose</th><th className={`${th} text-right`}>Sales</th><th className={`${th} text-right`}>Before GST</th><th className={`${th} text-right`}>GST</th><th className={`${th} text-right`}>Total</th></>}>
        {r.byPurpose.map((x) => <tr key={x.key}><td className={td}>{x.label}</td><td className={`${td} text-right`}>{x.count}</td><td className={`${td} text-right`}><Money v={x.base} /></td><td className={`${td} text-right`}><Money v={x.gst} /></td><td className={`${td} text-right font-semibold`}><Money v={x.total} /></td></tr>)}
      </Table></div>
      <p className="mt-2 text-[12px] text-muted">From paid platform payments. The same numbers are posted into Sky&apos;s books by purpose (plans, courses, experts, ads, partners, network).</p>
    </>
  );
}

export async function Payouts({ base }: Ctx) {
  const l = await payoutLiabilities();
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3"><StatCard label="Owed out right now" value={<Money v={l.total} dp={0} />} tone="sale" hint="requested, approved or accrued - not yet paid" /></div>
      <Table head={<><th className={th}>What</th><th className={`${th} text-right`}>Open items</th><th className={`${th} text-right`}>Amount</th><th className={th}>Oldest</th><th className={th}></th></>}>
        {l.rows.map((x) => <tr key={x.key}><td className={`${td} font-medium`}>{x.label}</td><td className={`${td} text-right`}>{x.count}</td><td className={`${td} text-right font-semibold`}><Money v={x.open} /></td><td className={td}>{fmtDate(x.oldest) || "-"}</td><td className={td}><Link href={x.link} className="font-semibold text-brand">Open desk</Link></td></tr>)}
      </Table>
      <p className="mt-3 text-[12px] text-muted">When a payout is marked paid it is posted to the books automatically (cash out, liability cleared). Creator payouts also carry Sky&apos;s platform fee as income. See the <Link href={`${base}/reports?r=bs`} className="font-semibold text-brand">balance sheet</Link> for the posted liability.</p>
    </>
  );
}

export async function Refunds({ base, sp }: Ctx) {
  const fy = Number(q1(sp.fy)) || currentFy();
  const rows = await refundsRegister(fy);
  const total = rows.filter((r) => ["refunded", "paid", "approved"].includes(r.status)).reduce((s, r) => s + r.amount, 0);
  const KIND = { payment: "Payment refunded", ad_balance: "Ad balance", marketplace: "Shop return" } as const;
  return (
    <>
      <FySelect base={base} path="refunds" fy={fy} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3"><StatCard label="Refunded / approved" value={<Money v={total} dp={0} />} tone="warn" /><StatCard label="Entries" value={rows.length} /></div>
      {rows.length === 0 ? <Empty title="No refunds or returns" body={`Nothing in ${fyLabel(fy)}.`} /> : (
        <Table head={<><th className={th}>Date</th><th className={th}>Type</th><th className={th}>Who</th><th className={th}>Reason</th><th className={`${th} text-right`}>Amount</th><th className={th}>Status</th></>}>
          {rows.map((r) => <tr key={r.key}><td className={`${td} whitespace-nowrap`}>{fmtDate(r.date)}</td><td className={td}><Badge tone="muted">{KIND[r.kind]}</Badge></td><td className={td}>{r.who}</td><td className={`${td} max-w-[280px] truncate text-muted`}>{r.reason}</td><td className={`${td} text-right font-semibold`}><Money v={r.amount} /></td><td className={td}><StatusBadge s={r.status} /></td></tr>)}
        </Table>
      )}
    </>
  );
}

export async function Oversight({ base, sp }: Ctx) {
  const f = { q: q1(sp.q), status: q1(sp.status), kind: q1(sp.kind), fy: Number(q1(sp.fyf)) || undefined, overdue: q1(sp.overdue) === "1", page: pageNo(sp.page) };
  const o = await oversight(f);
  const byStatus = FILING_STATUSES.map((s) => ({ s, n: o.stats.by.filter((r) => r.status === s).reduce((x, r) => x + Number(r.n), 0) }));
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4"><StatCard label="All filings" value={o.stats.total} /><StatCard label="Open" value={o.stats.open} tone="warn" /><StatCard label="Overdue" value={o.stats.overdue} tone="sale" href={`${base}/oversight?overdue=1`} /><StatCard label="Estimated tax / refunds" value={<Money v={o.stats.tax} dp={0} />} hint={`${inr(o.stats.refund)} refunds`} tone="ok" /></div>
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">{byStatus.map((x) => <Link key={x.s} href={`${base}/oversight?status=${x.s}`} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[12.5px] font-semibold ring-1 ring-line hover:ring-ink">{FILING_STATUS_LABEL[x.s]} <b className="ml-1">{x.n}</b></Link>)}</div>
      <Filters action={`${base}/oversight`} q={f.q}>
        <select name="kind" defaultValue={f.kind} className={selSm}><option value="">All kinds</option>{FILING_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
        <select name="status" defaultValue={f.status} className={selSm}><option value="">Any status</option><option value="open">Open</option>{FILING_STATUSES.map((s) => <option key={s} value={s}>{FILING_STATUS_LABEL[s]}</option>)}</select>
        <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="overdue" value="1" defaultChecked={f.overdue} className="size-4 accent-brand" /> Overdue</label>
      </Filters>
      <FilingTable base={base} rows={o.rows} owners />
      <Pager page={f.page} total={o.total} pageSize={30} basePath={`${base}/oversight`} params={{ q: f.q, status: f.status, kind: f.kind, overdue: f.overdue ? "1" : "" }} />
      <h2 className="mb-2 mt-6 font-display text-[16px] font-bold">CA cases (Documents)</h2>
      {o.cases.length === 0 ? <p className="text-[13px] text-muted">No ITR / return cases have been handed to Sky CAs yet.</p> : (
        <Table head={<><th className={th}>Case</th><th className={th}>Client</th><th className={th}>Type</th><th className={th}>Status</th><th className={th}>Due</th><th className={th}>Fee</th></>}>
          {o.cases.map((c) => <tr key={c.code}><td className={td}><Link href={`/admin/documents?q=${c.code}`} className="font-mono text-[12px] font-semibold text-brand">{c.code}</Link><span className="block max-w-[260px] truncate">{c.title}</span></td><td className={td}>{c.client_name ?? `#${c.client_id}`}</td><td className={td}>{c.type_code}</td><td className={td}>{c.status.replace(/_/g, " ")}</td><td className={td}>{fmtDate(c.due_at) || "-"}</td><td className={td}>{c.fee ? inr(c.fee) : "-"} <span className="text-[11px] text-muted">{c.fee_status}</span></td></tr>)}
        </Table>
      )}
    </>
  );
}

export async function Rates({ base }: Ctx) {
  const [cfg, rates] = await Promise.all([allConfig(), allRates()]);
  const get = (k: string) => cfg.find((c) => c.cfg_key === k)?.cfg_value ?? "";
  const groups = ["slab", "surcharge", "param", "tds"];
  return (
    <>
      <Panel title="Who gets books, and reminders" className="mb-4">
        <ActionForm action={saveConfigAction}>
          <FormGrid>
            <Field label="Highest plan price that includes books (₹)" hint="Plans priced above this - and contact-only plans - see the upgrade screen instead."><input name="maxPlanPrice" inputMode="numeric" defaultValue={get("max_plan_price")} className={inputCls} /></Field>
            <Field label="Remind days before due date" hint="Comma separated, e.g. 7,3,1,0"><input name="reminderDays" defaultValue={get("reminder_days")} className={inputCls} /></Field>
            <Field label="Disclaimer shown on every estimate"><input name="disclaimer" defaultValue={get("disclaimer")} maxLength={500} className={inputCls} /></Field>
          </FormGrid>
          <p className="mt-2 text-[12px] text-muted">The member switch lives in Flags (books_member).</p>
          <div className="mt-3"><SubmitButton>Save</SubmitButton></div>
        </ActionForm>
      </Panel>
      <Panel title="Add or change a rate" className="mb-4">
        <p className="mb-3 text-[13px] text-muted">A new row with a later start date replaces the older one from that day on - older rows stay for earlier years. Use the same group, regime, band, key and lower bound as the row you are replacing.</p>
        <ActionForm action={addRateAction} resetOnSuccess>
          <FormGrid cols={4}>
            <Field label="Kind"><select name="group" className={selectCls} defaultValue="slab"><option value="slab">Income-tax slab</option><option value="surcharge">Surcharge step</option><option value="param">Parameter (rebate, std deduction…)</option><option value="tds">TDS section</option></select></Field>
            <Field label="Regime"><select name="regime" className={selectCls} defaultValue="new"><option value="new">New</option><option value="old">Old</option><option value="">Not regime specific</option></select></Field>
            <Field label="Band (slabs)"><select name="band" className={selectCls} defaultValue="general"><option value="general">General</option><option value="senior">Senior</option><option value="super_senior">Super senior</option><option value="">-</option></select></Field>
            <Field label="Key (parameter / TDS section)"><input name="key" maxLength={40} className={inputCls} /></Field>
            <Field label="From (lower bound ₹)"><input name="lower" inputMode="decimal" defaultValue="0" className={inputCls} /></Field>
            <Field label="Up to (₹, blank = no limit)"><input name="upper" inputMode="decimal" className={inputCls} /></Field>
            <Field label="Rate %"><input name="rate" inputMode="decimal" defaultValue="0" className={inputCls} /></Field>
            <Field label="Amount (params)"><input name="amount" inputMode="decimal" defaultValue="0" className={inputCls} /></Field>
            <Field label="Label"><input name="label" required maxLength={160} className={inputCls} /></Field>
            <Field label="Effective from"><input type="date" name="from" required defaultValue={todayISO()} className={inputCls} /></Field>
            <Field label="Source note" className="sm:col-span-2"><input name="note" maxLength={200} placeholder="Finance Act 2026, section …" className={inputCls} /></Field>
          </FormGrid>
          <div className="mt-3"><SubmitButton>Save rate</SubmitButton></div>
        </ActionForm>
      </Panel>
      {groups.map((g) => (
        <details key={g} className="mb-3 rounded-2xl border border-line bg-white">
          <summary className="cursor-pointer px-4 py-3 text-[14px] font-semibold capitalize">{g === "tds" ? "TDS sections" : g === "param" ? "Parameters" : g === "slab" ? "Income-tax slabs" : "Surcharge"} <span className="font-normal text-muted">({rates.filter((r) => r.group_key === g).length})</span></summary>
          <div className="overflow-x-auto border-t border-line"><table className="w-full min-w-[640px] text-[12.5px]"><thead className="bg-mist/60"><tr>{["Regime", "Band", "Key", "From", "To", "Rate %", "Amount", "Effective", "Label"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{rates.filter((r) => r.group_key === g).map((r, i) => <tr key={i}><td className={td}>{r.regime}</td><td className={td}>{r.band}</td><td className={td}>{r.key_name}</td><td className={`${td} tabular-nums`}>{Number(r.lower_amt).toLocaleString("en-IN")}</td><td className={`${td} tabular-nums`}>{r.upper_amt === null ? "-" : Number(r.upper_amt).toLocaleString("en-IN")}</td><td className={td}>{Number(r.rate)}</td><td className={`${td} tabular-nums`}>{Number(r.amount) ? Number(r.amount).toLocaleString("en-IN") : ""}</td><td className={`${td} whitespace-nowrap`}>{r.effective_from}{r.effective_to ? ` → ${r.effective_to}` : ""}</td><td className={td}>{r.label}</td></tr>)}</tbody></table></div>
        </details>
      ))}
      <p className="text-[12px] text-muted">Every change here is written to the audit log. <Link href={`${base}/calendar`} className="font-semibold text-brand">Calendar</Link> due dates come from the due-date rules table.</p>
    </>
  );
}

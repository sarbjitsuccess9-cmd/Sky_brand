import Link from "next/link";
import { ActionForm, Badge, Empty, LinkTabs, StatCard, SubmitButton, q1, selSm } from "../components/kit";
import { listDeadlines, syncDeadlines } from "../filings";
import { deadlineStatusAction } from "../actions";
import { DEADLINE_CATEGORY_LABEL, MONTHS, currentFy, daysUntil, fmtDate, fyLabel, fyOptions } from "../types";
import type { Ctx } from "./ctx";

export async function Calendar({ a, base, sp, disclaimer }: Ctx) {
  const fy = Number(q1(sp.fy)) || currentFy();
  const cat = q1(sp.cat);
  await syncDeadlines(a.owner, fy);
  const all = await listDeadlines(a.owner, { fy, limit: 400 });
  const rows = cat ? all.filter((d) => d.category === cat) : all;
  const pending = all.filter((d) => d.status === "pending");
  const overdue = pending.filter((d) => daysUntil(d.due_date) < 0);
  const soon = pending.filter((d) => { const n = daysUntil(d.due_date); return n >= 0 && n <= 14; });
  const cats = [{ key: "", label: "All" }, ...Object.entries(DEADLINE_CATEGORY_LABEL).filter(([k]) => all.some((d) => d.category === k)).map(([key, label]) => ({ key, label }))];
  const months = [...new Set(rows.map((d) => d.due_date.slice(0, 7)))];
  const kindFor = (c: string) => (c === "itr" ? "itr" : c === "tds" ? "tds" : c === "advance_tax" ? "advance_tax" : c === "roc" ? "roc" : "other");
  return (
    <>
      <div className="mb-4 grid grid-cols-3 gap-3"><StatCard label="Overdue" value={overdue.length} tone="sale" /><StatCard label="Next 14 days" value={soon.length} tone="warn" /><StatCard label="Still pending" value={pending.length} /></div>
      <form action={`${base}/calendar`} className="mb-3 flex flex-wrap items-center gap-2"><select name="fy" defaultValue={String(fy)} className={selSm}>{fyOptions().map((y) => <option key={y} value={y}>{fyLabel(y)}</option>)}</select><button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Show</button></form>
      <LinkTabs active={cat} items={cats.map((c) => ({ ...c, href: `${base}/calendar?fy=${fy}${c.key ? `&cat=${c.key}` : ""}` }))} />
      {rows.length === 0 ? <Empty title="No due dates" body="Set your GST and tax profile in Settings and your calendar fills in. We remind you 7, 3 and 1 day before, and on the day." action={<Link href={`${base}/settings`} className="rounded-full bg-brand px-5 py-2 text-[13px] font-semibold text-white">Open settings</Link>} /> : (
        <div className="space-y-5">
          {months.map((m) => (
            <section key={m}>
              <h2 className="mb-2 font-display text-[15px] font-bold">{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}</h2>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
                {rows.filter((d) => d.due_date.startsWith(m)).map((d) => { const n = daysUntil(d.due_date); return (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div className="min-w-0"><p className="truncate text-[14px] font-semibold">{d.form_code} <span className="font-normal text-muted">· {d.period_label}</span></p><p className="text-[12.5px] text-muted">{d.title}</p></div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12.5px] tabular-nums">{fmtDate(d.due_date)}</span>
                      {d.status === "pending" ? <Badge tone={n < 0 ? "sale" : n <= 7 ? "warn" : "muted"}>{n < 0 ? `${-n} day${n === -1 ? "" : "s"} overdue` : n === 0 ? "due today" : `${n} day${n === 1 ? "" : "s"}`}</Badge> : <Badge tone={d.status === "filed" ? "ok" : "muted"}>{d.status}</Badge>}
                      {d.filing_id ? <Link href={`${base}/filings/${d.filing_id}`} className="text-[12.5px] font-semibold text-brand">Open filing</Link> : d.status === "pending" && <Link href={`${base}/filings?new=1&kind=${["gst"].includes(d.category) ? (d.form_code.toLowerCase().includes("3b") ? "gstr3b" : d.form_code.toLowerCase().includes("gstr-9") ? "gstr9" : "gstr1") : kindFor(d.category)}&deadline=${d.id}&period=${encodeURIComponent(d.period_label)}&fy=${d.fy}&due=${d.due_date}`} className="text-[12.5px] font-semibold text-brand">Start filing</Link>}
                      <ActionForm action={deadlineStatusAction} className="flex gap-1"><input type="hidden" name="id" value={d.id} />
                        {d.status !== "filed" && <SubmitButton size="xs" variant="ok" name="status" value="filed">Filed</SubmitButton>}
                        {d.status === "pending" && <SubmitButton size="xs" variant="ghost" name="status" value="skipped">Not for me</SubmitButton>}
                        {d.status !== "pending" && <SubmitButton size="xs" variant="ghost" name="status" value="pending">Undo</SubmitButton>}
                      </ActionForm>
                    </div>
                  </li>
                ); })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className="mt-4 text-[12px] text-muted">Due dates come from a dated rules table and can be extended by the government - check the portal. {disclaimer}</p>
    </>
  );
}

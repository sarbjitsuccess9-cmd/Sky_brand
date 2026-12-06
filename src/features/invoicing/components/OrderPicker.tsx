"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, CheckCircle2, Layers, Loader2, PackageSearch, Search, ShoppingBag, XCircle, Zap } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { statusLabel } from "@/features/orders/status";
import { billOrderAction, listOrdersAction } from "../actions";
import { fmtDate, formatMoney } from "../money";
import type { OrderBillRow } from "../types";
import { Seg, inputCls, useDebounced } from "./ui";

type Run = { id: number; code: string; state: "wait" | "run" | "ok" | "err" | "ask"; msg?: string; invoiceId?: number; no?: string | null };
const custKey = (o: OrderBillRow) => (o.customerMobile.replace(/\D/g, "") || o.customerEmail.toLowerCase() || o.customerName.toLowerCase());
const blockedStatus = (s: number) => s === 5;

/** "Create from orders": pick real orders → one merged bill, or one bill per order (bulk with live progress). */
export function OrderPicker({ base, isAdmin, label = "Create from orders", className }: { base: string; isAdmin: boolean; label?: string; className?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 250);
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [billed, setBilled] = useState<"unbilled" | "billed" | "all">("unbilled");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: OrderBillRow[]; total: number }>({ rows: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<Map<number, OrderBillRow>>(new Map());
  const [inclusive, setInclusive] = useState(true);
  const [mode, setMode] = useState<"issue" | "draft">("issue");
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  const filters = useMemo(() => ({ q: dq, status: status === "" ? null : Number(status), from: from || undefined, to: to || undefined, billed, source: source || undefined }), [dq, status, from, to, billed, source]);
  useEffect(() => setPage(1), [filters]);
  useEffect(() => {
    if (!open) return;
    let off = false;
    setLoading(true);
    void listOrdersAction({ ...filters, page, pageSize: 15 }).then((r) => {
      if (off) return;
      setLoading(false);
      if ("error" in r) return setErr(r.error);
      setErr("");
      setData(r);
    });
    return () => { off = true; };
  }, [open, filters, page]);

  const rows = data.rows;
  const selectable = rows.filter((o) => !blockedStatus(o.status));
  const selected = [...sel.values()];
  const sameCustomer = new Set(selected.map(custKey)).size <= 1;
  const toggle = (o: OrderBillRow) => setSel((m) => { const n = new Map(m); if (n.has(o.id)) n.delete(o.id); else n.set(o.id, o); return n; });
  const allOnPage = selectable.length > 0 && selectable.every((o) => sel.has(o.id));

  const runBulk = useCallback(async (list: { id: number; code: string }[], confirmIds: Set<number> = new Set()) => {
    setRunning(true);
    stop.current = false;
    setRuns((prev) => (prev && confirmIds.size ? prev.map((r) => (confirmIds.has(r.id) ? { ...r, state: "wait", msg: undefined } : r)) : list.map((o) => ({ id: o.id, code: o.code, state: "wait" as const }))));
    for (const o of list) {
      if (stop.current) break;
      setRuns((p) => p?.map((r) => (r.id === o.id ? { ...r, state: "run" } : r)) ?? p);
      const r = await billOrderAction(o.id, { issue: mode === "issue", inclusive, confirmRebill: confirmIds.has(o.id) });
      setRuns((p) => p?.map((x) => (x.id !== o.id ? x : r.ok ? { ...x, state: "ok", invoiceId: r.id, no: r.invoiceNo } : { ...x, state: r.path === "rebill" ? "ask" : "err", msg: r.error })) ?? p);
    }
    setRunning(false);
    router.refresh();
  }, [mode, inclusive, router]);

  const billAllUnbilled = async () => {
    setLoading(true);
    const r = await listOrdersAction({ ...filters, billed: "unbilled", page: 1, pageSize: 500 });
    setLoading(false);
    if ("error" in r) return setErr(r.error);
    const list = r.rows.filter((o) => o.status !== 5 && o.status !== 6);
    if (!list.length) return setErr("Nothing left to bill — every matching order already has a bill (or was cancelled/returned).");
    if (!confirm(`Create ${mode === "issue" ? "and issue " : "draft "}${list.length} bills, one per order? Cancelled and returned orders are skipped.`)) return;
    void runBulk(list);
  };

  const done = runs?.filter((r) => r.state === "ok").length ?? 0;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn("inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[13.5px] font-semibold text-white transition hover:bg-night-2 active:scale-95", className)}>
        <ShoppingBag className="size-4" /> {label}
      </button>
      <Sheet open={open} onClose={() => !running && setOpen(false)} title="Create bills from orders">
        {runs ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[14px] font-semibold">{running ? "Creating bills…" : `Done — ${done} of ${runs.length} bills created`}</p>
              {running ? <button className="text-[13px] font-semibold text-sale" onClick={() => (stop.current = true)}>Stop</button> : null}
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-ok transition-all duration-500" style={{ width: `${(runs.filter((r) => r.state === "ok" || r.state === "err").length / runs.length) * 100}%` }} /></div>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {runs.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-3.5 py-2.5 text-[13.5px]">
                  {r.state === "ok" ? <CheckCircle2 className="size-4 shrink-0 text-ok" /> : r.state === "err" ? <XCircle className="size-4 shrink-0 text-sale" /> : r.state === "ask" ? <AlertTriangle className="size-4 shrink-0 text-gold" /> : r.state === "run" ? <Loader2 className="size-4 shrink-0 animate-spin text-brand" /> : <span className="size-4 shrink-0 rounded-full border border-line" />}
                  <span className="min-w-0 flex-1"><b className="font-mono text-[12.5px]">{r.code}</b>{r.state === "ok" ? <> → <Link className="font-semibold text-brand" href={`${base}/${r.invoiceId}`}>{r.no ?? "Draft bill"}</Link></> : r.msg ? <span className="block truncate text-[12.5px] text-muted">{r.msg}</span> : null}</span>
                  {r.state === "ask" ? <button className="rounded-full bg-gold/15 px-3 py-1 text-[12px] font-semibold text-gold" onClick={() => void runBulk([{ id: r.id, code: r.code }], new Set([r.id]))}>Bill again</button> : null}
                </li>
              ))}
            </ul>
            {!running ? (
              <div className="flex gap-2">
                <button className="h-11 rounded-full bg-brand px-5 text-[13.5px] font-semibold text-white" onClick={() => { setRuns(null); setSel(new Map()); }}>Back to orders</button>
                <button className="h-11 rounded-full border border-line px-5 text-[13.5px] font-semibold" onClick={() => { setOpen(false); setRuns(null); router.push(base); }}>See all bills</button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3 pb-24">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" /><input className={cn(inputCls, "pl-9")} placeholder="Search order code, customer, mobile" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-2">
              <select className={cn(inputCls, "h-10")} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Order status">
                <option value="">Any status</option>{[0, 1, 2, 3, 4, 5, 6].map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
              </select>
              {isAdmin ? (
                <select className={cn(inputCls, "h-10")} value={source} onChange={(e) => setSource(e.target.value)} aria-label="Order source"><option value="">Marketplace + storefronts</option><option value="marketplace">Marketplace</option><option value="storefront">Storefronts</option><option value="sky_mlm">MLM shop</option><option value="all">Everything</option></select>
              ) : <span />}
              <input type="date" className={cn(inputCls, "h-10")} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
              <input type="date" className={cn(inputCls, "h-10")} value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
            </div>
            <Seg value={billed} onChange={setBilled} items={[{ id: "unbilled", label: "Not yet billed" }, { id: "billed", label: "Billed" }, { id: "all", label: "All" }]} />
            <div className="flex items-center justify-between rounded-xl bg-mist px-3.5 py-2.5 text-[13px]">
              <span>Order prices include GST <span className="text-muted">(we split it out)</span></span>
              <LiquidToggle checked={inclusive} onChange={setInclusive} label="Order prices include GST" />
            </div>
            {err ? <p role="alert" className="rounded-xl bg-sale/10 px-3.5 py-2.5 text-[13px] text-sale">{err}</p> : null}

            <div className="flex items-center justify-between text-[12.5px] text-muted">
              <button className="font-semibold text-brand" onClick={() => setSel((m) => { const n = new Map(m); if (allOnPage) selectable.forEach((o) => n.delete(o.id)); else selectable.forEach((o) => n.set(o.id, o)); return n; })}>{allOnPage ? "Unselect this page" : "Select this page"}</button>
              <span>{loading ? "Loading…" : `${data.total} order${data.total === 1 ? "" : "s"}`}</span>
            </div>
            <ul className="space-y-2">
              {rows.map((o) => {
                const on = sel.has(o.id);
                const blocked = blockedStatus(o.status);
                return (
                  <li key={o.id}>
                    <button type="button" disabled={blocked} onClick={() => toggle(o)} aria-pressed={on} className={cn("flex w-full items-start gap-3 rounded-xl border p-3 text-left transition", on ? "border-brand bg-brand/5" : "border-line hover:border-ink/25", blocked && "opacity-50")}>
                      <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border", on ? "border-brand bg-brand text-white" : "border-line bg-white")}>{on ? <Check className="size-3.5" /> : null}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2"><b className="font-mono text-[12.5px]">{o.code}</b><b className="text-[14px] tabular-nums">₹{formatMoney(o.total)}</b></span>
                        <span className="block truncate text-[13.5px] font-medium">{o.customerName}{o.customerMobile ? <span className="font-normal text-muted"> · {o.customerMobile}</span> : null}</span>
                        <span className="block truncate text-[12.5px] text-muted">{o.firstItem}{o.itemCount > 1 ? ` +${o.itemCount - 1} more` : ""} · {fmtDate(o.date)}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span className="rounded-full bg-mist px-2 py-0.5">{statusLabel(o.status)}</span>
                          <span className={cn("rounded-full px-2 py-0.5", o.paymentStatus === "paid" ? "bg-ok/10 text-ok" : "bg-gold/10 text-gold")}>{o.paymentStatus || "unpaid"}</span>
                          {o.billed ? <span className="rounded-full bg-brand/10 px-2 py-0.5 text-brand">{o.billed.status === "issued" ? `Billed · ${o.billed.invoiceNo}` : "In a draft bill"}</span> : null}
                          {blocked ? <span className="rounded-full bg-sale/10 px-2 py-0.5 text-sale">Cancelled · nothing to bill</span> : null}
                          {o.status === 6 ? <span className="rounded-full bg-sale/10 px-2 py-0.5 text-sale">Returned</span> : null}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!loading && rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-8 text-center"><PackageSearch className="mx-auto size-6 text-faint" /><p className="mt-2 font-display font-bold">No orders match</p><p className="text-[13px] text-muted">{billed === "unbilled" ? "Every order here already has a bill — switch to “All” to see them." : "Try other filters."}</p></div>
            ) : null}
            {data.total > 15 ? (
              <div className="flex items-center justify-between text-[13px]">
                <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-full border border-line px-4 py-2 font-semibold disabled:opacity-40">Previous</button>
                <span className="text-muted">{page} / {Math.ceil(data.total / 15)}</span>
                <button disabled={page >= Math.ceil(data.total / 15)} onClick={() => setPage(page + 1)} className="rounded-full border border-line px-4 py-2 font-semibold disabled:opacity-40">Next</button>
              </div>
            ) : null}

            <div className="sticky bottom-0 -mx-1 space-y-2 rounded-2xl border border-line bg-white/95 p-3 shadow-lift backdrop-blur">
              <div className="flex items-center justify-between gap-2"><Seg value={mode} onChange={setMode} items={[{ id: "issue", label: "Issue bills" }, { id: "draft", label: "Save as drafts" }]} className="text-[12px]" />
                <button onClick={billAllUnbilled} disabled={loading} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] font-semibold hover:bg-mist"><Zap className="size-3.5 text-gold" /> All unbilled</button></div>
              {selected.length > 1 && !sameCustomer ? <p className="text-[12px] text-gold">These orders are for different customers — a merged bill needs one customer. Bill them one per order instead.</p> : null}
              <div className="flex gap-2">
                <button disabled={!selected.length || !sameCustomer} onClick={() => router.push(`${base}/new?orders=${selected.map((o) => o.id).join(",")}${inclusive ? "" : "&incl=0"}`)} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-[13.5px] font-semibold text-white shadow-glow transition hover:bg-brand-600 disabled:opacity-40 disabled:shadow-none">
                  <Layers className="size-4" /> {selected.length > 1 ? `One bill from ${selected.length}` : "Open as a bill"}
                </button>
                <button disabled={!selected.length} onClick={() => void runBulk(selected)} className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-line px-4 text-[13.5px] font-semibold transition hover:bg-mist disabled:opacity-40">One bill each ({selected.length})</button>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

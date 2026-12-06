"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle, ArrowDown, ArrowUp, BadgeIndianRupee, BellRing, Bookmark, CheckCheck, ChevronDown, Copy, Download, Eye, FileMinus2, FilePlus2, FileText, Filter, Link2, MessageCircle,
  MoreHorizontal, Pencil, Percent, Printer, Repeat, Search, Trash2, Undo2, Undo, Wallet, X, RotateCcw, Receipt, LineChart, Hourglass, FileSpreadsheet, FileDown, BarChart3,
} from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { DOC_TYPES, type DocType, type OwnerRole } from "../../types";
import { fmtDate } from "../../money";
import { billLinks } from "../links";
import { activeFilterCount, filtersToSearch, fyLabel, STATUS_CHIPS, type BillFilters, type BillSort, type BillStatus } from "../filters";
import type { AgeingRow, BillRow, Charts, Kpis, Preset, QuickHit } from "../queries";
import {
  bulkMarkPaid, creditNoteFor, deletePreset, duplicateBill, logWhatsappReminder, prepareReminder, quickSearch, restoreBills, savePreset, sendReminders, setReturned, shareBill, trashBills,
} from "../actions";
import { ColumnsChart, DonutChart, HBars } from "./charts";
import { CountUp, fieldCls, inr, labelCls, MenuItem, MenuSep, Popover, Skeleton } from "./primitives";
import { PaySheet, PurgeSheet, RecurringSheet } from "./sheets";

export type DashCtx = { role: OwnerRole | "admin"; base: string; scopeAll: boolean; isStaff: boolean };
export type DashProps = {
  filters: BillFilters; rows: BillRow[]; total: number; pages: number; kpis: Kpis; charts: Charts; ageing: AgeingRow[]; trashCount: number; presets: Preset[]; years: number[]; ctx: DashCtx;
};

const STATUS_STYLE: Record<BillStatus, string> = {
  draft: "bg-mist text-muted ring-line",
  issued: "bg-brand-50 text-brand-700 ring-brand/20",
  paid: "bg-ok/10 text-ok ring-ok/25",
  partial: "bg-gold/15 text-[#9a6200] ring-gold/40",
  overdue: "bg-sale/10 text-sale ring-sale/25",
  cancelled: "bg-ink/5 text-faint ring-line line-through",
  returned: "bg-violet/10 text-violet ring-violet/25",
};
export function StatusChip({ status }: { status: BillStatus }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset", STATUS_STYLE[status])}>{status}</span>;
}
const typeShort = (t: string) => (t === "tax_invoice" ? "" : DOC_TYPES[t as DocType]?.label ?? t);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function BillsDashboard(p: DashProps) {
  const { filters: f, ctx } = p;
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const links = useMemo(() => billLinks(ctx.role), [ctx.role]);
  const [navPending, startNav] = useTransition();
  const [busy, startBusy] = useTransition();
  const pending = navPending || busy;
  const readOnly = ctx.scopeAll;

  const [tab, setTab] = useState<"bills" | "outstanding">("bills");
  const [chartTab, setChartTab] = useState<"monthly" | "weekly">("monthly");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [payRow, setPayRow] = useState<BillRow | null>(null);
  const [recRow, setRecRow] = useState<BillRow | null>(null);
  const [purge, setPurge] = useState<number[] | null>(null);
  const [menu, setMenu] = useState<{ row: BillRow; el: HTMLElement } | null>(null);
  const [exportEl, setExportEl] = useState<HTMLElement | null>(null);
  const [presetEl, setPresetEl] = useState<HTMLElement | null>(null);
  const [q, setQ] = useState(f.q);
  const firstRender = useRef(true);

  useEffect(() => setSel(new Set()), [p.rows]);
  useEffect(() => setQ(f.q), [f.q]);

  const go = useCallback(
    (patch: Partial<BillFilters>, resetPage = true) => {
      const next = { ...f, ...patch, ...(resetPage && patch.page === undefined ? { page: 1 } : {}) };
      const qs = filtersToSearch(next);
      startNav(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [f, pathname, router],
  );
  const refresh = useCallback(() => startBusy(() => router.refresh()), [router]);

  // debounce the search box
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (q === f.q) return;
    const t = setTimeout(() => go({ q }), 320);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  // Ctrl/⌘+K quick search
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(true); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>, after?: () => void) =>
    startBusy(async () => {
      const r = await fn();
      if (r.ok) { toast({ kind: "success", title: r.message ?? "Done" }); after?.(); router.refresh(); } else toast({ kind: "error", title: r.error ?? "Something went wrong" });
    });

  const selectedIds = [...sel];
  const exportHref = (fmt: "csv" | "xls") => {
    const qs = new URLSearchParams(filtersToSearch({ ...f, page: 1 }));
    qs.set("format", fmt);
    if (sel.size) qs.set("ids", selectedIds.join(","));
    if (ctx.scopeAll) qs.set("owner", "all");
    return `/api/invoicing/invoices?${qs.toString()}`;
  };

  async function whatsapp(row: BillRow) {
    const w = window.open("", "_blank");
    const r = await prepareReminder({ id: row.id });
    if (!r.ok || !r.data) { w?.close(); toast({ kind: "error", title: r.ok ? "No reminder" : r.error }); return; }
    const mobile = r.data.mobile.length === 10 ? `91${r.data.mobile}` : r.data.mobile;
    const url = `https://wa.me/${mobile}?text=${encodeURIComponent(r.data.message)}`;
    if (w) w.location.href = url; else window.location.href = url;
    await logWhatsappReminder({ id: row.id });
    router.refresh();
  }
  async function copyShare(row: BillRow) {
    const r = await shareBill({ id: row.id });
    if (!r.ok || !r.data) return toast({ kind: "error", title: r.ok ? "No link" : r.error });
    try { await navigator.clipboard.writeText(r.data.url); toast({ kind: "success", title: "Share link copied", body: r.data.url }); } catch { toast({ kind: "info", title: "Your share link", body: r.data.url, sticky: true }); }
  }
  function duplicate(row: BillRow, credit = false) {
    startBusy(async () => {
      const r = await (credit ? creditNoteFor({ id: row.id }) : duplicateBill({ id: row.id }));
      if (r.ok && r.data) { toast({ kind: "success", title: r.message }); router.push(links.edit(r.data.id)); } else if (!r.ok) toast({ kind: "error", title: r.error });
    });
  }

  const activeN = activeFilterCount(f);
  const allOnPage = p.rows.length > 0 && p.rows.every((r) => sel.has(r.id));
  const toggleAll = () => setSel(allOnPage ? new Set() : new Set(p.rows.map((r) => r.id)));
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const sortBy = (s: BillSort) => go(f.sort === s ? { dir: f.dir === "asc" ? "desc" : "asc" } : { sort: s, dir: s === "customer" || s === "no" ? "asc" : "desc" }, false);

  const kpiCards = [
    { label: "Invoices", value: p.kpis.count, money: false, icon: FileText, tone: "text-brand bg-brand-50", hint: p.kpis.drafts ? `${p.kpis.drafts} draft${p.kpis.drafts > 1 ? "s" : ""}` : "issued" },
    { label: "Revenue", value: p.kpis.revenue, money: true, icon: LineChart, tone: "text-brand bg-brand-50", hint: `taxable ${inr(p.kpis.taxable)}` },
    { label: "GST", value: p.kpis.gst, money: true, icon: Percent, tone: "text-violet bg-violet/10", hint: "collected on net sales" },
    { label: "Paid", value: p.kpis.paid, money: true, icon: CheckCheck, tone: "text-ok bg-ok/10", hint: "received" },
    { label: "Pending", value: p.kpis.pending, money: true, icon: Hourglass, tone: "text-warn bg-warn/10", hint: `${p.kpis.pendingCount} bill${p.kpis.pendingCount === 1 ? "" : "s"}, incl. partial` },
    { label: "Overdue", value: p.kpis.overdue, money: true, icon: AlertTriangle, tone: "text-sale bg-sale/10", hint: `${p.kpis.overdueCount} past due`, onClick: () => go({ status: "overdue" }) },
    { label: "Returns", value: p.kpis.returned, money: true, icon: Undo2, tone: "text-faint bg-mist", hint: `${p.kpis.returnedCount} return / credit`, onClick: () => go({ status: "returned" }) },
  ];

  return (
    <div className="pb-24">
      {/* header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow mb-1.5 text-brand">{ctx.scopeAll ? "Staff · all owners" : ctx.role === "admin" ? "Company bills" : "Run · Invoices"}</p>
          <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{f.trash ? "Trash" : "All bills"}</h1>
          <p className="mt-1 max-w-xl text-[14px] text-muted">
            {f.trash ? "Bills you removed. Restore them, or delete forever." : "Every bill, payment and rupee owed — filter it, export it, chase it."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setSearchOpen(true)} className="hidden h-10 items-center gap-2 rounded-full border border-line bg-white px-3.5 text-[13px] text-muted transition hover:border-brand sm:flex">
            <Search className="size-4" /> Quick find <kbd className="rounded border border-line bg-mist px-1.5 text-[10px] font-semibold">Ctrl K</kbd>
          </button>
          <Link href={links.reports} className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] font-semibold transition hover:border-brand hover:text-brand"><BarChart3 className="size-4" /> Reports</Link>
          {ctx.isStaff && (
            <label className="flex h-10 items-center gap-2 rounded-full border border-line bg-white pl-3.5 pr-2 text-[13px] font-semibold">
              All owners <LiquidToggle checked={f.all} onChange={(v) => go({ all: v, status: "all", trash: false })} label="View all owners (read-only)" />
            </label>
          )}
          {!readOnly && <Link href={links.create} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-[13px] font-semibold text-white shadow-sm transition hover:bg-brand-600"><FilePlus2 className="size-4" /> New bill</Link>}
        </div>
      </div>

      {/* KPIs */}
      {!f.trash && (
        <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 transition-opacity", pending && "opacity-60")}>
          {kpiCards.map((k, i) => {
            const Icon = k.icon;
            const Tag = k.onClick ? "button" : "div";
            return (
              <motion.div key={k.label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
                <Tag onClick={k.onClick} className="group w-full rounded-2xl border border-line bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-card sm:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-faint">{k.label}</p>
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", k.tone)}><Icon className="size-3.5" /></span>
                  </div>
                  <p className="mt-2 font-display text-[21px] font-bold leading-none tracking-tight sm:text-[23px]"><CountUp value={k.value} money={k.money} /></p>
                  <p className="mt-1.5 truncate text-[11.5px] text-faint">{k.hint}</p>
                </Tag>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* charts */}
      {!f.trash && (
        <div className={cn("mt-4 grid gap-3 lg:grid-cols-3 transition-opacity [&>*]:min-w-0", pending && "opacity-60")}>
          <Card className="lg:col-span-2" title={chartTab === "monthly" ? "Sales by month" : "Sales by week"} sub="Net of returns and credit notes" action={
            <div className="flex rounded-full bg-mist p-0.5 text-[12px] font-semibold">
              {(["monthly", "weekly"] as const).map((t) => <button key={t} onClick={() => setChartTab(t)} className={cn("rounded-full px-3 py-1 capitalize transition", chartTab === t ? "bg-white text-brand shadow-sm" : "text-muted")}>{t === "monthly" ? "Month" : "Week"}</button>)}
            </div>
          }>
            <ColumnsChart key={chartTab} points={chartTab === "monthly" ? p.charts.monthly : p.charts.weekly} secondary={chartTab === "monthly"} />
          </Card>
          <Card title="How you get paid" sub="Money received, by method"><DonutChart parts={p.charts.methods.map((m) => ({ ...m, label: methodLabel(m.label) }))} centerLabel="Received" /></Card>
          <Card title="Bill types" sub="Issued documents"><DonutChart parts={p.charts.types.map((m) => ({ ...m, label: DOC_TYPES[m.label as DocType]?.label ?? m.label }))} centerLabel="Billed" /></Card>
          <Card title="GST by rate" sub="Tax collected per slab"><HBars rows={p.charts.gstRates} hint={(r) => `on ${inr(r.extra ?? 0)} taxable`} /></Card>
          <Card title="Top products" sub="By sales value"><HBars rows={p.charts.topProducts} hint={(r) => `${(r.extra ?? 0).toLocaleString("en-IN")} sold`} /></Card>
          <Card title="Top customers" sub="By sales value" className="lg:col-span-3"><div className={cn("grid gap-x-8 gap-y-3", p.charts.topCustomers.length > 3 && "sm:grid-cols-2")}><HBars rows={p.charts.topCustomers.slice(0, 3)} hint={(r) => `${r.extra} bill${r.extra === 1 ? "" : "s"}`} />{p.charts.topCustomers.length > 3 && <HBars rows={p.charts.topCustomers.slice(3)} hint={(r) => `${r.extra} bill${r.extra === 1 ? "" : "s"}`} />}</div></Card>
        </div>
      )}

      {/* main card */}
      <section className="mt-4 rounded-2xl border border-line bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-3 sm:px-4">
          <div className="flex rounded-full bg-mist p-0.5 text-[13px] font-semibold">
            <button onClick={() => setTab("bills")} className={cn("rounded-full px-4 py-1.5 transition", tab === "bills" ? "bg-white text-brand shadow-sm" : "text-muted")}>{f.trash ? "Trashed" : "Bills"} <span className="ml-1 text-[11px] text-faint">{p.total}</span></button>
            {!f.trash && <button onClick={() => setTab("outstanding")} className={cn("rounded-full px-4 py-1.5 transition", tab === "outstanding" ? "bg-white text-brand shadow-sm" : "text-muted")}>Who owes you</button>}
          </div>
          {tab === "bills" && (
            <>
              <div className="relative min-w-[180px] flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer, bill no, GSTIN, mobile…" className={cn(fieldCls, "pl-9")} />
                {q && <button onClick={() => setQ("")} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-faint hover:bg-mist" aria-label="Clear"><X className="size-3.5" /></button>}
              </div>
              <button onClick={() => setFilterOpen(true)} className="relative inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-[13px] font-semibold transition hover:border-brand">
                <Filter className="size-4" /> Filters {activeN > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand text-[11px] text-white">{activeN}</span>}
              </button>
              <button onClick={(e) => setPresetEl(presetEl ? null : e.currentTarget)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-[13px] font-semibold transition hover:border-brand">
                <Bookmark className="size-4" /> Presets <ChevronDown className="size-3.5 text-faint" />
              </button>
              <div className="ml-auto flex items-center gap-2">
                <button onClick={(e) => setExportEl(exportEl ? null : e.currentTarget)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-[13px] font-semibold transition hover:border-brand">
                  <Download className="size-4" /> Export{sel.size ? ` (${sel.size})` : ""}
                </button>
                {!readOnly && (
                  <button onClick={() => go({ trash: !f.trash, status: "all" })} className={cn("inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition", f.trash ? "border-brand bg-brand-50 text-brand" : "border-line hover:border-brand")}>
                    <Trash2 className="size-4" /> {f.trash ? "Back to bills" : `Trash${p.trashCount ? ` (${p.trashCount})` : ""}`}
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {tab === "bills" && !f.trash && (
          <div className="flex gap-1.5 overflow-x-auto border-b border-line px-3 py-2.5 sm:px-4 [scrollbar-width:none]">
            {(["all", ...STATUS_CHIPS] as const).map((s) => {
              const on = f.status === s;
              return (
                <button key={s} onClick={() => go({ status: s })} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold capitalize transition", on ? "bg-ink text-white" : "bg-mist text-muted hover:bg-mist-2 hover:text-ink")}>
                  {s === "all" ? "All" : s}
                </button>
              );
            })}
          </div>
        )}

        {tab === "outstanding" ? <Outstanding rows={p.ageing} onPay={(name) => { go({ q: name, status: "all" }); setTab("bills"); }} /> : (
          <BillsTable
            rows={p.rows} f={f} links={links} ctx={ctx} pending={pending} sel={sel} allOnPage={allOnPage} toggle={toggle} toggleAll={toggleAll} sortBy={sortBy}
            openMenu={(row, el) => setMenu(menu?.row.id === row.id ? null : { row, el })} onPay={setPayRow} readOnly={readOnly}
            empty={f.trash ? "Nothing in the trash." : activeN || f.q ? "No bills match these filters." : "No bills yet — your first one takes a minute."}
            onClear={() => go({ q: "", gstin: "", product: "", status: "all", pay: "", ret: "", docType: "", fy: "", year: "", month: "", week: "", from: "", to: "", min: "", max: "", customerId: "" })}
            hasFilters={activeN > 0}
          />
        )}

        {tab === "bills" && p.total > 0 && (
          <Pager page={f.page} pages={p.pages} total={p.total} size={f.size} go={go} />
        )}
      </section>

      {/* bulk bar */}
      <AnimatePresence>
        {sel.size > 0 && !readOnly && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="fixed inset-x-3 bottom-24 z-[60] mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-2xl bg-ink p-2.5 pl-4 text-white shadow-lift md:bottom-5 md:left-auto md:right-8 md:inset-x-auto md:max-w-none">
            <span className="mr-1 text-[13px] font-semibold">{sel.size} selected</span>
            <BulkBtn icon={<Download className="size-4" />} onClick={() => window.open(exportHref("csv"), "_self")}>Export</BulkBtn>
            {f.trash ? (
              <>
                <BulkBtn icon={<RotateCcw className="size-4" />} onClick={() => run(() => restoreBills({ ids: selectedIds }), () => setSel(new Set()))}>Restore</BulkBtn>
                <BulkBtn danger icon={<Trash2 className="size-4" />} onClick={() => setPurge(selectedIds)}>Delete forever</BulkBtn>
              </>
            ) : (
              <>
                <BulkBtn icon={<Wallet className="size-4" />} onClick={() => run(() => bulkMarkPaid({ ids: selectedIds }), () => setSel(new Set()))}>Mark paid</BulkBtn>
                <BulkBtn icon={<BellRing className="size-4" />} onClick={() => run(() => sendReminders({ ids: selectedIds }))}>Remind</BulkBtn>
                <BulkBtn danger icon={<Trash2 className="size-4" />} onClick={() => run(() => trashBills({ ids: selectedIds }), () => setSel(new Set()))}>Trash</BulkBtn>
              </>
            )}
            <button onClick={() => setSel(new Set())} className="grid size-8 place-items-center rounded-full hover:bg-white/10" aria-label="Clear selection"><X className="size-4" /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* row menu */}
      <Popover anchor={menu?.el ?? null} open={!!menu} onClose={() => setMenu(null)} width={236}>
        {menu && (
          <RowMenu
            row={menu.row} links={links} readOnly={readOnly} close={() => setMenu(null)}
            onPay={() => setPayRow(menu.row)} onRecurring={() => setRecRow(menu.row)}
            onShare={() => copyShare(menu.row)} onEmail={() => run(() => sendReminders({ ids: [menu.row.id] }))} onWhatsapp={() => whatsapp(menu.row)}
            onReturn={() => run(() => setReturned({ id: menu.row.id, returned: !menu.row.isReturned }))}
            onDuplicate={() => duplicate(menu.row)} onCredit={() => duplicate(menu.row, true)}
            onTrash={() => run(() => trashBills({ ids: [menu.row.id] }))} onRestore={() => run(() => restoreBills({ ids: [menu.row.id] }))} onPurge={() => setPurge([menu.row.id])}
          />
        )}
      </Popover>
      <Popover anchor={exportEl} open={!!exportEl} onClose={() => setExportEl(null)} width={230}>
        <MenuItem icon={<FileDown />} href={exportHref("csv")} onClick={() => setExportEl(null)}>CSV (Excel, Sheets, Tally)</MenuItem>
        <MenuItem icon={<FileSpreadsheet />} href={exportHref("xls")} onClick={() => setExportEl(null)}>Excel (.xls)</MenuItem>
        <p className="px-3 pb-1.5 pt-1 text-[11px] text-faint">{sel.size ? `Only the ${sel.size} selected bills.` : `All ${p.total} bills matching your filters.`}</p>
      </Popover>
      <Popover anchor={presetEl} open={!!presetEl} onClose={() => setPresetEl(null)} width={280} align="left">
        <PresetMenu f={f} presets={p.presets} base={pathname} close={() => setPresetEl(null)} apply={(qs) => startNav(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }))} refresh={refresh} />
      </Popover>

      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} f={f} years={p.years} apply={(patch) => { go(patch); setFilterOpen(false); }} />
      <PaySheet row={payRow} onClose={() => setPayRow(null)} onDone={refresh} />
      <RecurringSheet row={recRow} onClose={() => setRecRow(null)} onDone={refresh} />
      <PurgeSheet ids={purge} onClose={() => setPurge(null)} onDone={() => { setSel(new Set()); refresh(); }} />
      <QuickFind open={searchOpen} onClose={() => setSearchOpen(false)} links={links} />
    </div>
  );
}

const methodLabel = (m: string) => ({ upi: "UPI", card: "Card", cash: "Cash", bank: "Bank transfer", cheque: "Cheque", credit: "Credit", later: "Pay later", other: "Other" })[m] ?? m;

function Card({ title, sub, action, className, children }: { title: string; sub?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.4 }} className={cn("rounded-2xl border border-line bg-white p-4 sm:p-5", className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="font-display text-[15px] font-bold tracking-tight">{title}</h2>{sub && <p className="text-[12px] text-faint">{sub}</p>}</div>
        {action}
      </div>
      {children}
    </motion.section>
  );
}

function BulkBtn({ icon, children, onClick, danger }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return <button onClick={onClick} className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold transition", danger ? "bg-sale/90 hover:bg-sale" : "bg-white/10 hover:bg-white/20")}>{icon}{children}</button>;
}

// ---------------------------------------------------------------- table
function BillsTable({ rows, f, links, ctx, pending, sel, allOnPage, toggle, toggleAll, sortBy, openMenu, onPay, readOnly, empty, onClear, hasFilters }: {
  rows: BillRow[]; f: BillFilters; links: ReturnType<typeof billLinks>; ctx: DashCtx; pending: boolean; sel: Set<number>; allOnPage: boolean; toggle: (id: number) => void; toggleAll: () => void;
  sortBy: (s: BillSort) => void; openMenu: (r: BillRow, el: HTMLElement) => void; onPay: (r: BillRow) => void; readOnly: boolean; empty: string; onClear: () => void; hasFilters: boolean;
}) {
  const Th = ({ s, children, right }: { s?: BillSort; children: React.ReactNode; right?: boolean }) => (
    <th className={cn("sticky top-0 z-10 whitespace-nowrap border-b border-line bg-white px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-faint", right ? "text-right" : "text-left")}>
      {s ? (
        <button onClick={() => sortBy(s)} className={cn("inline-flex items-center gap-1 uppercase transition hover:text-ink", f.sort === s && "text-brand")}>
          {children}{f.sort === s && (f.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
        </button>
      ) : children}
    </th>
  );
  if (pending && !rows.length) return <TableSkeleton />;
  if (!rows.length)
    return (
      <div className="grid place-items-center px-6 py-16 text-center">
        <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand"><Receipt className="size-6" /></span>
        <p className="font-display text-lg font-bold">{empty}</p>
        <div className="mt-4 flex gap-2">
          {hasFilters ? <button onClick={onClear} className="h-10 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-brand">Clear filters</button> : !readOnly && !f.trash && <Link href={links.create} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-[13px] font-semibold text-white"><FilePlus2 className="size-4" /> Create a bill</Link>}
        </div>
      </div>
    );
  return (
    <>
      {/* desktop */}
      <div className="hidden max-h-[72vh] overflow-auto md:block">
        <table className="w-full border-separate border-spacing-0 text-[13.5px]">
          <thead>
            <tr>
              <th className="sticky top-0 z-10 w-10 border-b border-line bg-white px-3"><input type="checkbox" checked={allOnPage} onChange={toggleAll} aria-label="Select all on this page" className="size-4 accent-[#1463ff]" /></th>
              <Th s="no">Bill</Th>
              {ctx.scopeAll && <Th>Owner</Th>}
              <Th s="customer">Customer</Th>
              <Th s="date">Date</Th>
              <Th s="due">Due</Th>
              <Th s="amount" right>Total</Th>
              <Th s="balance" right>Balance</Th>
              <Th>Status</Th>
              <th className="sticky top-0 z-10 w-24 border-b border-line bg-white" />
            </tr>
          </thead>
          <tbody className={cn(pending && "opacity-50 transition-opacity")}>
            {rows.map((r, i) => (
              <motion.tr key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 14) * 0.022, duration: 0.3 }} className={cn("group transition-colors hover:bg-brand-50/40", sel.has(r.id) && "bg-brand-50/70")}>
                <td className="border-b border-line px-3 py-3"><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.invoiceNo ?? "draft"}`} className="size-4 accent-[#1463ff]" /></td>
                <td className="border-b border-line px-3 py-3">
                  <Link href={links.view(r.id)} className="whitespace-nowrap font-semibold text-ink hover:text-brand">{r.invoiceNo ?? "Draft"}</Link>
                  {typeShort(r.docType) && <span className="ml-1.5 whitespace-nowrap rounded bg-mist px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">{typeShort(r.docType)}</span>}
                  {r.reminders > 0 && <span title={`Reminded ${r.reminders}×`} className="ml-1.5 inline-flex items-center gap-0.5 text-[10.5px] text-faint"><BellRing className="size-3" />{r.reminders}</span>}
                </td>
                {ctx.scopeAll && <td className="whitespace-nowrap border-b border-line px-3 py-3 text-muted">{r.ownerName}</td>}
                <td className="max-w-[220px] border-b border-line px-3 py-3"><p className="truncate font-medium">{r.customerName || "Walk-in"}</p>{r.customerGstin && <p className="truncate font-mono text-[11px] text-faint">{r.customerGstin}</p>}</td>
                <td className="whitespace-nowrap border-b border-line px-3 py-3 text-muted">{fmtDate(r.invoiceDate)}</td>
                <td className="whitespace-nowrap border-b border-line px-3 py-3">{r.dueDate ? <span className={cn(r.status === "overdue" ? "font-semibold text-sale" : "text-muted")}>{fmtDate(r.dueDate)}{r.status === "overdue" && <span className="block text-[10.5px] font-medium">{r.daysOverdue}d late</span>}</span> : <span className="text-faint">—</span>}</td>
                <td className="whitespace-nowrap border-b border-line px-3 py-3 text-right font-semibold tabular-nums">{inr(r.grandTotal, 2)}</td>
                <td className="whitespace-nowrap border-b border-line px-3 py-3 text-right">
                  {r.status === "draft" || r.status === "cancelled" ? <span className="text-faint">—</span> : r.balance > 0 ? (
                    <><span className="font-semibold tabular-nums">{inr(r.balance, 2)}</span>{r.paidAmount > 0 && <div className="ml-auto mt-1 h-1 w-16 overflow-hidden rounded-full bg-mist"><div className="h-full bg-ok" style={{ width: `${Math.min(100, (r.paidAmount / (r.grandTotal || 1)) * 100)}%` }} /></div>}</>
                  ) : <span className="text-ok">Settled</span>}
                </td>
                <td className="border-b border-line px-3 py-3"><StatusChip status={r.status} /></td>
                <td className="border-b border-line px-2 py-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    {!readOnly && !f.trash && r.balance > 0 && r.status !== "draft" && r.status !== "cancelled" && r.status !== "returned" && !["credit_note", "refund_voucher"].includes(r.docType) && (
                      <button onClick={() => onPay(r)} title="Record payment" className="grid size-8 place-items-center rounded-full text-muted opacity-0 transition hover:bg-ok/10 hover:text-ok focus:opacity-100 group-hover:opacity-100"><Wallet className="size-4" /></button>
                    )}
                    <button onClick={(e) => openMenu(r, e.currentTarget)} aria-label="Actions" className="grid size-8 place-items-center rounded-full text-muted transition hover:bg-mist hover:text-ink"><MoreHorizontal className="size-4" /></button>
                  </div>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* phone */}
      <ul className={cn("divide-y divide-line md:hidden", pending && "opacity-50")}>
        {rows.map((r, i) => (
          <motion.li key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }} className={cn("flex gap-3 px-3.5 py-3.5", sel.has(r.id) && "bg-brand-50/70")}>
            <input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label="Select" className="mt-1 size-4 shrink-0 accent-[#1463ff]" />
            <Link href={links.view(r.id)} className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate font-semibold">{r.customerName || "Walk-in"}</p>
                <p className="shrink-0 font-semibold tabular-nums">{inr(r.grandTotal)}</p>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px] text-muted">
                <span className="truncate">{r.invoiceNo ?? "Draft"} · {fmtDate(r.invoiceDate)}{ctx.scopeAll ? ` · ${r.ownerName}` : ""}</span>
                {r.balance > 0 && r.status !== "draft" && r.status !== "cancelled" && <span className={cn("shrink-0", r.status === "overdue" && "font-semibold text-sale")}>{inr(r.balance)} due</span>}
              </div>
              <div className="mt-2 flex items-center gap-2"><StatusChip status={r.status} />{r.status === "overdue" && <span className="text-[11px] font-medium text-sale">{r.daysOverdue}d late</span>}</div>
            </Link>
            <button onClick={(e) => openMenu(r, e.currentTarget)} aria-label="Actions" className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-mist"><MoreHorizontal className="size-5" /></button>
          </motion.li>
        ))}
      </ul>
    </>
  );
}

export function TableSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="size-4" /><Skeleton className="h-4 w-24" /><Skeleton className="h-4 flex-1" /><Skeleton className="hidden h-4 w-20 sm:block" /><Skeleton className="h-4 w-20" /><Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function Pager({ page, pages, total, size, go }: { page: number; pages: number; total: number; size: number; go: (p: Partial<BillFilters>, reset?: boolean) => void }) {
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i); else if (nums[nums.length - 1] !== "…") nums.push("…");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px]">
      <p className="text-muted">Showing <b className="text-ink">{from}–{to}</b> of <b className="text-ink">{total.toLocaleString("en-IN")}</b></p>
      <div className="flex items-center gap-1">
        <button disabled={page <= 1} onClick={() => go({ page: page - 1 }, false)} className="h-9 rounded-lg px-3 font-semibold text-muted transition enabled:hover:bg-mist disabled:opacity-40">Prev</button>
        {nums.map((n, i) => n === "…" ? <span key={`e${i}`} className="px-1 text-faint">…</span> : <button key={n} onClick={() => go({ page: n }, false)} className={cn("size-9 rounded-lg font-semibold tabular-nums transition", n === page ? "bg-brand text-white" : "text-muted hover:bg-mist")}>{n}</button>)}
        <button disabled={page >= pages} onClick={() => go({ page: page + 1 }, false)} className="h-9 rounded-lg px-3 font-semibold text-muted transition enabled:hover:bg-mist disabled:opacity-40">Next</button>
      </div>
      <select value={size} onChange={(e) => go({ size: Number(e.target.value) })} className="h-9 rounded-lg border border-line bg-white px-2 text-[13px]" aria-label="Rows per page">
        {[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} per page</option>)}
      </select>
    </div>
  );
}

// ---------------------------------------------------------------- outstanding
function Outstanding({ rows, onPay }: { rows: AgeingRow[]; onPay: (name: string) => void }) {
  const tot = rows.reduce((a, r) => ({ total: a.total + r.total, b0: a.b0 + r.b0, b31: a.b31 + r.b31, b61: a.b61 + r.b61, b90: a.b90 + r.b90 }), { total: 0, b0: 0, b31: 0, b61: 0, b90: 0 });
  if (!rows.length) return <div className="grid place-items-center px-6 py-16 text-center"><span className="mb-3 grid size-14 place-items-center rounded-2xl bg-ok/10 text-ok"><CheckCheck className="size-6" /></span><p className="font-display text-lg font-bold">Nobody owes you anything</p><p className="mt-1 text-[13px] text-muted">Every issued bill is settled. Lovely.</p></div>;
  const buckets = [["0–30 days", tot.b0, "#12b76a"], ["31–60", tot.b31, "#ffb020"], ["61–90", tot.b61, "#f79009"], ["90+", tot.b90, "#e5484d"]] as const;
  const max = Math.max(1, tot.total);
  return (
    <div className="p-4">
      <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-mist">
        {buckets.map(([l, v, c], i) => <motion.div key={l} title={`${l}: ${inr(v)}`} initial={{ width: 0 }} animate={{ width: `${(v / max) * 100}%` }} transition={{ duration: 0.7, delay: i * 0.08 }} style={{ background: c }} />)}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {buckets.map(([l, v, c]) => <div key={l} className="rounded-xl border border-line p-3"><p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint"><span className="size-2 rounded-full" style={{ background: c }} />{l}</p><p className="mt-1 font-display text-lg font-bold tabular-nums">{inr(v)}</p></div>)}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13.5px]">
          <thead><tr className="text-left text-[11px] uppercase tracking-wider text-faint"><th className="py-2 pr-3 font-semibold">Customer</th><th className="px-3 text-right font-semibold">Bills</th><th className="px-3 text-right font-semibold">0–30</th><th className="px-3 text-right font-semibold">31–60</th><th className="px-3 text-right font-semibold">61–90</th><th className="px-3 text-right font-semibold">90+</th><th className="px-3 text-right font-semibold">Total due</th><th /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <motion.tr key={`${r.customerId}-${r.name}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.025 }} className="border-t border-line">
                <td className="py-3 pr-3"><p className="font-medium">{r.name}</p><p className="text-[11px] text-faint">oldest {r.oldestDays > 0 ? `${r.oldestDays}d past due` : "not yet due"}</p></td>
                <td className="px-3 text-right tabular-nums text-muted">{r.bills}</td>
                {[r.b0, r.b31, r.b61, r.b90].map((v, j) => <td key={j} className={cn("px-3 text-right tabular-nums", v ? (j >= 2 ? "font-semibold text-sale" : "") : "text-faint")}>{v ? inr(v) : "–"}</td>)}
                <td className="px-3 text-right font-bold tabular-nums">{inr(r.total)}</td>
                <td className="pl-3 text-right"><button onClick={() => onPay(r.name)} className="rounded-full border border-line px-3 py-1 text-[12px] font-semibold text-muted transition hover:border-brand hover:text-brand">View bills</button></td>
              </motion.tr>
            ))}
          </tbody>
          <tfoot><tr className="border-t-2 border-line font-bold"><td className="py-3 pr-3">Total</td><td /><td className="px-3 text-right tabular-nums">{inr(tot.b0)}</td><td className="px-3 text-right tabular-nums">{inr(tot.b31)}</td><td className="px-3 text-right tabular-nums">{inr(tot.b61)}</td><td className="px-3 text-right tabular-nums">{inr(tot.b90)}</td><td className="px-3 text-right tabular-nums">{inr(tot.total)}</td><td /></tr></tfoot>
        </table>
      </div>
      <p className="mt-3 text-[11.5px] text-faint">Ageing counts days since the due date (or the bill date when there is none).</p>
    </div>
  );
}

// ---------------------------------------------------------------- menus + sheets
function RowMenu({ row, links, readOnly, close, onPay, onRecurring, onShare, onEmail, onWhatsapp, onReturn, onDuplicate, onCredit, onTrash, onRestore, onPurge }: {
  row: BillRow; links: ReturnType<typeof billLinks>; readOnly: boolean; close: () => void; onPay: () => void; onRecurring: () => void; onShare: () => void; onEmail: () => void; onWhatsapp: () => void;
  onReturn: () => void; onDuplicate: () => void; onCredit: () => void; onTrash: () => void; onRestore: () => void; onPurge: () => void;
}) {
  const issued = row.status !== "draft" && row.status !== "cancelled";
  const isNote = ["credit_note", "refund_voucher"].includes(row.docType);
  const owes = issued && row.balance > 0.004 && row.status !== "returned" && !isNote;
  const w = (fn: () => void) => () => { close(); fn(); };
  return (
    <div>
      <MenuItem icon={<Eye />} href={links.view(row.id)}>View bill</MenuItem>
      {row.isDeleted ? (
        !readOnly && (<><MenuSep /><MenuItem icon={<RotateCcw />} onClick={w(onRestore)}>Restore</MenuItem><MenuItem icon={<Trash2 />} tone="danger" onClick={w(onPurge)}>Delete forever…</MenuItem></>)
      ) : (
        <>
          {!readOnly && <MenuItem icon={<Pencil />} href={links.edit(row.id)}>Edit</MenuItem>}
          {issued && <MenuItem icon={<Printer />} href={links.print(row.id)} onClick={close}>Download / print</MenuItem>}
          {!readOnly && issued && <MenuItem icon={<Link2 />} onClick={w(onShare)}>Copy share link</MenuItem>}
          {!readOnly && (
            <>
              <MenuSep />
              {owes && <MenuItem icon={<Wallet />} onClick={w(onPay)}>Record payment</MenuItem>}
              {owes && <MenuItem icon={<BellRing />} onClick={w(onEmail)}>Email a reminder</MenuItem>}
              {owes && <MenuItem icon={<MessageCircle />} onClick={w(onWhatsapp)}>WhatsApp reminder</MenuItem>}
              {issued && !isNote && <MenuItem icon={row.isReturned ? <Undo /> : <Undo2 />} onClick={w(onReturn)}>{row.isReturned ? "Undo return" : "Mark returned"}</MenuItem>}
              {issued && !isNote && <MenuItem icon={<FileMinus2 />} onClick={w(onCredit)}>Create credit note</MenuItem>}
              <MenuItem icon={<Copy />} onClick={w(onDuplicate)}>Duplicate</MenuItem>
              {issued && !isNote && <MenuItem icon={<Repeat />} onClick={w(onRecurring)}>Repeat on a schedule</MenuItem>}
              <MenuSep />
              <MenuItem icon={<Trash2 />} tone="danger" onClick={w(onTrash)}>Move to trash</MenuItem>
            </>
          )}
        </>
      )}
    </div>
  );
}

function PresetMenu({ f, presets, base, close, apply, refresh }: { f: BillFilters; presets: Preset[]; base: string; close: () => void; apply: (qs: string) => void; refresh: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const current = filtersToSearch({ ...f, page: 1 }, { withPaging: false });
  void base;
  return (
    <div className="p-1">
      <p className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Saved views</p>
      {presets.length === 0 && <p className="px-2 pb-2 text-[12.5px] text-muted">None yet. Set some filters, then save them here.</p>}
      <ul className="max-h-56 overflow-auto">
        {presets.map((pr) => (
          <li key={pr.id} className="group flex items-center gap-1 rounded-xl hover:bg-mist">
            <button onClick={() => { apply(pr.query); close(); }} className="min-w-0 flex-1 truncate px-2.5 py-2 text-left text-[13px] font-medium">{pr.name}</button>
            <button onClick={() => start(async () => { await deletePreset({ id: pr.id }); refresh(); })} aria-label={`Delete ${pr.name}`} className="mr-1 grid size-7 place-items-center rounded-full text-faint opacity-0 transition hover:bg-sale/10 hover:text-sale group-hover:opacity-100"><X className="size-3.5" /></button>
          </li>
        ))}
      </ul>
      <div className="mt-1 border-t border-line p-2">
        <div className="flex gap-1.5">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this view" maxLength={60} className="h-9 min-w-0 flex-1 rounded-lg border border-line px-2.5 text-[13px] outline-none focus:border-brand" />
          <button disabled={pending || !name.trim()} onClick={() => start(async () => {
            const r = await savePreset({ name, query: current });
            if (r.ok) { toast({ kind: "success", title: r.message }); setName(""); refresh(); } else toast({ kind: "error", title: r.error });
          })} className="h-9 rounded-lg bg-brand px-3 text-[13px] font-semibold text-white disabled:opacity-50">Save</button>
        </div>
        <p className="mt-1.5 text-[11px] text-faint">{current ? "Saves your current filters." : "Tip: add a filter first."}</p>
      </div>
    </div>
  );
}

function FilterSheet({ open, onClose, f, years, apply }: { open: boolean; onClose: () => void; f: BillFilters; years: number[]; apply: (p: Partial<BillFilters>) => void }) {
  const [d, setD] = useState(f);
  useEffect(() => { if (open) setD(f); }, [open, f]);
  const set = <K extends keyof BillFilters>(k: K, v: BillFilters[K]) => setD((x) => ({ ...x, [k]: v }));
  const fys = years.flatMap((y) => [y, y - 1]).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => b - a);
  return (
    <Sheet open={open} onClose={onClose} title="Filter bills">
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>Payment</label><select className={fieldCls} value={d.pay} onChange={(e) => set("pay", e.target.value as BillFilters["pay"])}><option value="">Any</option><option value="pending">Pending</option><option value="partial">Partial</option><option value="paid">Paid</option></select></div>
          <div><label className={labelCls}>Returns</label><select className={fieldCls} value={d.ret} onChange={(e) => set("ret", e.target.value as BillFilters["ret"])}><option value="">Any</option><option value="returned">Returned only</option><option value="kept">Not returned</option></select></div>
        </div>
        <div><label className={labelCls}>Bill type</label><select className={fieldCls} value={d.docType} onChange={(e) => set("docType", e.target.value)}><option value="">All types</option>{(Object.keys(DOC_TYPES) as DocType[]).map((t) => <option key={t} value={t}>{DOC_TYPES[t].label}</option>)}</select></div>
        <fieldset className="rounded-2xl border border-line p-3.5">
          <legend className="px-1.5 text-[12px] font-semibold text-muted">When</legend>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><label className={labelCls}>Financial year</label><select className={fieldCls} value={d.fy} onChange={(e) => setD((x) => ({ ...x, fy: e.target.value, year: "", month: "", week: "", from: "", to: "" }))}><option value="">Any</option>{fys.map((y) => <option key={y} value={y}>{fyLabel(String(y))}</option>)}</select></div>
            <div><label className={labelCls}>Year</label><select className={fieldCls} value={d.year} onChange={(e) => setD((x) => ({ ...x, year: e.target.value, fy: "", from: "", to: "" }))}><option value="">Any</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
            <div><label className={labelCls}>Month</label><select className={fieldCls} value={d.month} onChange={(e) => setD((x) => ({ ...x, month: e.target.value, fy: "", from: "", to: "", week: "" }))}><option value="">Any</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></div>
            <div><label className={labelCls}>Week no.</label><input className={fieldCls} inputMode="numeric" value={d.week} onChange={(e) => setD((x) => ({ ...x, week: e.target.value.replace(/\D/g, "").slice(0, 2), month: "", fy: "", from: "", to: "" }))} placeholder="1–53" /></div>
            <div />
            <div><label className={labelCls}>From</label><input type="date" className={fieldCls} value={d.from} onChange={(e) => setD((x) => ({ ...x, from: e.target.value, year: "", month: "", week: "", fy: "" }))} /></div>
            <div><label className={labelCls}>To</label><input type="date" className={fieldCls} value={d.to} onChange={(e) => setD((x) => ({ ...x, to: e.target.value, year: "", month: "", week: "", fy: "" }))} /></div>
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>Amount from (₹)</label><input className={fieldCls} inputMode="decimal" value={d.min} onChange={(e) => set("min", e.target.value.replace(/[^\d.]/g, ""))} /></div>
          <div><label className={labelCls}>Amount up to (₹)</label><input className={fieldCls} inputMode="decimal" value={d.max} onChange={(e) => set("max", e.target.value.replace(/[^\d.]/g, ""))} /></div>
        </div>
        <div><label className={labelCls}>Customer GSTIN</label><input className={cn(fieldCls, "font-mono uppercase")} value={d.gstin} maxLength={15} onChange={(e) => set("gstin", e.target.value.toUpperCase())} /></div>
        <div><label className={labelCls}>Product or service name</label><input className={fieldCls} value={d.product} onChange={(e) => set("product", e.target.value)} placeholder="Bills containing…" /></div>
        <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-line bg-white px-5 pb-2 pt-3">
          <button onClick={() => apply({ ...f, pay: "", ret: "", docType: "", fy: "", year: "", month: "", week: "", from: "", to: "", min: "", max: "", gstin: "", product: "" })} className="h-11 flex-1 rounded-xl border border-line text-[14px] font-semibold hover:bg-mist">Clear</button>
          <button onClick={() => apply({ pay: d.pay, ret: d.ret, docType: d.docType, fy: d.fy, year: d.year, month: d.month, week: d.week, from: d.from, to: d.to, min: d.min, max: d.max, gstin: d.gstin, product: d.product })} className="h-11 flex-[2] rounded-xl bg-brand text-[14px] font-semibold text-white hover:bg-brand-600">Show bills</button>
        </div>
      </div>
    </Sheet>
  );
}

function QuickFind({ open, onClose, links }: { open: boolean; onClose: () => void; links: ReturnType<typeof billLinks> }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<QuickHit[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setQ(""); setHits([]); setActive(0); setTimeout(() => input.current?.focus(), 30); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const term = q.trim();
    if (!term) { setHits([]); return; }
    setLoading(true);
    const t = setTimeout(async () => { setHits(await quickSearch(term)); setActive(0); setLoading(false); }, 180);
    return () => clearTimeout(t);
  }, [q, open]);
  const openHit = (h?: QuickHit) => { if (!h) return; onClose(); router.push(links.view(h.id)); };
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[960] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Quick find">
          <motion.div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div initial={{ opacity: 0, y: -12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.97 }} transition={{ duration: 0.16 }} className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-lift">
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-5 text-faint" />
              <input
                ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a bill by customer, number, GSTIN…" className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
                onKeyDown={(e) => {
                  if (e.key === "Escape") onClose();
                  if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
                  if (e.key === "Enter") openHit(hits[active]);
                }}
              />
              <kbd className="rounded border border-line bg-mist px-1.5 text-[10px] font-semibold text-muted">Esc</kbd>
            </div>
            <ul className="max-h-[50vh] overflow-auto p-1.5">
              {hits.map((h, i) => (
                <li key={h.id}>
                  <button onMouseEnter={() => setActive(i)} onClick={() => openHit(h)} className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition", i === active ? "bg-brand-50" : "")}>
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-mist text-muted"><BadgeIndianRupee className="size-4" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{h.customerName || "Walk-in"}</span><span className="block truncate text-[12px] text-muted">{h.invoiceNo ?? "Draft"} · {fmtDate(h.invoiceDate)}</span></span>
                    <span className="text-right"><span className="block text-[13px] font-semibold tabular-nums">{inr(h.grandTotal)}</span><StatusChip status={h.status} /></span>
                  </button>
                </li>
              ))}
              {!hits.length && <li className="px-4 py-8 text-center text-[13px] text-faint">{loading ? "Searching…" : q.trim() ? "No bills found." : "Start typing — it searches every bill you have."}</li>}
            </ul>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function DashboardSkeleton() {
  return (
    <div>
      <Skeleton className="mb-2 h-4 w-28" /><Skeleton className="mb-6 h-8 w-48" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">{Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-[98px] rounded-2xl" />)}</div>
      <div className="mt-4 grid gap-3 lg:grid-cols-3"><Skeleton className="h-64 rounded-2xl lg:col-span-2" /><Skeleton className="h-64 rounded-2xl" /></div>
      <div className="mt-4 rounded-2xl border border-line bg-white"><TableSkeleton /></div>
    </div>
  );
}


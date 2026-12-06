"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Copy, Download, Loader2, Pencil, Plus, Search, Trash2, TriangleAlert, Upload, UserPlus } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import {
  deleteCatalogAction, deleteCustomerAction, deleteProductAction, importCustomersAction, listCatalogAction, mergeCustomersAction, promoteCustomersAction, saveCatalogAction, saveProductAction, adoptCatalogItemAction,
} from "../actions";
import { stateLabel } from "../gst";
import { formatMoney } from "../money";
import { FY_LAUNCH_NOTE, GST_SLABS, UNITS, type CatalogRow, type CustomerListRow, type CustomerRow, type ProductRow } from "../types";
import { CustomerForm, blankCustomer } from "./CustomerForm";
import { ErrorText, StateSelect, inputCls, labelCls, useDebounced } from "./ui";

const addBtn = "inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-95";
const iconBtn = "grid size-9 place-items-center rounded-full text-faint transition hover:bg-mist hover:text-ink";

function SaveBar({ busy, label = "Save" }: { busy: boolean; label?: string }) {
  return (
    <button type="submit" disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-[13.5px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-95 disabled:opacity-60">
      {busy ? <Loader2 className="size-4 animate-spin" /> : null} {label}
    </button>
  );
}

// ---------------------------------------------------------------- products
type PForm = { id?: number; name: string; description: string; hsn: string; unit: string; rate: string; gstRate: string; cessRate: string; isService: boolean; catalogId?: number | null };
const blankP: PForm = { name: "", description: "", hsn: "", unit: "pcs", rate: "", gstRate: "18", cessRate: "0", isService: false };

export function ProductsManager({ rows, total, gstRegistered }: { rows: ProductRow[]; total: number; gstRegistered: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState<PForm | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setErr("");
    const r = await saveProductAction({ id: form.id ?? null, name: form.name, description: form.description, hsn: form.hsn, unit: form.unit || "pcs", rate: parseFloat(form.rate) || 0, gstRate: parseFloat(form.gstRate) || 0, cessRate: parseFloat(form.cessRate) || 0, isService: form.isService, catalogId: form.catalogId ?? null });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast({ kind: "success", title: "Product saved" });
    setForm(null);
    router.refresh();
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={addBtn} onClick={() => { setForm(blankP); setErr(""); }}><Plus className="size-4" /> Add product</button>
        <button className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold hover:bg-mist" onClick={() => setCatOpen(true)}><BookOpen className="size-4" /> Browse default catalogue</button>
        <span className="ml-auto text-[13px] text-muted">{total} saved</span>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-8 text-center">
          <p className="font-display text-lg font-bold">Your products appear here</p>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-muted">Anything you bill is remembered automatically. You can also add products now, or start from 700+ ready items with HSN codes and GST rates.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-semibold">{p.name}</p>
                <p className="truncate text-[12.5px] text-muted">{[p.hsn && `HSN/SAC ${p.hsn}`, `GST ${p.gstRate}%`, p.isService ? "Service" : "Goods", p.timesUsed ? `used ${p.timesUsed}×` : ""].filter(Boolean).join(" · ")}</p>
              </div>
              <p className="text-right text-[14px] font-semibold tabular-nums">₹{formatMoney(p.rate)}<span className="block text-[11px] font-normal text-faint">per {p.unit}</span></p>
              <button className={iconBtn} aria-label={`Edit ${p.name}`} onClick={() => { setForm({ id: p.id, name: p.name, description: p.description, hsn: p.hsn, unit: p.unit, rate: String(p.rate), gstRate: String(p.gstRate), cessRate: String(p.cessRate), isService: p.isService, catalogId: p.catalogId }); setErr(""); }}><Pencil className="size-4" /></button>
              <button className={cn(iconBtn, "hover:text-sale")} aria-label={`Delete ${p.name}`} onClick={async () => { if (!confirm(`Remove “${p.name}” from your products? Past bills are not affected.`)) return; const r = await deleteProductAction(p.id); if (r.ok) router.refresh(); }}><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "Edit product" : "Add product"}>
        {form ? (
          <form onSubmit={submit} className="space-y-3">
            <div><label className={labelCls}>Name</label><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus placeholder="e.g. Cotton shirt — medium" /></div>
            <div><label className={labelCls}>Description <span className="font-normal text-faint">(optional)</span></label><input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>HSN / SAC</label><input className={cn(inputCls, "font-mono")} inputMode="numeric" maxLength={8} value={form.hsn} onChange={(e) => setForm({ ...form, hsn: e.target.value.replace(/\D/g, "") })} /></div>
              <div><label className={labelCls}>Unit</label><input className={inputCls} list="p-units" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /><datalist id="p-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist></div>
              <div><label className={labelCls}>Price ₹</label><input className={inputCls} inputMode="decimal" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></div>
              <div><label className={labelCls}>GST %</label><input className={inputCls} list="p-slabs" inputMode="decimal" value={form.gstRate} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} disabled={!gstRegistered} /><datalist id="p-slabs">{GST_SLABS.map((g) => <option key={g} value={g} />)}</datalist></div>
            </div>
            <label className="flex items-center justify-between rounded-xl bg-mist px-3.5 py-2.5 text-[13.5px]">It's a service <LiquidToggle checked={form.isService} onChange={(v) => setForm({ ...form, isService: v })} label="Service" /></label>
            <p className="text-[12px] text-faint">{FY_LAUNCH_NOTE}</p>
            <ErrorText>{err}</ErrorText>
            <SaveBar busy={busy} />
          </form>
        ) : null}
      </Sheet>
      <CatalogBrowser open={catOpen} onClose={() => setCatOpen(false)} />
    </>
  );
}

/** Browse the default catalogue and copy items into "my products" with your own price. */
function CatalogBrowser({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 250);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: CatalogRow[]; total: number }>({ rows: [], total: 0 });
  const [rates, setRates] = useState<Record<number, string>>({});
  useEffect(() => setPage(1), [dq]);
  useEffect(() => {
    if (!open) return;
    let off = false;
    void listCatalogAction({ q: dq, page }).then((r) => !off && setData(r));
    return () => { off = true; };
  }, [open, dq, page]);
  return (
    <Sheet open={open} onClose={onClose} title="Default catalogue">
      <div className="relative mb-3"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" /><input className={cn(inputCls, "pl-9")} placeholder="Search shirts, 6109, web hosting, cement…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <p className="mb-3 flex items-start gap-2 rounded-xl bg-gold/10 px-3 py-2 text-[12.5px]"><TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-gold" /> {FY_LAUNCH_NOTE} Items marked “verify” are the ones we're least sure of.</p>
      <ul className="space-y-2">
        {data.rows.map((c) => (
          <li key={c.id} className="rounded-xl border border-line p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><p className="text-[14px] font-semibold leading-snug">{c.name}</p><p className="text-[12px] text-muted">{c.category} · {c.isService ? "SAC" : "HSN"} {c.hsn} · GST {c.gstRate}%{c.verify ? " · verify" : ""}</p></div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input className={cn(inputCls, "h-9 w-28")} inputMode="decimal" placeholder="Your price ₹" value={rates[c.id] ?? ""} onChange={(e) => setRates({ ...rates, [c.id]: e.target.value })} />
              <button className="h-9 rounded-full bg-ink px-4 text-[12.5px] font-semibold text-white transition hover:bg-night-2 active:scale-95" onClick={async () => { const r = await adoptCatalogItemAction(c.id, parseFloat(rates[c.id] ?? "") || 0); if (r.ok) { toast({ kind: "success", title: "Added to your products" }); router.refresh(); } else toast({ kind: "error", title: "Couldn't add it", body: r.error }); }}>Use this</button>
            </div>
          </li>
        ))}
      </ul>
      {data.rows.length === 0 ? <p className="py-6 text-center text-[13.5px] text-muted">Nothing matches — you can still type any item on a bill.</p> : null}
      {data.total > 30 ? (
        <div className="mt-4 flex items-center justify-between text-[13px]">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-full border border-line px-4 py-2 font-semibold disabled:opacity-40">Previous</button>
          <span className="text-muted">{page} / {Math.ceil(data.total / 30)}</span>
          <button disabled={page >= Math.ceil(data.total / 30)} onClick={() => setPage(page + 1)} className="rounded-full border border-line px-4 py-2 font-semibold disabled:opacity-40">Next</button>
        </div>
      ) : null}
    </Sheet>
  );
}

// ---------------------------------------------------------------- customers
const CSV_COLS = ["name", "business_name", "gstin", "pan", "mobile", "email", "state", "billing_address", "shipping_address", "tags", "notes", "credit_limit", "payment_terms_days", "birthday", "anniversary"];
/** Small RFC-4180 CSV reader (quotes, commas and newlines inside quotes). */
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur);
  if (row.some((x) => x.trim())) rows.push(row);
  const head = (rows.shift() ?? []).map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

export function CustomersManager({ rows, total, base, isAdmin, dups, tags, activeTag }: { rows: CustomerListRow[]; total: number; base: string; isAdmin: boolean; dups: CustomerRow[][]; tags: string[]; activeTag?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [sel, setSel] = useState<number[]>([]);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [keep, setKeep] = useState(0);
  const [busy, setBusy] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const picked = rows.filter((r) => sel.includes(r.id));

  const merge = async (primary: number, ids: number[]) => {
    setBusy("merge");
    const r = await mergeCustomersAction(primary, ids);
    setBusy("");
    if (!r.ok) return toast({ kind: "error", title: "Couldn't merge", body: r.error });
    toast({ kind: "success", title: `Merged ${r.merged} duplicate${r.merged > 1 ? "s" : ""}` });
    setSel([]);
    setMergeOpen(false);
    router.refresh();
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy("import");
    const data = parseCsv(await f.text());
    const r = await importCustomersAction(data);
    setBusy("");
    if (fileRef.current) fileRef.current.value = "";
    if (!r.ok) return toast({ kind: "error", title: "Couldn't import", body: r.error });
    toast({ kind: "success", title: `Imported: ${r.created} new, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped` : ""}`, body: r.problems.slice(0, 3).join("\n") || undefined });
    router.refresh();
  };
  const promote = async () => {
    setBusy("promote");
    const r = await promoteCustomersAction();
    setBusy("");
    if (!r.ok) return toast({ kind: "error", title: "Couldn't import", body: r.error });
    toast({ kind: "success", title: r.fromOrders + r.fromLeads ? `Added ${r.fromOrders} from orders, ${r.fromLeads} from enquiries` : "Everyone from your orders is already saved" });
    router.refresh();
  };
  const sample = () => {
    const blob = new Blob([`${CSV_COLS.join(",")}\nAsha Traders,Asha Traders Pvt Ltd,27AAPFU0939F1ZV,,9876543210,asha@example.in,Maharashtra,"12 Market Rd, Pune",,"wholesale, Pune",Pays on time,50000,15,,\n`], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "customers-sample.csv";
    a.click();
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={addBtn} onClick={() => setAdding(true)}><Plus className="size-4" /> Add customer</button>
        <button className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold hover:bg-mist disabled:opacity-60" onClick={promote} disabled={Boolean(busy)}>{busy === "promote" ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />} Add from orders &amp; enquiries</button>
        <button className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold hover:bg-mist" onClick={() => fileRef.current?.click()} disabled={Boolean(busy)}>{busy === "import" ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Import CSV</button>
        <a className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold hover:bg-mist" href={`${base}/customers/export`}><Download className="size-4" /> Export CSV</a>
        <button className="text-[12.5px] font-semibold text-brand" onClick={sample}>Sample file</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        <span className="ml-auto text-[13px] text-muted">{total} customers</span>
      </div>
      {tags.length ? (
        <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto">
          <Link href={`${base}/customers`} className={cn("whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-semibold", !activeTag ? "bg-ink text-white" : "bg-mist text-muted")}>All</Link>
          {tags.map((t) => <Link key={t} href={`${base}/customers?tag=${encodeURIComponent(t)}`} className={cn("whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-semibold", activeTag === t ? "bg-ink text-white" : "bg-mist text-muted")}>{t}</Link>)}
        </div>
      ) : null}
      {dups.length ? (
        <div className="mb-4 rounded-2xl border border-gold/40 bg-gold/10 p-4 text-[13.5px]">
          <p className="mb-2 flex items-center gap-2 font-semibold"><Copy className="size-4 text-gold" /> {dups.length} possible duplicate{dups.length > 1 ? "s" : ""}</p>
          <ul className="space-y-2">
            {dups.slice(0, 4).map((g) => (
              <li key={g[0]!.id} className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 truncate">{g.map((c) => c.name).join(" · ")}</span>
                <button className="rounded-full bg-white px-3 py-1.5 text-[12.5px] font-semibold shadow-card" disabled={busy === "merge"} onClick={() => merge(g[0]!.id, g.map((c) => c.id))}>Merge into “{g[0]!.name}”</button></li>
            ))}
          </ul>
        </div>
      ) : null}
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-8 text-center"><p className="font-display text-lg font-bold">Customers fill in as you bill</p><p className="mx-auto mt-1 max-w-md text-[14px] text-muted">Every customer you bill is saved. You can also add them here, import a CSV, or pull in the people behind your orders and enquiries.</p></div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              <input type="checkbox" className="size-4 accent-brand" checked={sel.includes(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${c.name}`} />
              <Link href={`${base}/customers/${c.id}`} className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-semibold hover:text-brand">{c.name}{c.businessName && c.businessName !== c.name ? <span className="font-normal text-muted"> · {c.businessName}</span> : null}</p>
                <p className="truncate text-[12.5px] text-muted">{[c.mobile, c.gstin || (c.pan && `PAN ${c.pan}`), stateLabel(c.stateCode), c.tags].filter(Boolean).join(" · ") || "No details yet"}</p>
              </Link>
              <p className="hidden text-right text-[13px] sm:block"><b className="tabular-nums">₹{formatMoney(c.billed)}</b><span className={cn("block text-[11.5px]", c.outstanding > 0 ? "font-semibold text-sale" : "text-faint")}>{c.outstanding > 0 ? `₹${formatMoney(c.outstanding)} due` : `${c.bills} bills`}</span></p>
              <Link href={`${base}/new?customer=${c.id}`} className="rounded-full bg-brand/10 px-3 py-1.5 text-[12.5px] font-semibold text-brand">New bill</Link>
              <button className={cn(iconBtn, "hover:text-sale")} aria-label={`Delete ${c.name}`} onClick={async () => { if (!confirm(`Remove ${c.name}? Their past bills stay as they are.`)) return; const r = await deleteCustomerAction(c.id); if (r.ok) router.refresh(); }}><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {sel.length > 1 ? (
        <div className="sticky bottom-[76px] z-20 mt-3 flex items-center justify-between rounded-2xl border border-line bg-white/95 p-3 shadow-lift backdrop-blur lg:bottom-3">
          <span className="text-[13px] font-semibold">{sel.length} selected</span>
          <button className={addBtn} onClick={() => { setKeep(sel[0]!); setMergeOpen(true); }}>Merge selected</button>
        </div>
      ) : null}
      <Sheet open={mergeOpen} onClose={() => setMergeOpen(false)} title="Merge customers">
        <p className="mb-3 text-[13.5px] text-muted">Pick the record to keep. Bills and addresses of the others move to it, blank fields are filled in, and the others are removed.</p>
        <ul className="space-y-2">{picked.map((c) => <li key={c.id}><label className="flex items-center gap-3 rounded-xl border border-line p-3 text-[14px]"><input type="radio" name="keep" checked={keep === c.id} onChange={() => setKeep(c.id)} className="accent-brand" /><span className="min-w-0"><b className="block truncate">{c.name}</b><span className="text-[12px] text-muted">{[c.mobile, c.gstin].filter(Boolean).join(" · ")} · {c.bills} bills</span></span></label></li>)}</ul>
        <button className={cn(addBtn, "mt-4")} disabled={busy === "merge"} onClick={() => merge(keep, sel)}>{busy === "merge" ? <Loader2 className="size-4 animate-spin" /> : null} Merge {sel.length} into one</button>
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add customer">
        {adding ? <CustomerForm initial={blankCustomer} isAdmin={isAdmin} onSaved={(id) => { setAdding(false); router.push(`${base}/customers/${id}`); }} /> : null}
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------- admin catalogue
type KForm = { id?: number; name: string; category: string; hsn: string; gstRate: string; cessRate: string; unit: string; isService: boolean; keywords: string; verify: boolean; isActive: boolean };
const blankK: KForm = { name: "", category: "", hsn: "", gstRate: "18", cessRate: "0", unit: "pcs", isService: false, keywords: "", verify: false, isActive: true };

export function CatalogAdmin({ rows, categories }: { rows: CatalogRow[]; categories: string[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState<KForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setErr("");
    const r = await saveCatalogAction({ id: form.id ?? null, name: form.name, category: form.category, hsn: form.hsn, gstRate: parseFloat(form.gstRate) || 0, cessRate: parseFloat(form.cessRate) || 0, unit: form.unit, isService: form.isService, keywords: form.keywords, verify: form.verify, isActive: form.isActive });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast({ kind: "success", title: "Catalogue item saved" });
    setForm(null);
    router.refresh();
  };
  return (
    <>
      <div className="mb-4"><button className={addBtn} onClick={() => { setForm(blankK); setErr(""); }}><Plus className="size-4" /> Add catalogue item</button></div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[720px] text-left text-[13.5px]">
          <thead><tr className="border-b border-line text-[11px] uppercase tracking-wider text-faint"><th className="px-4 py-2.5">Item</th><th className="px-3 py-2.5">Category</th><th className="px-3 py-2.5">HSN/SAC</th><th className="px-3 py-2.5 text-right">GST</th><th className="px-3 py-2.5">Status</th><th /></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-b border-line/60 last:border-0">
                <td className="max-w-[300px] truncate px-4 py-2.5 font-medium">{c.name}</td>
                <td className="px-3 py-2.5 text-muted">{c.category}</td>
                <td className="px-3 py-2.5 font-mono text-[12.5px]">{c.hsn}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{c.gstRate}%</td>
                <td className="px-3 py-2.5">{c.verify ? <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[11.5px] font-semibold text-gold">verify</span> : <span className="text-[12px] text-faint">ok</span>}{!c.isActive ? <span className="ml-1 text-[11.5px] text-sale">hidden</span> : null}</td>
                <td className="px-3 py-2.5 text-right"><button className={iconBtn} aria-label={`Edit ${c.name}`} onClick={() => { setForm({ id: c.id, name: c.name, category: c.category, hsn: c.hsn, gstRate: String(c.gstRate), cessRate: String(c.cessRate), unit: c.unit, isService: c.isService, keywords: c.keywords, verify: c.verify, isActive: c.isActive }); setErr(""); }}><Pencil className="size-4" /></button><button className={cn(iconBtn, "hover:text-sale")} aria-label={`Hide ${c.name}`} onClick={async () => { if (!confirm(`Hide “${c.name}” from everyone's autocomplete?`)) return; const r = await deleteCatalogAction(c.id); if (r.ok) router.refresh(); }}><Trash2 className="size-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AnimatePresence>{rows.length === 0 ? <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-8 text-center text-muted">No items match.</motion.p> : null}</AnimatePresence>
      <Sheet open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "Edit catalogue item" : "Add catalogue item"}>
        {form ? (
          <form onSubmit={submit} className="space-y-3">
            <div><label className={labelCls}>Name</label><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></div>
            <div><label className={labelCls}>Category</label><input className={inputCls} list="k-cats" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /><datalist id="k-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>HSN / SAC (4, 6 or 8 digits)</label><input className={cn(inputCls, "font-mono")} inputMode="numeric" maxLength={8} value={form.hsn} onChange={(e) => setForm({ ...form, hsn: e.target.value.replace(/\D/g, "") })} /></div>
              <div><label className={labelCls}>Unit</label><input className={inputCls} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
              <div><label className={labelCls}>GST %</label><input className={inputCls} inputMode="decimal" value={form.gstRate} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} /></div>
              <div><label className={labelCls}>Cess %</label><input className={inputCls} inputMode="decimal" value={form.cessRate} onChange={(e) => setForm({ ...form, cessRate: e.target.value })} /></div>
            </div>
            <div><label className={labelCls}>Search keywords</label><input className={inputCls} value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} placeholder="synonyms people might type" /></div>
            <label className="flex items-center justify-between rounded-xl bg-mist px-3.5 py-2.5 text-[13.5px]">Service (SAC) <LiquidToggle checked={form.isService} onChange={(v) => setForm({ ...form, isService: v })} label="Service" /></label>
            <label className="flex items-center justify-between rounded-xl bg-mist px-3.5 py-2.5 text-[13.5px]">Needs verification (rate not certain) <LiquidToggle checked={form.verify} onChange={(v) => setForm({ ...form, verify: v })} label="Verify" /></label>
            <label className="flex items-center justify-between rounded-xl bg-mist px-3.5 py-2.5 text-[13.5px]">Visible to everyone <LiquidToggle checked={form.isActive} onChange={(v) => setForm({ ...form, isActive: v })} label="Active" /></label>
            <ErrorText>{err}</ErrorText>
            <SaveBar busy={busy} />
          </form>
        ) : null}
      </Sheet>
    </>
  );
}

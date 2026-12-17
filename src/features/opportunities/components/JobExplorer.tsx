"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL, KIND_LABEL, type JobCard } from "../types";
import { JobCardView } from "./JobCardView";

// Filters run in the browser over the (cached) list, so /opportunities stays a shared static page. The URL keeps the filters (?kind=&where=&city=&cat=&company=&q=) for sharing.
type F = { q: string; kind: string; where: string; city: string; cat: string; company: string };
const EMPTY: F = { q: "", kind: "", where: "", city: "", cat: "", company: "" };
const KEYS: [keyof F, string][] = [["q", "q"], ["kind", "kind"], ["where", "where"], ["city", "city"], ["cat", "cat"], ["company", "company"]];

export function JobExplorer({ jobs }: { jobs: JobCard[] }) {
  const [f, setF] = useState<F>(EMPTY);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const next = { ...EMPTY };
    for (const [k, p] of KEYS) next[k] = sp.get(p) ?? "";
    setF(next);
  }, []);
  const set = (patch: Partial<F>) => {
    setF((cur) => {
      const n = { ...cur, ...patch };
      const sp = new URLSearchParams();
      for (const [k, p] of KEYS) if (n[k]) sp.set(p, n[k]);
      window.history.replaceState(null, "", sp.size ? `?${sp}` : window.location.pathname);
      return n;
    });
  };
  const cities = useMemo(() => [...new Set(jobs.map((j) => j.city).filter((c): c is string => !!c))].sort(), [jobs]);
  const cats = useMemo(() => [...new Set(jobs.map((j) => j.category))], [jobs]);
  const companies = useMemo(() => [...new Set(jobs.map((j) => j.company_name))].sort(), [jobs]);
  const list = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return jobs.filter((j) =>
      (!f.kind || j.kind === f.kind) && (!f.where || j.location_mode === f.where) && (!f.city || j.city === f.city) && (!f.cat || j.category === f.cat) && (!f.company || j.company_name === f.company) &&
      (!q || `${j.title} ${j.company_name} ${j.skills ?? ""} ${j.summary ?? ""} ${j.city ?? ""}`.toLowerCase().includes(q)));
  }, [jobs, f]);
  const active = KEYS.some(([k]) => f[k]);
  const sel = "h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
  return (
    <div id="roles" className="scroll-mt-24">
      <div className="rounded-3xl border border-line bg-white p-3 shadow-card sm:p-4">
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search roles</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Search by role, skill, company or city" className={cn(sel, "pl-10")} />
          </label>
          <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line px-4 text-[14px] font-semibold md:hidden" aria-expanded={open}>
            <SlidersHorizontal className="size-4" /> Filters
          </button>
        </div>
        <div className={cn("mt-3 grid-cols-2 gap-2 md:grid md:grid-cols-5", open ? "grid" : "hidden")}>
          <select aria-label="Type" value={f.kind} onChange={(e) => set({ kind: e.target.value })} className={sel}>
            <option value="">Any type</option>
            {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select aria-label="Where" value={f.where} onChange={(e) => set({ where: e.target.value })} className={sel}>
            <option value="">Remote or on-site</option>
            <option value="remote">Remote</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option>
          </select>
          <select aria-label="City" value={f.city} onChange={(e) => set({ city: e.target.value })} className={sel}>
            <option value="">Any city</option>
            {cities.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select aria-label="Category" value={f.cat} onChange={(e) => set({ cat: e.target.value })} className={sel}>
            <option value="">Any category</option>
            {cats.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c] ?? c}</option>)}
          </select>
          <select aria-label="Company" value={f.company} onChange={(e) => set({ company: e.target.value })} className={cn(sel, "col-span-2 md:col-span-1")}>
            <option value="">Any company</option>
            {companies.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <div className="mt-5 flex items-center justify-between text-[13px] text-muted" aria-live="polite">
        <p><b className="text-ink">{list.length}</b> {list.length === 1 ? "opportunity" : "opportunities"}{active ? " match" : " open now"}</p>
        {active && <button onClick={() => set(EMPTY)} className="inline-flex items-center gap-1 font-semibold text-brand"><X className="size-3.5" /> Clear filters</button>}
      </div>
      {list.length ? (
        <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((j) => <JobCardView key={j.id} job={j} />)}</ul>
      ) : (
        <div className="mt-4 rounded-3xl border border-dashed border-line bg-white p-10 text-center">
          <p className="font-display text-lg font-bold">Nothing matches that yet</p>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-muted">Try fewer filters, or send an open application and our HR team will write to you when something fits.</p>
        </div>
      )}
    </div>
  );
}

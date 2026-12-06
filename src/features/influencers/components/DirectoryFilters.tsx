"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, SlidersHorizontal } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { BANDS, LANGUAGES, NICHES, PLATFORMS } from "../config";
import { fieldCls } from "./ActionForm";

// Filters live in the URL (?platform=&niche=…) so results are shareable and server-rendered. `keep` carries params such as tab=creators.
export function DirectoryFilters({ states, keep = [] }: { states: string[]; keep?: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const get = (k: string) => sp.get(k) ?? "";
  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams();
    for (const [k, v] of sp.entries()) if (keep.includes(k) || patch[k] === undefined) next.set(k, v);
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
    start(() => router.replace(`${path}?${next.toString()}`, { scroll: false }));
  };
  const active = ["niche", "language", "band", "state", "verified", "sort"].filter((k) => get(k)).length;

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            go({ q: String(new FormData(e.currentTarget).get("q") ?? "").trim() || null });
          }}
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <input name="q" defaultValue={get("q")} placeholder="Search by name, city or topic" className={cn(fieldCls, "h-12 pl-10")} />
        </form>
        <button onClick={() => setOpen(true)} className="relative inline-flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[14px] font-semibold hover:border-ink">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <SlidersHorizontal className="size-4" />} Filters
          {active > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand text-[11px] text-white">{active}</span>}
        </button>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Chip on={!get("platform")} onClick={() => go({ platform: null })}>All platforms</Chip>
        {PLATFORMS.map((p) => (
          <Chip key={p.slug} on={get("platform") === p.slug} onClick={() => go({ platform: get("platform") === p.slug ? null : p.slug })}>{p.label.replace(" (Twitter)", "")}</Chip>
        ))}
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title="Filter creators">
        <div className="space-y-4 p-5">
          <Sel label="Topic" value={get("niche")} onChange={(v) => go({ niche: v || null })} options={NICHES.map((n) => [n.slug, n.label])} any="Any topic" />
          <Sel label="Language" value={get("language")} onChange={(v) => go({ language: v || null })} options={LANGUAGES.map((n) => [n.slug, n.label])} any="Any language" />
          <Sel label="Audience size" value={get("band")} onChange={(v) => go({ band: v || null })} options={BANDS.map((n) => [n.slug, n.label])} any="Any size" />
          <Sel label="State" value={get("state")} onChange={(v) => go({ state: v || null })} options={states.map((s) => [s, s])} any="Anywhere in India" />
          <Sel label="Sort by" value={get("sort")} onChange={(v) => go({ sort: v || null })} options={[["followers", "Most followers"], ["price", "Lowest price"]]} any="Best rated" />
          <div className="flex items-center justify-between rounded-xl bg-mist px-4 py-3">
            <span className="text-[14px] font-medium">Verified by Sky only</span>
            <LiquidToggle checked={get("verified") === "1"} onChange={(v) => go({ verified: v ? "1" : null })} label="Verified only" />
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={() => { go({ niche: null, language: null, band: null, state: null, verified: null, sort: null }); setOpen(false); }} className="h-11 flex-1 rounded-full border border-line text-[14px] font-semibold">Clear</button>
            <button onClick={() => setOpen(false)} className="h-11 flex-1 rounded-full bg-brand text-[14px] font-semibold text-white">Show creators</button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className={cn("shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-semibold transition active:scale-95", on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink")}>{children}</button>
);
function Sel({ label, value, onChange, options, any }: { label: string; value: string; onChange: (v: string) => void; options: string[][]; any: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(fieldCls, "h-11")}>
        <option value="">{any}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

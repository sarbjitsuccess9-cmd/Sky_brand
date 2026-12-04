"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Globe2, Layers, Lightbulb, Search, Store, X } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import { TypeCard, type TypeCardData } from "./TypeCard";
import { buildIndex, suggest } from "../suggest";

export type DirectorySector = { slug: string; name: string; tagline: string | null; image: string; type_count: number };
export type DirectoryType = TypeCardData & { sector: string; keywords: string | null };
type Mode = "all" | "online" | "offline" | "hybrid";

const MODES: { value: Mode; label: string; icon: typeof Globe2 }[] = [
  { value: "all", label: "Everything", icon: Layers },
  { value: "online", label: "Online", icon: Globe2 },
  { value: "offline", label: "Offline", icon: Store },
  { value: "hybrid", label: "Both", icon: ArrowRight },
];

/** /business — search, sector tiles and the online/offline switch, all filtered in the browser (≈300 rows). */
export function BusinessDirectory({ sectors, types, initial }: { sectors: DirectorySector[]; types: DirectoryType[]; initial: { q?: string; sector?: string; mode?: string } }) {
  const [q, setQ] = useState(initial.q ?? "");
  const [sector, setSector] = useState<string>(sectors.some((s) => s.slug === initial.sector) ? initial.sector! : "all");
  const [mode, setMode] = useState<Mode>((["online", "offline", "hybrid"].includes(initial.mode ?? "") ? initial.mode : "all") as Mode);

  // Keep the URL shareable without a server round trip.
  useEffect(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (sector !== "all") p.set("sector", sector);
    if (mode !== "all") p.set("mode", mode);
    const s = p.toString();
    window.history.replaceState(null, "", s ? `/business?${s}` : "/business");
  }, [q, sector, mode]);

  // Weighted, typo-tolerant search: name > keywords/synonyms > sector > description (src/features/business/suggest.ts).
  const index = useMemo(() => buildIndex(types.map((t) => ({ key: t.slug, name: t.name, sector: t.sector_name, keywords: t.keywords, tagline: t.tagline }))), [types]);
  const bySlug = useMemo(() => new Map(types.map((t) => [t.slug, t])), [types]);
  const [focus, setFocus] = useState(false);
  const ranked = useMemo(() => (q.trim() ? suggest(index, q, 300).map((r) => bySlug.get(r.item.key)!).filter(Boolean) : null), [index, bySlug, q]);
  const list = useMemo(
    () => (ranked ?? types).filter((t) => (sector === "all" || t.sector === sector) && (mode === "all" || t.mode === mode)),
    [ranked, types, sector, mode],
  );

  const grouped = sector === "all" && !q.trim();
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of types) if (mode === "all" || t.mode === mode) m.set(t.sector, (m.get(t.sector) ?? 0) + 1);
    return m;
  }, [types, mode]);
  const active = sectors.find((s) => s.slug === sector);

  return (
    <div>
      {/* Search + mode switch */}
      <div className="sticky top-[64px] z-20 -mx-4 border-b border-line bg-white/85 px-4 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:border sm:px-3 lg:top-[120px]">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <label className="relative flex h-12 flex-1 items-center gap-2 rounded-xl border border-line bg-white px-4 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
            <Search className="size-4 text-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onFocus={() => setFocus(true)}
              onBlur={() => setFocus(false)}
              autoComplete="off"
              placeholder="Try “cloud kitchen”, “GST filing”, “server building”, “solar”…"
              className="h-full flex-1 bg-transparent text-[15px] outline-none"
              aria-label="Search business types"
            />
            {q && (
              <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="grid size-7 place-items-center rounded-full bg-mist text-muted hover:text-ink">
                <X className="size-3.5" />
              </button>
            )}
            <span className="font-mono text-[11px] text-faint">{list.length}</span>
            {focus && q.trim() && list.length > 0 && (
              <ul className="absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl border border-line bg-white shadow-lift" role="listbox">
                {list.slice(0, 5).map((t) => (
                  <li key={t.slug} role="option" aria-selected={false}>
                    <Link href={`/business/${t.slug}`} onMouseDown={(e) => e.preventDefault()} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-mist">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold">{t.name}</span>
                        <span className="block truncate text-[12px] text-muted">{t.sector_name}</span>
                      </span>
                      <ArrowRight className="size-4 text-brand" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </label>
          <div className="relative grid grid-cols-4 rounded-xl bg-mist p-1" role="radiogroup" aria-label="Online or offline">
            {MODES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                onClick={() => setMode(value)}
                className={cn("relative z-10 flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition", mode === value ? "text-white" : "text-muted hover:text-ink")}
              >
                {mode === value && <motion.span layoutId="biz-mode" className="absolute inset-0 -z-10 rounded-lg bg-ink shadow-card" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <Icon className="size-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sector tiles */}
      <div className="no-scrollbar -mx-4 mt-5 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <SectorTile label="All sectors" count={types.length} active={sector === "all"} onClick={() => setSector("all")} image={sectors[0]?.image ?? ""} all />
        {sectors.map((s) => (
          <SectorTile key={s.slug} label={s.name} count={counts.get(s.slug) ?? 0} image={s.image} active={sector === s.slug} onClick={() => setSector(sector === s.slug ? "all" : s.slug)} />
        ))}
      </div>

      {active && (
        <motion.div key={active.slug} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-night p-5 text-white">
          <div>
            <p className="eyebrow text-glow">Sector</p>
            <p className="mt-1 font-display text-2xl font-bold tracking-tight">{active.name}</p>
            <p className="text-[14px] text-white/65">{active.tagline}</p>
          </div>
          <Link href={`/business/sector/${active.slug}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-ink transition hover:bg-glow">
            Open the {active.name.split(" ")[0]} playbook <ArrowRight className="size-4" />
          </Link>
        </motion.div>
      )}

      {/* Results */}
      <div className="mt-8">
        {list.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-mist/60 px-6 py-14 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-white text-brand shadow-card">
              <Lightbulb className="size-6" />
            </span>
            <p className="font-display text-2xl font-bold tracking-tight">“{q}” sounds like a brand-new idea.</p>
            <p className="max-w-md text-[14px] text-muted">Good. New ideas are welcome — tell the Business Engine about it and we&apos;ll set up the papers, the store and the first customers.</p>
            <Link href="/start" className="mt-2 inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-[14px] font-semibold text-white shadow-glow">
              Turn my idea into a business <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : grouped ? (
          <div className="space-y-12">
            {sectors
              .filter((s) => (counts.get(s.slug) ?? 0) > 0)
              .map((s) => {
                const items = list.filter((t) => t.sector === s.slug);
                return (
                  <section key={s.slug} className="scroll-mt-40">
                    <div className="mb-4 flex items-end justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Img src={s.image} alt="" className="size-12 rounded-xl" />
                        <div>
                          <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">{s.name}</h2>
                          <p className="text-[13px] text-muted">{s.tagline}</p>
                        </div>
                      </div>
                      <Link href={`/business/sector/${s.slug}`} className="hidden shrink-0 items-center gap-1 text-[13px] font-semibold text-brand hover:underline sm:inline-flex">
                        All {items.length} <ArrowRight className="size-3.5" />
                      </Link>
                    </div>
                    <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-4 xl:grid-cols-5">
                      {items.slice(0, 5).map((t) => (
                        <TypeCard key={t.slug} t={t} className="w-[70%] shrink-0 snap-start sm:w-auto" />
                      ))}
                    </div>
                    {items.length > 5 && (
                      <button type="button" onClick={() => setSector(s.slug)} className="mt-3 text-[13px] font-semibold text-muted transition hover:text-ink">
                        + {items.length - 5} more in {s.name}
                      </button>
                    )}
                  </section>
                );
              })}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {list.map((t, i) => (
              <motion.div key={t.slug} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 15) * 0.025 }}>
                <TypeCard t={t} className="h-full" />
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SectorTile({ label, count, image, active, onClick, all }: { label: string; count: number; image: string; active: boolean; onClick: () => void; all?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "group relative h-28 w-40 shrink-0 snap-start overflow-hidden rounded-2xl text-left text-white transition duration-300 sm:h-32 sm:w-48",
        active ? "ring-4 ring-brand ring-offset-2" : "hover:-translate-y-0.5",
        count === 0 && !all && "opacity-40",
      )}
    >
      {all ? <span className="absolute inset-0 bg-gradient-to-br from-brand via-brand-700 to-night" /> : <Img src={image} alt="" className="absolute inset-0 size-full transition duration-700 group-hover:scale-110" />}
      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
      <span className="absolute inset-x-3 bottom-3">
        <span className="block font-display text-[15px] font-bold leading-tight">{label}</span>
        <span className="font-mono text-[11px] text-white/70">{count} types</span>
      </span>
    </button>
  );
}

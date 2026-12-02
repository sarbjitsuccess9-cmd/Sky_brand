"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Lightbulb, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { moduleImage } from "../moduleImage";

type Module = { id: number; module_key: string; name: string; description: string | null; category: string | null; tags: string | null; is_featured: number };

const LABEL: Record<string, string> = {
  trading: "Trading",
  retail: "Retail",
  production: "Manufacturing",
  hospitality: "Hospitality",
  property: "Property",
  marketing: "Marketing",
  services: "Services",
  technology: "Technology",
  creative: "Creative",
  logistics: "Logistics",
  agriculture: "Agri & green",
  education: "Education",
  health: "Health",
};

/** Search all business types (business_modules) and jump into the wizard pre-set to one. */
export function BusinessExplorer({ modules }: { modules: Module[] }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [all, setAll] = useState(false);

  const cats = useMemo(() => {
    const m = new Map<string, number>();
    modules.forEach((x) => x.category && m.set(x.category, (m.get(x.category) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [modules]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return modules.filter(
      (m) =>
        (cat === "all" || m.category === cat) &&
        (!s || `${m.name} ${m.description ?? ""} ${m.tags ?? ""}`.toLowerCase().includes(s)),
    );
  }, [modules, q, cat]);
  const shown = all || q || cat !== "all" ? list : list.slice(0, 17);

  return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="flex h-12 flex-1 items-center gap-3 rounded-full border border-line bg-white px-5 shadow-card transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10 lg:max-w-md">
          <Search className="size-5 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${modules.length} business types — pharmacy, solar, bakery…`} className="h-full flex-1 bg-transparent text-[15px] outline-none" />
        </label>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          {[["all", modules.length] as const, ...cats].map(([c, n]) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-2 text-[12.5px] font-semibold transition",
                cat === c ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink",
              )}
            >
              {c === "all" ? "All" : (LABEL[c] ?? c)} <span className="opacity-50">{n}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Link href="/start?new=1" className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-brand to-brand-700 p-4 text-white transition-all duration-500 hover:-translate-y-1 hover:shadow-glow">
          <Lightbulb className="size-7 transition-transform duration-500 group-hover:-rotate-12 group-hover:scale-110" />
          <span>
            <span className="block font-display text-lg font-bold leading-tight">I have a new idea</span>
            <span className="mt-1 block text-[12px] text-white/75">Not on the list? Name it — we build around it.</span>
          </span>
        </Link>
        {shown.map((m, k) => (
          <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(k, 12) * 0.02 }}>
            <Link href={`/start?type=${m.module_key}`} className="group block overflow-hidden rounded-2xl border border-line bg-white transition-all duration-500 hover:-translate-y-1 hover:border-brand/40 hover:shadow-lift">
              <span className="relative block aspect-[16/10] overflow-hidden bg-mist">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={moduleImage(m)} alt="" loading="lazy" className="size-full object-cover transition-transform duration-700 group-hover:scale-110" />
                <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-ink backdrop-blur">{LABEL[m.category ?? ""] ?? "Business"}</span>
                <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-brand text-white opacity-0 transition group-hover:opacity-100"><ArrowUpRight className="size-3.5" /></span>
              </span>
              <span className="block p-3">
                <span className="line-clamp-1 text-[13.5px] font-semibold group-hover:text-brand">{m.name}</span>
                <span className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">{m.tags}</span>
              </span>
            </Link>
          </motion.div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {!q && cat === "all" && (
          <button onClick={() => setAll((a) => !a)} className="rounded-full border border-line bg-white px-5 py-2.5 text-sm font-semibold transition hover:border-ink">
            {all ? "Show fewer" : `Show all ${modules.length} here`}
          </button>
        )}
        <Link href={q ? `/business?q=${encodeURIComponent(q)}` : "/business"} className="group inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand">
          Explore 300+ businesses — licences, money & launch steps <ArrowUpRight className="size-4 transition group-hover:rotate-45" />
        </Link>
      </div>
      {shown.length === 0 && (
        <p className="mt-6 rounded-2xl bg-mist p-6 text-center text-sm text-muted">
          Nothing matches “{q}”. <Link href="/start?new=1" className="font-semibold text-brand">Start it as a new idea →</Link>
        </p>
      )}
    </div>
  );
}

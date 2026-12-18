"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Boxes, CheckCircle2, LayoutDashboard, Lightbulb, Package, Settings, ShoppingBag, Store, Users } from "lucide-react";
import { formatCompact, formatINR, timeAgo } from "@/lib/format";
import { statusLabel } from "@/features/orders/status";
import { cn } from "@/lib/utils";

type P = { id: number; name: string; price: string; image_path: string };
type Stats = {
  revenue: number;
  orders: number;
  customers: number;
  products: number;
  recent: { code: string; customer_name: string; total: number; status: number; date_created: string }[];
  daily: number[];
};

function Spark({ data }: { data: number[] }) {
  const d = data.length > 1 ? data : [2, 4, 3, 6, 5, 8, 7, 9];
  const max = Math.max(...d, 1);
  const pts = d.map((v, i) => `${(i / (d.length - 1)) * 300},${90 - (v / max) * 80}`).join(" ");
  return (
    <svg viewBox="0 0 300 96" className="h-24 w-full" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="se-spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0a6ad8" stopOpacity=".35" />
          <stop offset="1" stopColor="#0a6ad8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,96 ${pts} 300,96`} fill="url(#se-spark)" />
      <polyline points={pts} fill="none" stroke="#0a6ad8" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Same business, two faces: the storefront customers see (Stage) and the back office you run (Engine). */
export function StageEnginePreview({ products, stats, slug, hero }: { products: P[]; stats: Stats; slug: string; hero: string }) {
  const [view, setView] = useState<"stage" | "engine">("stage");
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="grid w-[300px] grid-cols-2 rounded-full bg-ink p-1">
          {(["stage", "engine"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn("relative rounded-full py-2 text-[13px] font-bold capitalize transition", view === v ? "text-white" : "text-white/55 hover:text-white")}
            >
              {view === v && <motion.span layoutId="se-pill" className="absolute inset-0 rounded-full bg-gradient-to-r from-brand to-glow" />}
              <span className="relative flex items-center justify-center gap-1.5">
                {v === "stage" ? <Store className="size-4" /> : <LayoutDashboard className="size-4" />} {v}
              </span>
            </button>
          ))}
        </div>
        <p className="text-sm text-muted">
          {view === "stage" ? "What your customers see" : "What you run — live numbers from Halo Decor, last 30 days"}
        </p>
      </div>

      <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-lift">
        <div className="flex items-center gap-2 border-b border-line bg-mist px-4 py-3">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
          <span className="mx-auto rounded-full bg-white px-4 py-1 font-mono text-[11px] text-muted ring-1 ring-line">
            {view === "stage" ? `${slug}.skybrand.in` : "skybrand.in/engine"}
          </span>
        </div>
        <AnimatePresence mode="wait">
          {view === "stage" ? (
            <motion.div key="stage" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.35 }} className="bg-[#efebe4] text-[#1b1712]">
              <div className="flex items-center justify-between px-6 py-4">
                <span className="font-serif text-2xl italic">Halo Decor</span>
                <span className="hidden gap-6 text-[13px] sm:flex"><span>Shop</span><span>Lookbook</span><span>About</span></span>
                <ShoppingBag className="size-5" />
              </div>
              <div className="grid gap-6 px-6 pb-6 md:grid-cols-[1fr_1.2fr] md:items-center">
                <div>
                  <p className="font-serif text-xl italic">a quieter kind of light.</p>
                  <p className="mt-2 font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-5xl">Hand-turned lamps for calm homes</p>
                  <span className="mt-5 inline-flex bg-[#1b1712] px-5 py-3 text-[12px] font-semibold uppercase tracking-wider text-[#efe9df]">Shop the collection</span>
                </div>
                <div className="relative aspect-[16/10] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={hero} alt="" className="size-full animate-pan object-cover" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-[#1b1712]/10 p-6 sm:grid-cols-4">
                {products.slice(0, 4).map((p) => (
                  <div key={p.id} className="group">
                    <div className="aspect-square overflow-hidden bg-[#e4ded3]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.image_path} alt="" className="size-full object-cover transition-transform duration-700 group-hover:scale-110" />
                    </div>
                    <p className="mt-2 truncate text-[13px] font-semibold">{p.name}</p>
                    <p className="text-[13px]">{formatINR(p.price)}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div key="engine" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35 }} className="grid md:grid-cols-[64px_1fr]">
              <div className="hidden flex-col items-center gap-3 bg-night py-5 text-white/50 md:flex">
                {[LayoutDashboard, Package, ShoppingBag, Boxes, Users, Lightbulb, Settings].map((I, k) => (
                  <span key={k} className={cn("grid size-10 place-items-center rounded-xl", k === 0 && "bg-brand text-white")}><I className="size-5" /></span>
                ))}
              </div>
              <div className="space-y-4 bg-mist/60 p-5">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {[
                    ["Revenue", formatINR(stats.revenue)],
                    ["Orders", formatCompact(stats.orders)],
                    ["Customers", formatCompact(stats.customers)],
                    ["Live products", String(stats.products)],
                  ].map(([l, v]) => (
                    <div key={l} className="rounded-2xl bg-white p-4 ring-1 ring-line">
                      <p className="text-[12px] text-muted">{l}</p>
                      <p className="mt-1 font-display text-2xl font-bold tracking-tight">{v}</p>
                    </div>
                  ))}
                </div>
                <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
                  <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
                    <p className="text-[13px] font-semibold">Revenue · last 14 days</p>
                    <Spark data={stats.daily} />
                    <div className="mt-2 space-y-1.5">
                      {stats.recent.map((o) => (
                        <p key={o.code} className="flex items-center justify-between text-[12.5px]">
                          <span><span className="font-mono text-muted">{o.code}</span> · {o.customer_name}</span>
                          <span className="flex items-center gap-3"><span className="text-muted" suppressHydrationWarning>{timeAgo(o.date_created)}</span><span className="font-semibold">{formatINR(o.total)}</span><span className="hidden w-16 text-right text-brand sm:inline">{statusLabel(o.status)}</span></span>
                        </p>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
                    <p className="text-[13px] font-semibold">Business pipeline</p>
                    <ul className="mt-3 space-y-2.5">
                      {["Register brand", "Add products", "Design storefront", "Connect suppliers", "Go live", "First orders"].map((s) => (
                        <li key={s} className="flex items-center gap-2 text-[13px]"><CheckCircle2 className="size-4 text-ok" /> {s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href={`/store/${slug}`} className="group inline-flex h-11 items-center gap-2 rounded-full border border-line bg-white px-5 text-sm font-semibold transition hover:border-ink">
          Open the live store <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
        <Link href="/start" className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-600">
          Build mine next
        </Link>
      </div>
    </div>
  );
}

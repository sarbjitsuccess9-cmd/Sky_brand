"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Quote } from "lucide-react";
import { cn } from "@/lib/utils";

export type Story = {
  img: string;
  quote: string;
  name: string;
  brand: string;
  city: string;
  href: string;
  /** Illustrative demo content: shown with a "Sample story" label, never as a customer review. */
  sample?: boolean;
  stats: { label: string; value: string }[];
};

/** Founder testimonials with oversized numbers (portfolio vibe, in ink + blue). */
export function FounderStories({ stories }: { stories: Story[] }) {
  const [i, setI] = useState(0);
  const n = stories.length;
  useEffect(() => {
    if (n < 2) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), 7000);
    return () => clearTimeout(t);
  }, [i, n]);
  if (!n) return null;
  const s = stories[i]!;
  return (
    <section className="relative overflow-hidden rounded-3xl bg-ink text-white">
      <div className="grid lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className="relative aspect-[4/5] overflow-hidden sm:aspect-[16/10] lg:aspect-auto lg:min-h-[480px]">
          <AnimatePresence initial={false}>
            <motion.div key={i} className="absolute inset-0" initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.img} alt={s.name} className="size-full object-cover" />
            </motion.div>
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-ink" />
          <span className="absolute bottom-4 left-4 rounded-full bg-brand px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider">{s.sample ? "Sample story" : "Founder story"}</span>
        </div>
        <div className="relative flex flex-col justify-between gap-8 p-7 sm:p-10">
          <div className="pointer-events-none absolute right-6 top-2 select-none font-display text-[140px] font-extrabold leading-none tracking-tighter text-transparent [-webkit-text-stroke:1.5px_rgb(255_255_255/0.12)] sm:text-[200px]">
            {String(i + 1).padStart(2, "0")}
          </div>
          <div className="relative">
            <p className="eyebrow text-glow">{s.sample ? "Sample story · illustrative, not a customer review" : "Built on Sky · real storefronts"}</p>
            <Quote className="mt-5 size-9 text-brand" />
            <AnimatePresence mode="wait">
              <motion.blockquote
                key={i}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.5 }}
                className="mt-3 max-w-2xl font-display text-2xl font-semibold leading-[1.2] tracking-tight sm:text-[34px]"
              >
                {s.quote}
              </motion.blockquote>
            </AnimatePresence>
            <p className="mt-5 text-[15px]">
              <span className="font-semibold">{s.name}</span>
              <span className="text-white/55"> · {s.brand}, {s.city}</span>
            </p>
          </div>
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="flex flex-wrap gap-8">
              {s.stats.map((st) => (
                <div key={st.label}>
                  <p className="font-display text-3xl font-extrabold tracking-tight">{st.value}</p>
                  <p className="text-[12px] uppercase tracking-wider text-white/50">{st.label}</p>
                </div>
              ))}
              <Link href={s.href} className="group self-end text-sm font-semibold text-glow">
                Visit the store <ArrowUpRight className="inline size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex gap-1.5">
                {stories.map((_, k) => (
                  <button key={k} onClick={() => setI(k)} aria-label={`Story ${k + 1}`} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-8 bg-brand" : "w-1.5 bg-white/25")} />
                ))}
              </div>
              <button onClick={() => setI((i - 1 + n) % n)} className="grid size-11 place-items-center rounded-full border border-white/20 transition hover:bg-white hover:text-ink" aria-label="Previous story">
                <ArrowLeft className="size-4" />
              </button>
              <button onClick={() => setI((i + 1) % n)} className="grid size-11 place-items-center rounded-full bg-brand transition hover:bg-white hover:text-ink" aria-label="Next story">
                <ArrowRight className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, LayoutGrid, Search, X } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import type { Track } from "../queries";
import { CourseCard, type CourseCardData } from "./CourseCard";

export type ExplorerCourse = CourseCardData & { track: string | null };
type PriceFilter = "all" | "free" | "paid" | "plan" | "members" | "degree";
type LevelFilter = "all" | "beginner" | "intermediate" | "advanced";

const ease = [0.16, 1, 0.3, 1] as const;

function Step({ n, title, sub }: { n: number; title: string; sub: string }) {
  return (
    <div className="mb-5 flex items-end gap-4">
      <span className="font-display text-[56px] font-extrabold leading-[0.8] tracking-[-0.06em] text-brand/15 sm:text-[72px]">{String(n).padStart(2, "0")}</span>
      <div>
        <h2 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink sm:text-[32px]">{title}</h2>
        <p className="text-[14px] text-muted">{sub}</p>
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "relative shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors",
        on ? "text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink",
      )}
    >
      {on && <motion.span layoutId="chip-on" className="absolute inset-0 rounded-full bg-ink" transition={{ duration: 0.35, ease }} />}
      <span className="relative">{children}</span>
    </button>
  );
}

/** Step 1 "What do you want to do?" goal tiles → step 2 filtered, animated course grid. */
export function AcademyExplorer({ tracks, courses, initialTrack }: { tracks: Track[]; courses: ExplorerCourse[]; initialTrack?: string }) {
  const [track, setTrack] = useState<string>(tracks.some((t) => t.slug === initialTrack) ? initialTrack! : "all");
  const [price, setPrice] = useState<PriceFilter>("all");
  const [level, setLevel] = useState<LevelFilter>("all");
  const [q, setQ] = useState("");

  const pick = (slug: string) => {
    const next = slug === track ? "all" : slug;
    setTrack(next);
    try {
      const url = new URL(window.location.href);
      if (next === "all") url.searchParams.delete("track");
      else url.searchParams.set("track", next);
      window.history.replaceState(null, "", url);
    } catch {}
    document.getElementById("pick-course")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return courses.filter(
      (c) =>
        (track === "all" || c.track === track) &&
        (price === "all" ||
          (price === "free" && c.access === "free" && c.price <= 0) ||
          (price === "paid" && c.access === "paid") ||
          (price === "plan" && c.access === "included_in_plan") ||
          (price === "members" && c.access === "members_only") ||
          (price === "degree" && c.kind === "degree")) &&
        (level === "all" || c.level === level) &&
        (!needle || `${c.title} ${c.category} ${c.outcomes.join(" ")}`.toLowerCase().includes(needle)),
    );
  }, [courses, track, price, level, q]);

  const active = tracks.find((t) => t.slug === track);
  const filtered = track !== "all" || price !== "all" || level !== "all" || q.trim() !== "";

  return (
    <>
      <section className="wrap scroll-mt-28 lg:scroll-mt-44" id="goals">
        <Step n={1} title="What do you want to do?" sub="Tap a goal — we'll show only the courses that get you there." />
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          {tracks.map((t, k) => {
            const on = t.slug === track;
            return (
              <motion.button
                key={t.slug}
                type="button"
                onClick={() => pick(t.slug)}
                aria-pressed={on}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: k * 0.05, ease }}
                whileTap={{ scale: 0.97 }}
                className={cn(
                  "group relative isolate flex h-[200px] w-[78%] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-2xl p-4 text-left text-white sm:h-[220px] sm:w-auto",
                  on ? "ring-4 ring-brand ring-offset-2" : "ring-1 ring-line",
                )}
              >
                <Img src={t.image ?? undefined} alt="" className="absolute inset-0 -z-20 size-full transition-transform duration-[1.2s] ease-out group-hover:scale-110" />
                <span className={cn("absolute inset-0 -z-10 transition-colors duration-500", on ? "bg-gradient-to-t from-brand-800/95 via-brand/45 to-transparent" : "bg-gradient-to-t from-night/90 via-night/40 to-transparent")} />
                <span className="absolute left-4 top-4 font-mono text-[11px] font-semibold tracking-widest text-white/70">{String(k + 1).padStart(2, "0")}</span>
                <span className={cn("absolute right-4 top-4 grid size-8 place-items-center rounded-full transition-all duration-500", on ? "bg-white text-brand" : "bg-white/15 text-white backdrop-blur group-hover:bg-white group-hover:text-ink")}>
                  {on ? <Check className="size-4" /> : <ArrowRight className="size-4 transition-transform group-hover:-rotate-45" />}
                </span>
                <span className="font-display text-[22px] font-bold leading-tight tracking-[-0.02em]">{t.title}</span>
                <span className="mt-1 line-clamp-2 text-[13px] leading-snug text-white/75">{t.tagline}</span>
                <span className="mt-3 flex gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full bg-white/15 px-2 py-0.5 backdrop-blur">{t.courses} courses</span>
                  {t.free > 0 && <span className="rounded-full bg-ok/90 px-2 py-0.5">{t.free} free</span>}
                </span>
              </motion.button>
            );
          })}
        </div>
      </section>

      <section className="wrap scroll-mt-28 lg:scroll-mt-44" id="pick-course">
        <Step
          n={2}
          title={active ? `Courses to ${active.title.toLowerCase()}` : "Pick your course"}
          sub={active?.tagline ?? "Every card shows what you'll be able to do, how long it takes and what it costs."}
        />
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl bg-mist/70 p-2.5 ring-1 ring-line">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            <Chip on={track === "all"} onClick={() => pick("all")}>
              <LayoutGrid className="mr-1 inline size-3.5" />
              All goals
            </Chip>
            {(
              [
                ["degree", "Degrees"],
                ["free", "Free"],
                ["paid", "Paid"],
                ["plan", "Included in plan"],
                ["members", "For members"],
              ] as const
            ).map(([p, label]) => (
              <Chip key={p} on={price === p} onClick={() => setPrice(price === p ? "all" : p)}>
                {label}
              </Chip>
            ))}
            {(["beginner", "intermediate", "advanced"] as const).map((l) => (
              <Chip key={l} on={level === l} onClick={() => setLevel(level === l ? "all" : l)}>
                <span className="capitalize">{l}</span>
              </Chip>
            ))}
          </div>
          <label className="relative ml-auto flex h-10 min-w-[200px] flex-1 items-center sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 size-4 text-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search GST, ads, export…"
              aria-label="Search courses"
              className="h-full w-full rounded-full border border-line bg-white pl-9 pr-9 text-[14px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10"
            />
            {q && (
              <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2 grid size-6 place-items-center rounded-full text-faint hover:bg-mist hover:text-ink">
                <X className="size-3.5" />
              </button>
            )}
          </label>
        </div>

        <p className="mb-4 text-[13px] text-muted">
          <span className="font-semibold text-ink">{shown.length}</span> {shown.length === 1 ? "course" : "courses"}
          {filtered && (
            <button
              type="button"
              className="ml-2 font-semibold text-brand hover:underline"
              onClick={() => {
                setPrice("all");
                setLevel("all");
                setQ("");
                pick("all");
              }}
            >
              Clear filters
            </button>
          )}
        </p>

        <motion.div layout className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {shown.map((c, k) => (
              <motion.div
                key={c.slug}
                layout
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.45, delay: Math.min(k, 8) * 0.03, ease }}
              >
                <CourseCard c={c} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
        {shown.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line bg-mist/60 px-6 py-12 text-center">
            <p className="font-display text-lg font-bold">Nothing matches yet</p>
            <p className="mt-1 text-sm text-muted">Try another goal or clear the filters — new courses land every month.</p>
          </div>
        )}
      </section>
    </>
  );
}

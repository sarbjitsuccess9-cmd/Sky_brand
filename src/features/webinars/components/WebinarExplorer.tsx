"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import { Select } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { COUNTRY_FLAG, LANGUAGES, MODES, TOPICS, utc, type WebinarCardData } from "../types";
import { dayKey } from "../time";
import { WebinarCard } from "./WebinarCard";

type Filters = { q: string; mode: string; country: string; state: string; city: string; topic: string; language: string; price: string; from: string; to: string; week: boolean; free: boolean };
const EMPTY: Filters = { q: "", mode: "", country: "", state: "", city: "", topic: "", language: "", price: "", from: "", to: "", week: false, free: false };
const LS_KEY = "sky_webinar_state";
const DAY = 86_400_000;
const uniq = <T,>(a: T[]) => [...new Set(a)].sort() as T[];

function Section({ title, accent, sub, children, right }: { title: string; accent?: string; sub?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[24px] font-bold leading-tight tracking-[-0.03em] sm:text-[28px]">
            {title} {accent && <span className="font-serif font-normal italic text-brand">{accent}</span>}
          </h2>
          {sub && <p className="mt-1 text-[14px] text-muted">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

const Grid = ({ items }: { items: WebinarCardData[] }) => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
    {items.map((w, i) => (
      <motion.div key={w.id} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.35, delay: Math.min(i, 5) * 0.04 }}>
        <WebinarCard w={w} className="h-full" />
      </motion.div>
    ))}
  </div>
);

export function WebinarExplorer({ webinars, nowMs, member }: { webinars: WebinarCardData[]; nowMs: number; member: { state: string; city: string } | null }) {
  const [f, setF] = useState<Filters>(EMPTY);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(12);
  const [pickedState, setPickedState] = useState<string>(member?.state ?? "");
  const [month, setMonth] = useState(() => dayKey(new Date(nowMs)).slice(0, 7)); // "YYYY-MM"
  const [day, setDay] = useState<string>("");
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (member?.state) return;
    try {
      const v = localStorage.getItem(LS_KEY);
      if (v) setPickedState(v);
    } catch {}
  }, [member?.state]);
  const pickState = (v: string) => {
    setPickedState(v);
    try {
      localStorage.setItem(LS_KEY, v);
    } catch {}
  };

  const countries = useMemo(() => uniq(webinars.map((w) => w.country_code)).map((c) => [c, webinars.find((w) => w.country_code === c)!.country] as const), [webinars]);
  const states = useMemo(() => uniq(webinars.filter((w) => w.state && (!f.country || w.country_code === f.country)).map((w) => w.state!)), [webinars, f.country]);
  const cities = useMemo(() => uniq(webinars.filter((w) => w.city && (!f.country || w.country_code === f.country) && (!f.state || w.state === f.state)).map((w) => w.city!)), [webinars, f.country, f.state]);
  const indianStates = useMemo(() => uniq(webinars.filter((w) => w.country_code === "IN" && w.state).map((w) => w.state!)), [webinars]);

  const filtered = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return webinars.filter((w) => {
      const t = utc(w.starts_at).getTime();
      if (q && !`${w.title} ${w.summary ?? ""} ${w.city ?? ""} ${w.state ?? ""} ${w.country} ${w.host_name}`.toLowerCase().includes(q)) return false;
      if (f.mode && w.mode !== f.mode) return false;
      if (f.country && w.country_code !== f.country) return false;
      if (f.state && w.state !== f.state) return false;
      if (f.city && w.city !== f.city) return false;
      if (f.topic && w.topic !== f.topic) return false;
      if (f.language && w.language !== f.language) return false;
      if ((f.price === "free" || f.free) && Number(w.price) > 0) return false;
      if (f.price === "paid" && Number(w.price) <= 0) return false;
      if (f.from && dayKey(new Date(t)) < f.from) return false;
      if (f.to && dayKey(new Date(t)) > f.to) return false;
      if (f.week && (t > nowMs + 7 * DAY || utc(w.ends_at).getTime() < nowMs)) return false;
      return true;
    });
  }, [webinars, f, nowMs]);

  const active = useMemo(() => {
    const chips: { key: keyof Filters; label: string }[] = [];
    if (f.q) chips.push({ key: "q", label: `“${f.q}”` });
    if (f.mode) chips.push({ key: "mode", label: MODES.find((m) => m.key === f.mode)!.label });
    if (f.country) chips.push({ key: "country", label: countries.find((c) => c[0] === f.country)?.[1] ?? f.country });
    if (f.state) chips.push({ key: "state", label: f.state });
    if (f.city) chips.push({ key: "city", label: f.city });
    if (f.topic) chips.push({ key: "topic", label: TOPICS.find((t) => t.key === f.topic)?.label ?? f.topic });
    if (f.language) chips.push({ key: "language", label: f.language });
    if (f.price) chips.push({ key: "price", label: f.price === "free" ? "Free" : "Paid" });
    if (f.from || f.to) chips.push({ key: "from", label: `${f.from || "…"} → ${f.to || "…"}` });
    if (f.week) chips.push({ key: "week", label: "This week" });
    if (f.free) chips.push({ key: "free", label: "Free only" });
    return chips;
  }, [f, countries]);
  const sheetCount = [f.country, f.state, f.city, f.topic, f.language, f.price, f.from || f.to].filter(Boolean).length;
  const clear = (k: keyof Filters) => setF((p) => ({ ...p, [k]: EMPTY[k], ...(k === "from" ? { to: "" } : {}), ...(k === "country" ? { state: "", city: "" } : {}), ...(k === "state" ? { city: "" } : {}) }));

  // Sections shown when nothing is filtered.
  const soon = webinars.filter((w) => utc(w.starts_at).getTime() <= nowMs + 7 * DAY).slice(0, 6);
  const near = pickedState ? webinars.filter((w) => w.state === pickedState && w.mode !== "online") : [];
  if (member?.city) near.sort((a, b) => Number(b.city === member.city) - Number(a.city === member.city));
  const online = webinars.filter((w) => w.mode === "online");
  const abroad = webinars.filter((w) => w.country_code !== "IN");

  // Calendar
  const byDay = useMemo(() => {
    const m = new Map<string, WebinarCardData[]>();
    for (const w of filtered) {
      const k = dayKey(utc(w.starts_at));
      m.set(k, [...(m.get(k) ?? []), w]);
    }
    return m;
  }, [filtered]);
  const [yy, mm] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(yy, mm - 1, 1));
  const daysIn = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const shiftMonth = (n: number) => {
    const d = new Date(Date.UTC(yy, mm - 1 + n, 1));
    setMonth(d.toISOString().slice(0, 7));
    setDay("");
  };
  const today = dayKey(new Date(nowMs));
  const dayEvents = day ? (byDay.get(day) ?? []) : [];
  const monthEvents = [...byDay.entries()].filter(([k]) => k.startsWith(month)).flatMap(([, v]) => v);

  return (
    <div className="space-y-8">
      {/* Controls */}
      <div className="-mx-4 border-y border-line bg-white px-4 py-3 sm:mx-0 sm:rounded-2xl sm:border sm:px-4">
        <div className="flex items-center gap-2">
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-mist px-4 focus-within:border-brand focus-within:bg-white focus-within:ring-4 focus-within:ring-brand/10">
            <Search className="size-4 shrink-0 text-faint" />
            <input value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search topic, city, host…" aria-label="Search webinars" className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint" />
          </label>
          <button onClick={() => setSheet(true)} className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">
            <SlidersHorizontal className="size-4" /> <span className="hidden sm:inline">Filters</span>
            {sheetCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">{sheetCount}</span>}
          </button>
          <div className="hidden shrink-0 rounded-full bg-mist p-1 sm:flex" role="tablist" aria-label="View">
            {([["list", LayoutGrid, "List"], ["calendar", CalendarDays, "Calendar"]] as const).map(([k, Icon, label]) => (
              <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition", view === k ? "bg-white shadow-card" : "text-muted hover:text-ink")}>
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="no-scrollbar mt-2.5 flex items-center gap-2 overflow-x-auto">
          {[{ key: "", label: "All" }, ...MODES].map((m) => (
            <button key={m.key} onClick={() => set("mode", m.key)} className={cn("h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold transition", f.mode === m.key ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
              {m.label}
            </button>
          ))}
          <span className="mx-1 h-5 w-px shrink-0 bg-line" />
          <label className="flex shrink-0 items-center gap-2 text-[13px] font-medium">
            <LiquidToggle checked={f.week} onChange={(v) => set("week", v)} label="This week" /> This week
          </label>
          <label className="flex shrink-0 items-center gap-2 pl-2 text-[13px] font-medium">
            <LiquidToggle checked={f.free} onChange={(v) => set("free", v)} label="Free only" /> Free only
          </label>
          <div className="ml-auto flex shrink-0 rounded-full bg-mist p-1 sm:hidden">
            {([["list", LayoutGrid], ["calendar", CalendarDays]] as const).map(([k, Icon]) => (
              <button key={k} aria-label={k} onClick={() => setView(k)} className={cn("grid size-8 place-items-center rounded-full", view === k ? "bg-white shadow-card" : "text-muted")}>
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
        {active.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {active.map((c) => (
              <button key={c.key} onClick={() => clear(c.key)} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[12px] font-semibold text-brand-700 hover:bg-brand/15">
                {c.label} <X className="size-3" />
              </button>
            ))}
            <button onClick={() => setF(EMPTY)} className="px-2 text-[12px] font-semibold text-muted underline">Clear all</button>
          </div>
        )}
      </div>

      {view === "calendar" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="rounded-3xl border border-line bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <button onClick={() => shiftMonth(-1)} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Previous month"><ChevronLeft className="size-5" /></button>
              <h3 className="font-display text-lg font-bold">{first.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</h3>
              <button onClick={() => shiftMonth(1)} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Next month"><ChevronRight className="size-5" /></button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px] uppercase tracking-wider text-faint">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {Array.from({ length: lead }).map((_, i) => <span key={`l${i}`} />)}
              {Array.from({ length: daysIn }, (_, i) => i + 1).map((n) => {
                const k = `${month}-${String(n).padStart(2, "0")}`;
                const c = byDay.get(k)?.length ?? 0;
                return (
                  <button key={k} disabled={!c} onClick={() => setDay(k === day ? "" : k)} className={cn("relative grid aspect-square place-items-center rounded-xl text-[14px] font-medium transition", c ? "bg-brand-50 font-bold text-brand-700 hover:bg-brand hover:text-white" : "text-faint", day === k && "!bg-brand !text-white", k === today && "ring-2 ring-ink/70")}>
                    {n}
                    {c > 0 && <span className="absolute bottom-1 text-[9px] font-bold leading-none">{c > 1 ? `${c} events` : "•"}</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-3">
            <p className="text-[13px] font-semibold text-muted">{day ? `${dayEvents.length} on ${day}` : `${monthEvents.length} this month. Tap a highlighted day.`}</p>
            <AnimatePresence mode="popLayout">
              {(day ? dayEvents : monthEvents).slice(0, 12).map((w) => (
                <motion.div key={w.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <WebinarCard w={w} />
                </motion.div>
              ))}
            </AnimatePresence>
            {!monthEvents.length && <p className="rounded-2xl bg-mist p-6 text-center text-[14px] text-muted">Nothing this month with these filters.</p>}
          </div>
        </div>
      ) : active.length > 0 ? (
        <Section title={`${filtered.length} ${filtered.length === 1 ? "event" : "events"}`} accent="for you">
          {filtered.length ? <Grid items={filtered} /> : <p className="rounded-2xl bg-mist p-8 text-center text-[14px] text-muted">No events match. Try another city or clear a filter, and check <button onClick={() => setF({ ...EMPTY, mode: "online" })} className="font-semibold text-brand underline">online events</button>, which are open to everyone.</p>}
        </Section>
      ) : (
        <>
          {soon.length > 0 && (
            <Section title="Starting" accent="soon" sub="In the next 7 days. Reminders reach you 24 hours and 1 hour before.">
              <Grid items={soon} />
            </Section>
          )}
          <Section
            title="Near"
            accent={pickedState ? `you · ${member?.city && member.state === pickedState ? member.city + ", " : ""}${pickedState}` : "you"}
            sub={member?.state ? "Based on your Sky Brand profile." : "Choose your state. We'll remember it on this device."}
            right={
              <div className="flex items-center gap-2">
                <MapPin className="size-4 text-brand" />
                <Select aria-label="Your state" value={pickedState} onChange={(e) => pickState(e.target.value)} className="h-10 w-52 rounded-full">
                  <option value="">Choose your state</option>
                  {indianStates.map((s) => <option key={s}>{s}</option>)}
                </Select>
              </div>
            }
          >
            {near.length ? <Grid items={near.slice(0, 4)} /> : <p className="rounded-2xl bg-mist p-6 text-[14px] text-muted">{pickedState ? `No in-person events in ${pickedState} yet. Join an online one below, or ask us to host one in your city.` : "Pick your state to see in-person events around you."}</p>}
          </Section>
          {online.length > 0 && (
            <Section title="Online from" accent="anywhere" sub="Join from your phone. Times shown in IST and in your own time zone.">
              <Grid items={online.slice(0, 4)} />
            </Section>
          )}
          {abroad.length > 0 && (
            <Section title="Other" accent="countries" sub={`${[...new Set(abroad.map((w) => `${COUNTRY_FLAG[w.country_code] ?? ""} ${w.country}`))].join("  ·  ")}`}>
              <Grid items={abroad.slice(0, 4)} />
            </Section>
          )}
          <Section title="All upcoming" accent="events" sub={`${webinars.length} listed across ${countries.length} ${countries.length === 1 ? "country" : "countries"}.`}>
            <Grid items={webinars.slice(0, more)} />
            {more < webinars.length && (
              <div className="text-center">
                <button onClick={() => setMore((n) => n + 12)} className="h-11 rounded-full border border-line px-6 text-sm font-semibold hover:border-ink">Show more</button>
              </div>
            )}
          </Section>
        </>
      )}

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filter events">
        <div className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-1">
            <label className="block text-[13px] font-medium">Country
              <Select className="mt-1.5" value={f.country} onChange={(e) => setF((p) => ({ ...p, country: e.target.value, state: "", city: "" }))}>
                <option value="">All countries</option>
                {countries.map(([c, n]) => <option key={c} value={c}>{COUNTRY_FLAG[c] ?? ""} {n}</option>)}
              </Select>
            </label>
            <label className="block text-[13px] font-medium">State
              <Select className="mt-1.5" value={f.state} onChange={(e) => setF((p) => ({ ...p, state: e.target.value, city: "" }))}>
                <option value="">All states</option>
                {states.map((s) => <option key={s}>{s}</option>)}
              </Select>
            </label>
            <label className="block text-[13px] font-medium">City
              <Select className="mt-1.5" value={f.city} onChange={(e) => set("city", e.target.value)}>
                <option value="">All cities</option>
                {cities.map((s) => <option key={s}>{s}</option>)}
              </Select>
            </label>
            <label className="block text-[13px] font-medium">Topic
              <Select className="mt-1.5" value={f.topic} onChange={(e) => set("topic", e.target.value)}>
                <option value="">Any topic</option>
                {TOPICS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </Select>
            </label>
            <label className="block text-[13px] font-medium">Language
              <Select className="mt-1.5" value={f.language} onChange={(e) => set("language", e.target.value)}>
                <option value="">Any language</option>
                {uniq([...LANGUAGES, ...webinars.map((w) => w.language)]).map((l) => <option key={l}>{l}</option>)}
              </Select>
            </label>
            <div>
              <p className="mb-1.5 text-[13px] font-medium">Price</p>
              <div className="flex gap-2">
                {[["", "Any"], ["free", "Free"], ["paid", "Paid"]].map(([k, l]) => (
                  <button key={k} onClick={() => set("price", k!)} className={cn("h-10 flex-1 rounded-full text-[13px] font-semibold", f.price === k ? "bg-ink text-white" : "ring-1 ring-line")}>{l}</button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-[13px] font-medium">From
                <input type="date" value={f.from} onChange={(e) => set("from", e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-line px-3 text-[15px]" />
              </label>
              <label className="block text-[13px] font-medium">To
                <input type="date" value={f.to} onChange={(e) => set("to", e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-line px-3 text-[15px]" />
              </label>
            </div>
          </div>
          <div className="sticky bottom-0 -mx-5 flex gap-3 border-t border-line bg-white px-5 py-3">
            <button onClick={() => setF(EMPTY)} className="h-11 rounded-full border border-line px-5 text-sm font-semibold">Reset</button>
            <button onClick={() => setSheet(false)} className="h-11 flex-1 rounded-full bg-brand text-sm font-semibold text-white shadow-glow">Show {filtered.length} events</button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

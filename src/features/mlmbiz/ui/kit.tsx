"use client";

// Small shared visual kit for the MLM builder: colour tones, "explain like I'm new" context, glossary chips, meters, cards.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Lightbulb, X } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { useT } from "../i18n";
import { GLOSSARY, type Health } from "./model";

export const TONES = {
  sky: { solid: "bg-sky-500 text-white", soft: "bg-sky-50 text-sky-900", border: "border-sky-300", ring: "ring-sky-300/50", text: "text-sky-600", grad: "from-sky-500 to-blue-600", chip: "bg-sky-100 text-sky-800" },
  orange: { solid: "bg-orange-500 text-white", soft: "bg-orange-50 text-orange-900", border: "border-orange-300", ring: "ring-orange-300/50", text: "text-orange-600", grad: "from-orange-400 to-orange-600", chip: "bg-orange-100 text-orange-800" },
  emerald: { solid: "bg-emerald-500 text-white", soft: "bg-emerald-50 text-emerald-900", border: "border-emerald-300", ring: "ring-emerald-300/50", text: "text-emerald-600", grad: "from-emerald-400 to-emerald-600", chip: "bg-emerald-100 text-emerald-800" },
  teal: { solid: "bg-teal-500 text-white", soft: "bg-teal-50 text-teal-900", border: "border-teal-300", ring: "ring-teal-300/50", text: "text-teal-600", grad: "from-teal-400 to-teal-600", chip: "bg-teal-100 text-teal-800" },
  violet: { solid: "bg-violet-500 text-white", soft: "bg-violet-50 text-violet-900", border: "border-violet-300", ring: "ring-violet-300/50", text: "text-violet-600", grad: "from-violet-400 to-violet-600", chip: "bg-violet-100 text-violet-800" },
  indigo: { solid: "bg-indigo-500 text-white", soft: "bg-indigo-50 text-indigo-900", border: "border-indigo-300", ring: "ring-indigo-300/50", text: "text-indigo-600", grad: "from-indigo-400 to-indigo-600", chip: "bg-indigo-100 text-indigo-800" },
  rose: { solid: "bg-rose-500 text-white", soft: "bg-rose-50 text-rose-900", border: "border-rose-300", ring: "ring-rose-300/50", text: "text-rose-600", grad: "from-rose-400 to-rose-600", chip: "bg-rose-100 text-rose-800" },
  amber: { solid: "bg-amber-400 text-amber-950", soft: "bg-amber-50 text-amber-900", border: "border-amber-300", ring: "ring-amber-300/50", text: "text-amber-600", grad: "from-amber-300 to-amber-500", chip: "bg-amber-100 text-amber-800" },
} as const;
export type Tone = keyof typeof TONES;
export const tone = (t: string) => TONES[(t in TONES ? t : "sky") as Tone];

/** Parameter groups, colour coded: Earn (green), Qualify (violet), Limits (amber). */
export const GROUPS = {
  core: { key: "core", title: "Earn", sub: "How much people get paid", tone: "emerald" as Tone, icon: "₹" },
  qual: { key: "qual", title: "Qualify", sub: "Who gets paid, and when", tone: "violet" as Tone, icon: "✓" },
  caps: { key: "caps", title: "Limits", sub: "Keep payouts safe and predictable", tone: "amber" as Tone, icon: "⛨" },
} as const;

// ---- explain like I'm new ----
const Ctx = createContext<{ on: boolean; set: (v: boolean) => void }>({ on: false, set: () => {} });
export const useExplain = () => useContext(Ctx);
export function ExplainProvider({ children }: { children: ReactNode }) {
  const [on, set] = useState(false);
  return <Ctx.Provider value={{ on, set }}>{children}</Ctx.Provider>;
}
export function ExplainToggle() {
  const { on, set } = useExplain();
  const { t } = useT();
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-amber-300 bg-amber-50 py-1 pl-3.5 pr-2 text-[13px] font-semibold text-amber-900">
      <Lightbulb className="size-4" /> {t("explain.toggle")}
      <LiquidToggle checked={on} onChange={set} label={t("explain.toggle")} />
    </label>
  );
}
/** Extra plain help: only visible when "Explain like I'm new" is on. */
export function Hint({ children, className }: { children: ReactNode; className?: string }) {
  const { on } = useExplain();
  if (!on) return null;
  return (
    <p className={cn("mlb-pop mt-2 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-snug text-amber-950", className)}>
      <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
      <span>{children}</span>
    </p>
  );
}

// ---- glossary chips ----
export function Term({ k }: { k: keyof typeof GLOSSARY | string }) {
  const [open, setOpen] = useState(false);
  const { t } = useT();
  const g = GLOSSARY[k];
  if (!g) return null;
  const word = t(`g.${k}`);
  return (
    <span className="relative inline-block align-baseline">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center rounded-full border border-dashed border-brand/50 bg-brand/5 px-2 py-px text-[0.92em] font-semibold text-brand hover:bg-brand/10">
        {word}
      </button>
      {open && (
        <span role="note" onClick={() => setOpen(false)} className="mlb-pop absolute left-0 top-full z-20 mt-1 block w-60 rounded-xl border border-line bg-white p-3 text-left text-[12.5px] font-normal leading-snug text-ink shadow-lift">
          <b className="block text-brand">{word}</b>
          {t(`g.${k}.d`)}
        </span>
      )}
    </span>
  );
}
const RE = /\b(PV|carry|flush(?:ed)?|spill|cycle|active|sponsor)\b/i;
const KEY: Record<string, string> = { pv: "pv", carry: "carry", flush: "flush", flushed: "flush", spill: "spill", cycle: "cycle", active: "active", sponsor: "sponsor" };
/** Turns the first mention of each jargon word in a sentence into a tap-to-explain chip. */
export function Glossified({ text }: { text: string }) {
  const seen = new Set<string>();
  const parts: ReactNode[] = [];
  let rest = text;
  let i = 0;
  while (rest) {
    const m = RE.exec(rest);
    if (!m) { parts.push(rest); break; }
    const key = KEY[m[1]!.toLowerCase()]!;
    if (m.index) parts.push(rest.slice(0, m.index));
    if (seen.has(key)) parts.push(m[1]);
    else { seen.add(key); parts.push(<Term key={i++} k={key} />); }
    rest = rest.slice(m.index + m[1]!.length);
  }
  return <>{parts}</>;
}
export function GlossaryBar() {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
      <span className="font-semibold">{t("g.tap")}</span>
      {Object.keys(GLOSSARY).map((k) => <Term key={k} k={k} />)}
    </div>
  );
}

// ---- meter ----
const LV = { green: { bar: "bg-emerald-500", box: "border-emerald-300 bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500" }, amber: { bar: "bg-amber-400", box: "border-amber-300 bg-amber-50", text: "text-amber-700", dot: "bg-amber-400" }, red: { bar: "bg-rose-500", box: "border-rose-300 bg-rose-50", text: "text-rose-700", dot: "bg-rose-500" } };
export function SustainMeter({ h, compact }: { h: Health | null; compact?: boolean }) {
  const { t } = useT();
  if (!h) return null;
  const v = LV[h.level];
  return (
    <div className={cn("rounded-2xl border p-4", v.box)}>
      <div className="flex items-center gap-3">
        <span className="flex shrink-0 gap-1 rounded-full bg-white/80 p-1.5 shadow-inner" aria-hidden>
          {(["green", "amber", "red"] as const).map((l) => <span key={l} className={cn("size-4 rounded-full transition", h.level === l ? LV[l].dot : "bg-slate-200")} />)}
        </span>
        <div className="min-w-0">
          <p className={cn("font-display text-lg font-extrabold leading-tight", v.text)}>{t(`meter.${h.level}`)}</p>
          <p className="text-[12.5px] text-muted">{t("meter.of100", { n: Math.round(h.pct) })}</p>
        </div>
      </div>
      <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-white/80">
        <div className={cn("h-full rounded-full transition-all duration-500", v.bar)} style={{ width: `${Math.min(100, h.pct)}%` }} />
        <span className="absolute inset-y-0 w-px bg-ink/40" style={{ left: "35%" }} aria-hidden />
        <span className="absolute inset-y-0 w-px bg-ink/40" style={{ left: "55%" }} aria-hidden />
      </div>
      {!compact && <p className="mt-2 text-[13px] leading-snug">{h.advice}</p>}
    </div>
  );
}

// ---- cards ----
export function GroupCard({ g, children, title }: { g: keyof typeof GROUPS; children: ReactNode; title?: string }) {
  const G = GROUPS[g];
  const { t: tr } = useT();
  const t = TONES[G.tone];
  return (
    <div className={cn("overflow-hidden rounded-2xl border-2 bg-white", t.border)}>
      <div className={cn("flex items-center gap-3 bg-gradient-to-r px-4 py-2.5 text-white", t.grad, G.tone === "amber" && "text-amber-950")}>
        <span className="grid size-8 place-items-center rounded-full bg-white/25 text-[15px] font-extrabold">{G.icon}</span>
        <div className="min-w-0">
          <b className="block font-display text-[16px] leading-tight">{title ?? tr(`group.${g}.t`)}</b>
          <span className="block text-[12px] opacity-90">{tr(`group.${g}.s`)}</span>
        </div>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

export function StepChips({ steps, step, maxOpen, onGo }: { steps: readonly (readonly [string, string])[]; step: number; maxOpen: number; onGo: (n: number) => void }) {
  return (
    <ol className="no-scrollbar -mx-1 mb-5 flex snap-x gap-2 overflow-x-auto px-1 pb-1.5">
      {steps.map(([t], i) => {
        const n = i + 1;
        const done = n < step;
        const open = n <= maxOpen;
        return (
          <li key={t} className="shrink-0 snap-start">
            <button
              type="button"
              disabled={!open}
              onClick={() => onGo(n)}
              className={cn("flex h-12 items-center gap-2.5 rounded-2xl border-2 px-3.5 text-[13.5px] font-bold transition disabled:opacity-50", n === step ? "border-brand bg-gradient-to-br from-brand to-brand-600 text-white shadow-glow" : done ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-line bg-white text-muted")}
            >
              <span className={cn("grid size-7 place-items-center rounded-full text-[13px]", n === step ? "bg-white/25" : done ? "bg-emerald-500 text-white" : "bg-mist")}>{done ? "✓" : n}</span>
              <span className={cn(n === step ? "inline" : "hidden md:inline")}>{t}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** CSS used by the SVG art and pop-in cards. Rendered once by the builder. */
export function KitStyles() {
  return (
    <style>{`
      @keyframes mlb-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
      @keyframes mlb-pop{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}
      @keyframes mlb-coin{0%{transform:translateY(0) scale(.6);opacity:0}20%{opacity:1}100%{transform:translateY(-34px) scale(1);opacity:0}}
      .mlb-float{animation:mlb-float 3.2s ease-in-out infinite}
      .mlb-pop{animation:mlb-pop .35s ease-out both}
      .mlb-coin{animation:mlb-coin 1.6s ease-out infinite}
      @media (prefers-reduced-motion:reduce){.mlb-float,.mlb-coin{animation:none}}
    `}</style>
  );
}

/** Big overlay for demos: a bottom sheet on phones, a wide dialog on desktop. */
export function BigSheet({ open, onClose, title, sub, actions, children }: { open: boolean; onClose: () => void; title: string; sub?: string; actions?: ReactNode; children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!mounted || !open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[900]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink/60 backdrop-blur-sm" onClick={onClose} />
      <div className="mlb-pop absolute inset-x-0 bottom-0 flex h-[94vh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift sm:inset-5 sm:mx-auto sm:h-auto sm:max-w-[1240px] sm:rounded-3xl">
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-gradient-to-r from-brand/10 to-white px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-extrabold leading-tight sm:text-2xl">{title}</h2>
            {sub && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{sub}</p>}
          </div>
          {actions}
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-full bg-mist hover:bg-line"><X className="size-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

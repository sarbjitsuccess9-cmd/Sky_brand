"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, FileText, Globe2, Lightbulb, LayoutGrid, Play, Search, ShoppingCart, Sparkles, Store, Upload, Wand2, X } from "lucide-react";
import { media } from "@/lib/media";
import { Img } from "@/components/ui/Bits";
import { cn } from "@/lib/utils";
import { useWizard } from "./WizardProvider";
import { ChoiceCard, StepHeader, TextField, UploadDrop } from "./Pieces";
import { CATEGORY_LABELS, COUNTRIES } from "../data";
import { moduleImage } from "../images";
import { buildIndex, suggest } from "@/features/business/suggest";
import { LOGO_FONTS, LOGO_PALETTES, LOGO_SHAPES, logoDataUri } from "../logo";

export type ModuleLite = {
  id: number;
  key: string; // sky_business_types.slug (or a legacy business_modules.module_key)
  name: string;
  description: string | null;
  category: string | null; // sector slug
  featured: boolean;
  image?: string | null;
  categoryLabel?: string | null;
  mode?: string | null;
  keywords?: string | null; // search words (keywords + synonyms) for the suggestions
};

/* ── 0 · Intro ─────────────────────────────────────────────────────────────────────────── */
const SCRIPT = [
  "Finally — after half of your success years, you want to start your business.",
  "Don't waste any more time. Let's begin — without touching your success hours.",
  "Five steps: your idea, your domain, your documents, your market — straight to orders.",
];
const FIVE = [
  { icon: Lightbulb, label: "Your idea" },
  { icon: Globe2, label: "Your domain" },
  { icon: FileText, label: "Your documents" },
  { icon: Store, label: "Your market" },
  { icon: ShoppingCart, label: "Your orders" },
];

export function StepIntro({ signedInName }: { signedInName?: string | null }) {
  const { draft, update, go } = useWizard();
  const [line, setLine] = useState(0);
  const [watch, setWatch] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setLine((l) => (l + 1) % SCRIPT.length), 4200);
    return () => clearInterval(t);
  }, []);
  const hasDraft = Boolean(draft.brandName || draft.ideaName || draft.typeKey);

  return (
    <section className="relative isolate flex min-h-[calc(100dvh-64px)] items-end overflow-hidden bg-night text-white sm:items-center">
      <video className="absolute inset-0 -z-10 size-full object-cover opacity-55" src={media.video.workspace.src} poster={media.video.workspace.poster} autoPlay muted loop playsInline />
      <Img src={media.hero.entrepreneur} alt="" className="absolute inset-0 -z-20 size-full animate-pan" loading="eager" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/70 to-night/20 sm:bg-gradient-to-r sm:from-night sm:via-night/75 sm:to-night/10" />
      <div className="grid-lines absolute inset-0 -z-10 opacity-40" />
      <div className="absolute -left-40 top-1/4 -z-10 size-[520px] rounded-full bg-brand/30 blur-[140px]" />

      <div className="wrap grid gap-10 py-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:py-20">
        <div>
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="eyebrow inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-glow ring-1 ring-white/15 backdrop-blur">
            <span className="size-1.5 animate-pulse rounded-full bg-glow" /> Business Engine · 2 months free
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mt-5 max-w-3xl font-display text-[42px] font-extrabold leading-[0.98] tracking-[-0.045em] sm:text-6xl lg:text-[72px]"
          >
            {signedInName ? `${signedInName.split(" ")[0]}, let's turn your idea` : "Click. Turn your idea"} into a <span className="font-serif font-normal italic tracking-normal text-gradient">business.</span>
          </motion.h1>
          <div className="mt-5 h-16 max-w-xl sm:h-14">
            <AnimatePresence mode="wait">
              <motion.p
                key={line}
                initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -10, filter: "blur(4px)" }}
                transition={{ duration: 0.5 }}
                className="text-lg leading-snug text-white/80 sm:text-xl"
              >
                “{SCRIPT[line]}”
              </motion.p>
            </AnimatePresence>
          </div>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => {
                update({ ideaMode: "new" });
                go(1);
              }}
              className="group flex h-14 items-center justify-center gap-3 rounded-full bg-white px-7 font-semibold text-ink shadow-lift transition hover:scale-[1.02]"
            >
              <Lightbulb className="size-5 text-brand" /> I have an idea
              <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => {
                update({ ideaMode: "type" });
                go(1);
              }}
              className="group flex h-14 items-center justify-center gap-3 rounded-full bg-white/10 px-7 font-semibold text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/20"
            >
              <Sparkles className="size-5 text-glow" /> Help me find one
            </button>
          </div>
          <button onClick={() => setWatch(true)} className="group mt-5 flex items-center gap-3 text-left text-sm text-white/80 transition hover:text-white">
            <span className="grid size-10 place-items-center rounded-full bg-white/10 ring-1 ring-white/25 backdrop-blur transition group-hover:scale-110 group-hover:bg-white group-hover:text-ink">
              <Play className="size-4 fill-current" />
            </span>
            <span>
              <span className="block font-semibold">Watch the intro</span>
              <span className="text-[12px] text-white/55">35 seconds · the five steps, explained</span>
            </span>
          </button>
          {hasDraft && (
            <button onClick={() => go(Math.max(1, draft.step))} className="mt-4 text-sm font-semibold text-glow underline-offset-4 hover:underline">
              Continue where you left off{draft.brandName ? ` — ${draft.brandName}` : ""} →
            </button>
          )}
          {!signedInName && (
            <p className="mt-4 text-sm text-white/60">
              Already started? <Link href="/login?as=business&next=%2Fstart%3Fresume%3D1" className="font-semibold text-white underline-offset-4 hover:underline">Sign in</Link>
            </p>
          )}
        </div>

        <div className="grid gap-3">
          {FIVE.map(({ icon: Icon, label }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.25 + i * 0.08 }}
              className="glass flex items-center gap-4 rounded-2xl p-3.5"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-brand to-glow">
                <Icon className="size-5" />
              </span>
              <span className="flex-1">
                <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-white/50">Step 0{i + 1}</span>
                <span className="block font-display text-lg font-bold">{label}</span>
              </span>
              <span className="font-mono text-xs text-white/50">~2 min</span>
            </motion.div>
          ))}
          <p className="mt-1 text-center text-[13px] text-white/55">No card. No paperwork today. A human advisor on call.</p>
        </div>
      </div>

      <AnimatePresence>
        {watch && (
          <motion.div className="fixed inset-0 z-[90] grid place-items-center bg-night/85 p-4 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setWatch(false)} role="dialog" aria-modal="true" aria-label="Intro video">
            <motion.div initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-4xl overflow-hidden rounded-3xl bg-black shadow-lift ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
              <video src={media.video.presenter.src} poster={media.video.presenter.poster} controls autoPlay playsInline className="aspect-video w-full" />
              <button onClick={() => setWatch(false)} className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80" aria-label="Close video">
                <X className="size-5" />
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ── 1 · Idea ──────────────────────────────────────────────────────────────────────────── */
const IDEA_EXAMPLES = ["Handmade candles from Jaipur", "Cloud kitchen for office lunches", "EV scooter rentals in Pune", "Organic skincare for men", "IT support for clinics", "Export Indian spices to UAE"];

export function StepIdea({ modules }: { modules: ModuleLite[] }) {
  const { draft, update } = useWizard();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [showAll, setShowAll] = useState(false);
  const mode = draft.ideaMode ?? "type";

  const cats = useMemo(() => Array.from(new Set(modules.map((m) => m.category).filter(Boolean))) as string[], [modules]);
  const catLabel = useMemo(() => {
    const map: Record<string, string> = { ...CATEGORY_LABELS };
    for (const m of modules) if (m.category && m.categoryLabel) map[m.category] = m.categoryLabel;
    return map;
  }, [modules]);
  // Weighted, typo-tolerant ranking (name > keywords > sector > description) — see src/features/business/suggest.ts
  const index = useMemo(() => buildIndex(modules.map((m) => ({ key: m.key, name: m.name, sector: m.categoryLabel, keywords: m.keywords, tagline: m.description }))), [modules]);
  const byKey = useMemo(() => new Map(modules.map((m) => [m.key, m])), [modules]);
  const [focus, setFocus] = useState(false);
  const hits = useMemo(() => (q.trim() ? suggest(index, q, 300).map((r) => byKey.get(r.item.key)!).filter(Boolean) : []), [index, byKey, q]);
  const list = useMemo(() => {
    if (q.trim()) return hits.filter((m) => cat === "all" || m.category === cat);
    return modules.filter((m) => cat === "all" || m.category === cat).sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [modules, hits, q, cat]);
  const ideaHits = useMemo(
    () => (draft.ideaName.trim().length > 2 ? suggest(index, draft.ideaName, 3).map((r) => byKey.get(r.item.key)!).filter(Boolean) : []),
    [index, byKey, draft.ideaName],
  );
  const visible = showAll || q || cat !== "all" ? list : list.slice(0, 18);

  const pick = (m: ModuleLite) =>
    draft.typeKey === m.key
      ? update({ typeKey: null, typeId: null, typeName: null, typeCategory: null })
      : update({ typeKey: m.key, typeId: m.id, typeName: m.name, typeCategory: m.category });

  return (
    <div>
      <StepHeader step={1} label="Your idea" title="What do you want to" accent="build?" subtitle="Name the idea that's been on your mind — or pick from 300+ proven business types, online to offline. Both work." image={media.wizard.idea} />

      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ["new", Lightbulb, "I have a new idea", "Name it in your own words."],
            ["type", LayoutGrid, "Pick a proven business", `${modules.length} ready-made playbooks.`],
          ] as const
        ).map(([v, Icon, title, body]) => (
          <button
            key={v}
            type="button"
            onClick={() => update({ ideaMode: v })}
            className={cn(
              "flex items-center gap-4 rounded-2xl border p-4 text-left transition",
              mode === v ? "border-brand bg-brand-50 ring-2 ring-brand" : "border-line bg-white hover:border-ink/20",
            )}
          >
            <span className={cn("grid size-12 place-items-center rounded-xl", mode === v ? "bg-brand text-white" : "bg-mist text-ink")}>
              <Icon className="size-5" />
            </span>
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="text-[13px] text-muted">{body}</span>
            </span>
          </button>
        ))}
      </div>

      <AnimatePresence initial={false}>
        {mode === "new" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="pt-6">
              <TextField id="w-idea" big autoFocus label="Name your idea" value={draft.ideaName} onChange={(v) => update({ ideaName: v })} placeholder="e.g. Handmade candles from Jaipur" maxLength={120} />
              <div className="mt-3 flex flex-wrap gap-2">
                {IDEA_EXAMPLES.map((e) => (
                  <button key={e} type="button" onClick={() => update({ ideaName: e })} className="rounded-full bg-white px-3 py-1.5 text-[13px] text-muted ring-1 ring-line transition hover:text-ink hover:ring-ink/30">
                    {e}
                  </button>
                ))}
              </div>
              {ideaHits.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold text-muted">Sounds like:</span>
                  {ideaHits.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => pick(m)}
                      className={cn("rounded-full px-3 py-1.5 text-[13px] font-semibold ring-1 transition", draft.typeKey === m.key ? "bg-ink text-white ring-ink" : "bg-brand-50 text-brand ring-brand/20 hover:bg-brand hover:text-white")}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-8">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-xl font-bold tracking-tight">
            {mode === "new" ? "Which business is closest?" : "Choose your business type"}
            {mode === "new" && <span className="ml-2 text-sm font-normal text-muted">optional — helps us set things up</span>}
          </h2>
          {draft.typeName && <span className="rounded-full bg-ink px-3 py-1 text-[12px] font-semibold text-white">Selected: {draft.typeName}</span>}
        </div>
        <div className="relative">
          <div className="flex h-12 items-center gap-2 rounded-2xl border border-line bg-white px-4 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
            <Search className="size-4 text-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onFocus={() => setFocus(true)}
              onBlur={() => setFocus(false)}
              placeholder="Search — soap, clinic, manufacturing, pharmacy, solar, salon…"
              className="h-full flex-1 bg-transparent text-[15px] outline-none"
              aria-label="Search business types"
              autoComplete="off"
            />
            <span className="font-mono text-[11px] text-faint">{list.length}</span>
          </div>
          {focus && q.trim() && hits.length > 0 && (
            <ul className="absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl border border-line bg-white shadow-lift" role="listbox">
              {hits.slice(0, 6).map((m) => (
                <li key={m.key} role="option" aria-selected={draft.typeKey === m.key}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      pick(m);
                      setQ("");
                      setFocus(false);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-mist"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{m.name}</span>
                      <span className="block truncate text-[12px] text-muted">{m.categoryLabel ?? catLabel[m.category ?? ""] ?? ""}</span>
                    </span>
                    <span className="text-[12px] font-semibold text-brand">Pick</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
          {["all", ...cats].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition", cat === c ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}
            >
              {c === "all" ? "All types" : (catLabel[c] ?? c)}
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          {visible.map((m) => (
            <ChoiceCard
              key={m.key}
              compact
              selected={draft.typeKey === m.key}
              onClick={() => pick(m)}
              image={m.image ?? moduleImage(m.key, m.category)}
              title={m.name}
              body={m.description?.replace(/^Module for /, "") ?? undefined}
              badge={m.featured ? "Popular" : (catLabel[m.category ?? ""] ?? undefined)}
            />
          ))}
        </div>
        {visible.length === 0 && (
          <div className="mt-4 rounded-2xl border border-dashed border-line bg-white p-6 text-center">
            <p className="font-semibold">Nothing matches “{q}” — that might be a brand-new idea.</p>
            <button type="button" onClick={() => update({ ideaMode: "new", ideaName: q })} className="mt-3 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white">
              Use “{q}” as my new idea
            </button>
          </div>
        )}
        {!showAll && !q && cat === "all" && list.length > visible.length && (
          <button type="button" onClick={() => setShowAll(true)} className="mt-4 w-full rounded-2xl border border-line bg-white py-3 text-sm font-semibold transition hover:border-ink">
            Show all {list.length} business types
          </button>
        )}
      </div>
    </div>
  );
}

/* ── 2 · Brand ─────────────────────────────────────────────────────────────────────────── */
export function StepBrand() {
  const { draft, update } = useWizard();
  const seed = (draft.ideaName || draft.typeName || "Sky").split(/\s+/).find((w) => w.length > 2) ?? "Sky";
  const word = seed.charAt(0).toUpperCase() + seed.slice(1).toLowerCase();
  const suggestions = [`${word} & Co.`, `House of ${word}`, `${word} Studio`, `${word} Labs`, `The ${word} Store`];
  const mode = draft.logoKind;
  const preview = logoDataUri(draft.brandName || word, draft.logoStyle);

  const setStyle = (patch: Partial<typeof draft.logoStyle>) => update({ logoStyle: { ...draft.logoStyle, ...patch }, logoKind: "generated", logoUrl: null });

  return (
    <div>
      <StepHeader step={2} label="Your brand" title="Give it a name people will" accent="remember." subtitle="Your brand name goes on your storefront, invoices and packaging. You can change it any time." image={media.wizard.brand} />
      <TextField id="w-brand" big autoFocus label="Brand name" value={draft.brandName} onChange={(v) => update({ brandName: v, ...(draft.logoKind === "generated" ? { logoUrl: null } : {}) })} placeholder="e.g. Halo Decor" maxLength={80} />
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => update({ brandName: s, ...(draft.logoKind === "generated" ? { logoUrl: null } : {}) })} className="rounded-full bg-white px-3 py-1.5 text-[13px] text-muted ring-1 ring-line transition hover:text-ink hover:ring-ink/30">
            <Wand2 className="mr-1 inline size-3.5 text-brand" />
            {s}
          </button>
        ))}
      </div>

      <h2 className="mb-3 mt-9 font-display text-xl font-bold tracking-tight">Your logo</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => update({ logoKind: "upload", logoUrl: null })}
          className={cn("flex items-center gap-4 rounded-2xl border p-4 text-left transition", mode === "upload" ? "border-brand bg-brand-50 ring-2 ring-brand" : "border-line bg-white hover:border-ink/20")}
        >
          <span className="grid size-12 place-items-center rounded-xl bg-mist"><Upload className="size-5" /></span>
          <span><span className="block font-semibold">I have a logo</span><span className="text-[13px] text-muted">PNG, JPG or SVG</span></span>
        </button>
        <button
          type="button"
          onClick={() => update({ logoKind: "generated", logoUrl: null })}
          className={cn("flex items-center gap-4 rounded-2xl border p-4 text-left transition", mode === "generated" ? "border-brand bg-brand-50 ring-2 ring-brand" : "border-line bg-white hover:border-ink/20")}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="size-12 rounded-xl" />
          <span><span className="block font-semibold">No logo? Don&apos;t worry</span><span className="text-[13px] text-muted">We&apos;ve got it — design one in seconds</span></span>
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {mode === "upload" && (
          <motion.div key="up" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4">
            <UploadDrop kind="logo" square value={draft.logoUrl} onChange={(url) => update({ logoUrl: url })} label="Upload your logo" hint="Square works best · PNG with transparent background is perfect" />
          </motion.div>
        )}
        {mode === "generated" && (
          <motion.div key="gen" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 grid gap-5 rounded-3xl border border-line bg-white p-5 sm:grid-cols-[180px_1fr]">
            <div className="grid place-items-center rounded-2xl bg-mist p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <motion.img key={preview} initial={{ scale: 0.85, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} src={preview} alt="Generated logo preview" className="size-36 drop-shadow-xl" />
            </div>
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-muted">Colours</p>
                <div className="flex flex-wrap gap-2">
                  {LOGO_PALETTES.map((p) => (
                    <button
                      key={p.bg + p.fg}
                      type="button"
                      onClick={() => setStyle(p)}
                      aria-label={`Colour ${p.bg}`}
                      className={cn("grid size-9 place-items-center rounded-full ring-2 ring-offset-2 transition", draft.logoStyle.bg === p.bg && draft.logoStyle.fg === p.fg ? "ring-brand" : "ring-transparent")}
                      style={{ background: p.bg, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.1)" }}
                    >
                      <span className="size-3 rounded-full" style={{ background: p.fg }} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-muted">Shape</p>
                <div className="flex flex-wrap gap-2">
                  {LOGO_SHAPES.map((s) => (
                    <button key={s} type="button" onClick={() => setStyle({ shape: s })} className={cn("rounded-full px-3 py-1.5 text-[13px] font-semibold capitalize transition", draft.logoStyle.shape === s ? "bg-ink text-white" : "bg-mist text-muted hover:text-ink")}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-muted">Lettering</p>
                <div className="flex flex-wrap gap-2">
                  {LOGO_FONTS.map((f) => (
                    <button key={f} type="button" onClick={() => setStyle({ font: f })} className={cn("rounded-full px-3 py-1.5 text-[13px] font-semibold capitalize transition", draft.logoStyle.font === f ? "bg-ink text-white" : "bg-mist text-muted hover:text-ink")}>
                      {f === "serif" ? "Elegant" : f === "sans" ? "Bold" : "Technical"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[12px] text-muted">We&apos;ll save this logo when you continue. A designer can refine it later from your Engine.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── 3 · Where ─────────────────────────────────────────────────────────────────────────── */
export function StepWhere() {
  const { draft, update } = useWizard();
  const country = COUNTRIES.find((c) => c.code === draft.country) ?? COUNTRIES[0]!;
  return (
    <div>
      <StepHeader step={3} label="Where you operate" title="Where will your business" accent="live?" subtitle="We set up taxes, currency, documents and delivery for your region." image={media.hero.globe} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {COUNTRIES.map((c, i) => (
          <motion.button
            key={c.code}
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            whileHover={{ y: -3 }}
            onClick={() => update({ country: c.code, state: c.code === draft.country ? draft.state : "" })}
            aria-pressed={draft.country === c.code}
            className={cn(
              "relative overflow-hidden rounded-2xl border bg-white p-4 text-left transition",
              draft.country === c.code ? "border-brand shadow-glow ring-2 ring-brand" : "border-line hover:shadow-lift",
            )}
          >
            <div className="mb-3 flex h-2 overflow-hidden rounded-full ring-1 ring-black/5">
              {c.stripes.map((s, j) => (
                <span key={j} className="flex-1" style={{ background: s }} />
              ))}
            </div>
            <span className="text-2xl" aria-hidden>{c.flag}</span>
            <span className="mt-1 block font-semibold leading-tight">{c.name}</span>
            <span className="font-mono text-[11px] text-muted">{c.currency}</span>
          </motion.button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label htmlFor="w-state" className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">State / region in {country.name}</span>
          <select
            id="w-state"
            value={draft.state}
            onChange={(e) => update({ state: e.target.value })}
            className="h-12 w-full appearance-none rounded-2xl border border-line bg-white px-4 text-[15px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
          >
            <option value="">Choose…</option>
            {country.states.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <TextField id="w-city" label="City" value={draft.city} onChange={(v) => update({ city: v })} placeholder="e.g. Pune" maxLength={60} autoComplete="address-level2" />
      </div>
    </div>
  );
}

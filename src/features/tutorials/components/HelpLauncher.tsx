"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Check, ChevronRight, CircleHelp, Clock, LifeBuoy, PlayCircle, RotateCcw, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { Character, CharacterSays } from "@/components/ui/characters";
import { cn } from "@/lib/utils";
import { LANGS, PANEL_LABEL, panelOfPath, tourText, ui, stepText, type TourDTO } from "../types";
import { TourRunner } from "./TourRunner";

// The "?" button + help drawer + tour host, mounted once in the root layout. It only shows inside a panel (Engine, Seller Hub, Network, Franchise,
// Partner desk, Admin, shop account). It asks /api/tours for what fits the page, offers a first-time tour, resumes where the person stopped,
// and runs the spotlight tour. `?tour=slug` in the address bar starts a tour directly (the public tutorial pages link that way).

type Ctx = { enabled: boolean; role: string | null; offers?: boolean; here: TourDTO[]; more: TourDTO[]; one: TourDTO | null };
type Active = { slug: string; index: number };
const LS_LANG = "sky-help-lang";
const LS_ACTIVE = "sky-tour-active";

const read = (k: string) => { try { return window.localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* private window */ } };
const readActive = (): Active | null => {
  try {
    const v = JSON.parse(read(LS_ACTIVE) ?? "null");
    return v && typeof v.slug === "string" && Number.isInteger(v.index) ? { slug: v.slug, index: v.index } : null;
  } catch { return null; }
};

function post(slug: string, event: string, step?: number, lang?: string, preview?: boolean) {
  try {
    void fetch("/api/tours/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, event, step, lang, preview }), keepalive: true }).catch(() => 0);
  } catch { /* offline */ }
}

export function HelpLauncher() {
  const pathname = usePathname();
  const panel = panelOfPath(pathname);
  const shown = !!panel && panel !== "site";
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [lang, setLang] = useState("en");
  const [open, setOpen] = useState(false);
  const [run, setRun] = useState<{ tour: TourDTO; index: number; preview: boolean } | null>(null);
  const [offer, setOffer] = useState<TourDTO | null>(null);
  const [notice, setNotice] = useState("");
  const [voted, setVoted] = useState<Record<string, string>>({});
  const btnRef = useRef<HTMLButtonElement>(null);
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    const saved = read(LS_LANG);
    if (saved && LANGS.some((l) => l.code === saved)) setLang(saved);
    else if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("hi")) setLang("hi");
  }, []);
  const changeLang = useCallback((l: string) => { setLang(l); write(LS_LANG, l); }, []);

  const save = useCallback((slug: string | null, index = 0) => write(LS_ACTIVE, slug ? JSON.stringify({ slug, index }) : null), []);

  const begin = useCallback((tour: TourDTO, index: number, replay = false, preview = false) => {
    setOpen(false);
    setOffer(null);
    setRun({ tour, index, preview });
    save(tour.slug, index);
    post(tour.slug, replay ? "replay" : index === 0 ? "start" : "step", index, undefined, preview);
  }, [save]);

  // load what fits this page (and a tour asked for in the address bar / left half-done)
  useEffect(() => {
    if (!shown) return;
    const url = new URL(window.location.href);
    const asked = url.searchParams.get("tour");
    const preview = url.searchParams.get("preview") === "1";
    const stored = readActive();
    const slug = asked || stored?.slug || "";
    let off = false;
    (async () => {
      try {
        const r = await fetch(`/api/tours?path=${encodeURIComponent(pathname)}${slug ? `&slug=${encodeURIComponent(slug)}` : ""}${preview ? "&preview=1" : ""}`, { cache: "no-store" });
        const d = (await r.json()) as Ctx;
        if (off) return;
        setCtx(d);
        if (!d.enabled) return;
        if (asked) {
          url.searchParams.delete("tour");
          url.searchParams.delete("preview");
          window.history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + url.hash);
          if (d.one && d.one.steps.length) begin(d.one, 0, !!d.one.progress && d.one.progress.status !== "started", preview);
          else { setNotice(ui("en", "unavailable")); setOpen(true); }
          return;
        }
        if (stored && !runRef.current) {
          const t = d.one ?? d.here.find((x) => x.slug === stored.slug) ?? null;
          if (t && t.steps.length) { setRun({ tour: t, index: Math.min(stored.index, t.steps.length - 1), preview }); return; }
          save(null);
        }
        const first = d.offers !== false && !runRef.current ? d.here.find((t) => t.kind === "tour" && t.autoOffer && !t.progress && t.steps.length) : undefined;
        if (first && !sessionStorage.getItem(`sky-offered-${first.slug}`)) {
          setTimeout(() => {
            if (off || runRef.current) return;
            try { sessionStorage.setItem(`sky-offered-${first.slug}`, "1"); } catch { /* ignore */ }
            setOffer(first);
            post(first.slug, "offer");
          }, 1400);
        }
      } catch { /* help is optional: never get in the way */ }
    })();
    return () => { off = true; };
  }, [pathname, shown, begin, save]);

  useEffect(() => { setOffer(null); setOpen(false); setNotice(""); }, [pathname]);

  const patchProgress = useCallback((slug: string, p: TourDTO["progress"]) => {
    setCtx((c) => (c ? { ...c, here: c.here.map((t) => (t.slug === slug ? { ...t, progress: p } : t)), more: c.more.map((t) => (t.slug === slug ? { ...t, progress: p } : t)), one: c.one && c.one.slug === slug ? { ...c.one, progress: p } : c.one } : c));
  }, []);

  const startFromList = useCallback(async (t: TourDTO) => {
    let full: TourDTO | null = t.steps.length ? t : null;
    if (!full) {
      try {
        const d = (await (await fetch(`/api/tours?path=${encodeURIComponent(pathname)}&slug=${encodeURIComponent(t.slug)}`, { cache: "no-store" })).json()) as Ctx;
        full = d.one;
      } catch { full = null; }
    }
    if (!full || !full.steps.length) { setNotice(ui(lang, "unavailable")); return; }
    const p = t.progress;
    const resume = p?.status === "started" && p.step > 0 && p.step < full.steps.length;
    begin(full, resume ? p!.step : 0, !resume && !!p && p.status !== "started");
  }, [begin, lang, pathname]);

  const onIndex = useCallback((i: number) => {
    const r = runRef.current;
    if (!r) return;
    setRun({ ...r, index: i });
    save(r.tour.slug, i);
    post(r.tour.slug, "step", i, lang, r.preview);
    patchProgress(r.tour.slug, { status: "started", step: i, max: Math.max(i, r.tour.progress?.max ?? 0), runs: r.tour.progress?.runs ?? 1 });
  }, [lang, patchProgress, save]);

  const onComplete = useCallback(() => {
    const r = runRef.current;
    if (!r) return;
    post(r.tour.slug, "complete", r.index, lang, r.preview);
    save(null);
    patchProgress(r.tour.slug, { status: "completed", step: r.index, max: r.index, runs: r.tour.progress?.runs ?? 1 });
  }, [lang, patchProgress, save]);

  const onEnd = useCallback((why: "skip" | "exit" | "closed") => {
    const r = runRef.current;
    if (!r) return;
    if (why === "skip") { post(r.tour.slug, "skip", r.index, lang, r.preview); save(null); patchProgress(r.tour.slug, { status: "skipped", step: r.index, max: r.index, runs: r.tour.progress?.runs ?? 1 }); }
    else if (why === "exit") { post(r.tour.slug, "exit", r.index, lang, r.preview); setNotice(ui(lang, "paused")); }
    setRun(null);
  }, [lang, patchProgress, save]);

  const nextOf = useMemo(() => {
    const nx = run?.tour.nextSlug;
    if (!nx || !ctx) return null;
    const t = [...ctx.here, ...ctx.more].find((x) => x.slug === nx);
    return t ? { slug: t.slug, title: tourText(t, lang).title, tour: t } : null;
  }, [run, ctx, lang]);

  // close the drawer with Esc, keep focus tidy
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btnRef.current?.focus(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  if (!shown || !ctx?.enabled) return null;

  const attention = ctx.here.some((t) => t.kind === "tour" && !t.progress && t.steps.length) || ctx.here.some((t) => t.progress?.status === "started");
  const T = (k: string) => ui(lang, k);

  return (
    <>
      {(
        <button
          ref={btnRef}
          type="button"
          data-help-launcher
          aria-hidden={run ? true : undefined}
          tabIndex={run ? -1 : undefined}
          onClick={() => { setOpen((o) => !o); setOffer(null); if (!open) ctx.here.slice(0, 3).forEach((t) => post(t.slug, "view", undefined, lang)); }}
          aria-label={T("help")}
          aria-expanded={open}
          className={cn("fixed bottom-[calc(80px+env(safe-area-inset-bottom))] right-3 z-[60] grid size-12 place-items-center rounded-full bg-brand text-white shadow-glow transition hover:scale-105 hover:bg-brand-600 active:scale-95 motion-reduce:transition-none lg:bottom-6 lg:right-6", run && "pointer-events-none")}
        >
          <CircleHelp className="size-6" />
          {attention && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-white bg-gold" />}
        </button>
      )}

      {offer && !run && !open && (
        <div role="region" aria-label={T("offer")} className="fixed bottom-[calc(140px+env(safe-area-inset-bottom))] right-3 z-[60] w-[min(340px,calc(100vw-24px))] lg:bottom-24 lg:right-6">
          <CharacterSays pose="wave" size={76}>
            <p className="font-semibold">{tourText(offer, lang).title}</p>
            <p className="mt-0.5 text-[13px] text-muted">{T("offer")}</p>
            <div className="mt-2.5 flex gap-2">
              <button type="button" onClick={() => void startFromList(offer)} className="h-9 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600">{T("show")}</button>
              <button type="button" onClick={() => { post(offer.slug, "dismiss"); patchProgress(offer.slug, { status: "dismissed", step: 0, max: 0, runs: 0 }); setOffer(null); }} className="h-9 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-mist hover:text-ink">{T("later")}</button>
            </div>
          </CharacterSays>
        </div>
      )}

      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[2147482000]">
          <div className="absolute inset-0 bg-ink/40" onClick={() => { setOpen(false); btnRef.current?.focus(); }} aria-hidden />
          <aside
            role="dialog"
            aria-label={T("help")}
            className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift sm:inset-x-auto sm:bottom-0 sm:right-0 sm:top-0 sm:max-h-none sm:w-[420px] sm:rounded-none sm:rounded-l-3xl"
          >
            <div className="flex items-center gap-3 border-b border-line bg-gradient-to-br from-brand-50 to-white px-4 py-3">
              <Character pose="wave" size={56} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-[17px] font-extrabold leading-tight">{T("help")}</p>
                <p className="text-[12.5px] text-muted">{PANEL_LABEL[panel ?? ""] ?? ""}</p>
              </div>
              <div className="inline-flex rounded-full border border-line bg-white p-0.5 text-[11px] font-semibold" role="group" aria-label={T("language")}>
                {LANGS.map((l) => (
                  <button key={l.code} type="button" onClick={() => changeLang(l.code)} aria-pressed={lang === l.code} className={cn("rounded-full px-2 py-1", lang === l.code ? "bg-ink text-white" : "text-muted hover:text-ink")}>
                    {l.code === "en" ? "EN" : l.native}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => { setOpen(false); btnRef.current?.focus(); }} aria-label="Close" className="grid size-9 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink"><X className="size-5" /></button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-safe">
              {notice && <p role="status" className="rounded-xl bg-gold/15 px-3 py-2 text-[13px] font-medium">{notice}</p>}

              <section>
                <h2 className="eyebrow mb-2">{T("here")}</h2>
                {ctx.here.length === 0 ? (
                  <CharacterSays pose="think" size={72}><p className="text-[13.5px]">{T("nothing")}</p></CharacterSays>
                ) : (
                  <ul className="space-y-2.5">
                    {ctx.here.map((t) => (
                      <li key={t.slug}>
                        <TourItem t={t} lang={lang} onStart={() => void startFromList(t)} voted={voted[t.slug]} onVote={(v) => { setVoted((m) => ({ ...m, [t.slug]: v })); post(t.slug, v, undefined, lang); }} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {ctx.more.length > 0 && (
                <section>
                  <h2 className="eyebrow mb-2">{T("more")}</h2>
                  <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
                    {ctx.more.map((t) => (
                      <li key={t.slug}>
                        <button type="button" onClick={() => void startFromList(t)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-mist/70">
                          <PlayCircle className="size-5 shrink-0 text-brand" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-semibold">{tourText(t, lang).title}</span>
                            <span className="block text-[12px] text-muted">{statusLine(t, lang)}</span>
                          </span>
                          <ChevronRight className="size-4 text-faint" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="grid gap-2 sm:grid-cols-1">
                <Link href="/help/tutorials" className="flex items-center gap-2.5 rounded-2xl border border-line px-3.5 py-3 text-[14px] font-semibold hover:border-brand hover:text-brand"><BookOpen className="size-4" /> {T("all")}</Link>
                <Link href="/learn" className="flex items-center gap-2.5 rounded-2xl border border-line px-3.5 py-3 text-[14px] font-semibold hover:border-brand hover:text-brand"><PlayCircle className="size-4" /> {T("learn")}</Link>
                <Link href="/support" className="flex items-center gap-2.5 rounded-2xl border border-line px-3.5 py-3 text-[14px] font-semibold hover:border-brand hover:text-brand"><LifeBuoy className="size-4" /> {T("talk")}</Link>
              </section>
            </div>
          </aside>
        </div>,
        document.body,
      )}

      {run && (
        <TourRunner
          tour={run.tour} index={run.index} lang={lang} onIndex={onIndex} onLang={changeLang} onComplete={onComplete} onEnd={onEnd} preview={run.preview}
          onVote={(v) => { post(run.tour.slug, v, undefined, lang, run.preview); }}
          next={nextOf ? { slug: nextOf.slug, title: nextOf.title } : null}
          onStartNext={() => { if (nextOf) { setRun(null); void startFromList(nextOf.tour); } }}
        />
      )}
    </>
  );
}

function statusLine(t: TourDTO, lang: string): string {
  const p = t.progress;
  const base = `${t.stepCount} ${ui(lang, "step").toLowerCase()} · ${t.minutes} ${ui(lang, "min")}`;
  if (p?.status === "completed") return `✓ ${ui(lang, "done")} · ${base}`;
  if (p?.status === "started" && p.step > 0) return `${ui(lang, "resume")}: ${ui(lang, "step")} ${p.step + 1}/${t.stepCount}`;
  return base;
}

function TourItem({ t, lang, onStart, voted, onVote }: { t: TourDTO; lang: string; onStart: () => void; voted?: string; onVote: (v: "helpful" | "unhelpful") => void }) {
  const tt = tourText(t, lang);
  const p = t.progress;
  const resume = p?.status === "started" && p.step > 0;
  const completed = p?.status === "completed";
  const first = t.steps[0];
  return (
    <div className="rounded-2xl border border-line bg-white p-3.5 shadow-card">
      <div className="flex items-start gap-3">
        <Character pose={t.pose} size={52} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15.5px] font-extrabold leading-snug">{tt.title}</p>
          {tt.summary && <p className="mt-0.5 text-[13px] leading-snug text-muted">{tt.summary}</p>}
          <p className="mt-1.5 flex items-center gap-2 text-[11.5px] font-medium text-faint">
            <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {t.minutes} {ui(lang, "min")}</span>
            {t.kind === "tour" && <span>{t.stepCount} {ui(lang, "step").toLowerCase()}</span>}
            {completed && <span className="inline-flex items-center gap-1 text-ok"><Check className="size-3" strokeWidth={3} /> {ui(lang, "done")}</span>}
          </p>
        </div>
      </div>
      {t.kind === "tip" && first && (
        <div className="mt-2.5 rounded-xl bg-mist px-3 py-2.5 text-[13.5px] leading-relaxed">
          <p className="whitespace-pre-line">{stepText(first, lang).body}</p>
          {stepText(first, lang).checklist.length > 0 && <ul className="mt-1.5 list-disc space-y-0.5 pl-4">{stepText(first, lang).checklist.map((c, i) => <li key={i}>{c}</li>)}</ul>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {t.kind === "tour" && (
          <button type="button" onClick={onStart} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-[13.5px] font-semibold text-white hover:bg-brand-600">
            {completed || p?.status === "skipped" ? <RotateCcw className="size-4" /> : <PlayCircle className="size-4" />}
            {completed || p?.status === "skipped" ? ui(lang, "replay") : resume ? `${ui(lang, "resume")} · ${p!.step + 1}/${t.stepCount}` : ui(lang, "start")}
          </button>
        )}
        {t.learnHref && <Link href={t.learnHref} className="inline-flex h-10 items-center rounded-full border border-line px-3.5 text-[13px] font-semibold hover:border-brand hover:text-brand">{ui(lang, "learn")}</Link>}
        <span className="ml-auto inline-flex items-center gap-1 text-[12px] text-faint">
          {voted ? <span className="font-semibold text-ok">{ui(lang, "thanks")}</span> : (
            <>
              <button type="button" onClick={() => onVote("helpful")} aria-label={`${ui(lang, "helpful")} ${ui(lang, "yes")}`} className="grid size-8 place-items-center rounded-full hover:bg-ok/10 hover:text-ok"><ThumbsUp className="size-4" /></button>
              <button type="button" onClick={() => onVote("unhelpful")} aria-label={`${ui(lang, "helpful")} ${ui(lang, "no")}`} className="grid size-8 place-items-center rounded-full hover:bg-sale/10 hover:text-sale"><ThumbsDown className="size-4" /></button>
            </>
          )}
        </span>
      </div>
    </div>
  );
}

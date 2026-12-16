import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, PlayCircle, Search } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, itemListLd } from "@/features/seo/jsonld";
import { Character, CHARACTER_POSES, POSE_LABEL } from "@/components/ui/characters";
import { publicTours } from "@/features/tutorials/queries";
import { LANGS, PANEL_LABEL, PANELS, tourText, ui } from "@/features/tutorials/types";
import { cn } from "@/lib/utils";

export async function generateMetadata() {
  return buildMetadata({
    title: "Help & tutorials: guided tours for every Sky Brand panel",
    description: "Friendly step-by-step tutorials for the Business Engine, Seller Hub, network, franchise and partner panels, in English and Hindi. Learn by doing, at your own pace.",
    path: "/help/tutorials",
    keywords: ["sky brand tutorials", "business engine guide", "seller hub help", "how to start a business"],
    kicker: "Help & tutorials",
  });
}

const who = (a: string) => (a === "all" ? "Everyone" : a.split(",").map((r) => r.replace(/^./, (c) => c.toUpperCase())).join(" · "));

export default async function TutorialsHub({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await flag("help_drawer", true))) notFound();
  const sp = await searchParams;
  const lang = LANGS.some((l) => l.code === sp.lang) ? sp.lang! : "en";
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 80);
  const all = await publicTours();
  const list = q ? all.filter((t) => `${t.title} ${t.summary} ${JSON.stringify(t.i18n)}`.toLowerCase().includes(q)) : all;
  const groups = [...PANELS, { key: "any", label: "More", prefix: "", roles: [] as never[] }].map((p) => ({ p, items: list.filter((t) => t.panel === p.key) })).filter((g) => g.items.length);
  const qs = (l: string) => `?${new URLSearchParams({ ...(q ? { q } : {}), ...(l !== "en" ? { lang: l } : {}) }).toString()}`.replace(/\?$/, "");
  return (
    <div className="pb-16">
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Help & tutorials", path: "/help/tutorials" }]), itemListLd("Sky Brand tutorials", all.map((t) => ({ name: t.title, path: `/help/tutorials/${t.slug}` })))]} />
      <section className="relative isolate overflow-hidden bg-night text-white">
        <div className="absolute -right-24 -top-24 -z-10 size-[420px] rounded-full bg-brand/40 blur-[120px]" />
        <div className="absolute -bottom-32 left-10 -z-10 size-[380px] rounded-full bg-glow/15 blur-[120px]" />
        <div className="wrap flex flex-col items-center gap-6 py-12 sm:py-16 md:flex-row md:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow text-glow">Help & tutorials</p>
            <h1 className="mt-2 font-display text-[34px] font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Learn Sky Brand, <span className="font-serif font-normal italic text-gradient">one friendly step</span> at a time</h1>
            <p className="mt-4 max-w-xl text-[16px] text-white/75">Short guided tours for every panel, in English and Hindi. Read them here, or open the round ? button inside your panel and let our guide point at things on the screen.</p>
            <form className="mt-6 flex max-w-lg items-center gap-2" role="search">
              {lang !== "en" && <input type="hidden" name="lang" value={lang} />}
              <div className="relative flex-1"><Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/50" /><input name="q" defaultValue={sp.q} placeholder="Search: PDF, plans, leads…" className="h-12 w-full rounded-full border border-white/20 bg-white/10 pl-11 pr-4 text-[15px] text-white outline-none placeholder:text-white/45 focus:border-glow" /></div>
              <button className="h-12 rounded-full bg-brand px-5 text-[14px] font-semibold text-white shadow-glow hover:bg-brand-600">Search</button>
            </form>
            <div className="mt-4 inline-flex rounded-full border border-white/20 p-0.5 text-[12.5px] font-semibold" role="group" aria-label={ui(lang, "language")}>
              {LANGS.map((l) => <Link key={l.code} href={`/help/tutorials${qs(l.code)}`} aria-current={lang === l.code ? "true" : undefined} className={cn("rounded-full px-3 py-1.5", lang === l.code ? "bg-white text-ink" : "text-white/70 hover:text-white")}>{l.native}</Link>)}
            </div>
          </div>
          <Character pose="point" size={200} className="shrink-0" />
        </div>
      </section>

      <div className="wrap mt-10 space-y-10">
        {groups.length === 0 && (
          <div className="rounded-3xl border border-dashed border-line bg-mist/50 p-10 text-center">
            <div className="flex justify-center"><Character pose="confused" size={110} /></div>
            <p className="mt-2 font-display text-xl font-bold">Nothing matches &ldquo;{sp.q}&rdquo;</p>
            <p className="mt-1 text-muted">Try a shorter word, or <Link href="/help/tutorials" className="font-semibold text-brand">see every tutorial</Link>.</p>
          </div>
        )}
        {groups.map(({ p, items }) => (
          <section key={p.key} aria-labelledby={`g-${p.key}`}>
            <h2 id={`g-${p.key}`} className="font-display text-2xl font-extrabold tracking-tight">{p.key === "site" ? "For everyone" : (PANEL_LABEL[p.key] ?? "More")}</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((t) => {
                const tt = tourText(t, lang);
                return (
                  <li key={t.slug}>
                    <Link href={`/help/tutorials/${t.slug}${lang !== "en" ? `?lang=${lang}` : ""}`} className="group flex h-full flex-col rounded-3xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-1 hover:shadow-lift motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                      <div className="flex items-start gap-3">
                        <Character pose={t.pose} size={64} className="shrink-0" />
                        <div className="min-w-0">
                          <p className="font-display text-[17px] font-extrabold leading-snug group-hover:text-brand">{tt.title}</p>
                          <p className="mt-1 text-[14px] leading-snug text-muted">{tt.summary}</p>
                        </div>
                      </div>
                      <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-[12px] font-medium text-faint">
                        <span className="inline-flex items-center gap-1"><Clock className="size-3.5" /> {t.minutes} {ui(lang, "min")}</span>
                        <span>{t.kind === "tip" ? ui(lang, "tip") : `${t.stepCount} ${ui(lang, "step").toLowerCase()}`}</span>
                        <span className="ml-auto rounded-full bg-mist px-2.5 py-0.5 text-[11px] font-semibold text-muted">{who(t.audience)}</span>
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {!q && (
          <section aria-labelledby="crew" className="rounded-3xl bg-mist p-6 sm:p-8">
            <h2 id="crew" className="font-display text-2xl font-extrabold tracking-tight">Meet Skye, your guide</h2>
            <p className="mt-1 max-w-2xl text-muted">Skye (and friends Sunny, Minty and Vee) appear in tours, empty pages and error screens to point things out and cheer you on.</p>
            <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
              {CHARACTER_POSES.map((pose) => (
                <li key={pose} className="flex flex-col items-center rounded-2xl bg-white p-3 text-center shadow-card">
                  <Character pose={pose} size={92} label={POSE_LABEL[pose]} />
                  <span className="mt-1 text-[12px] font-semibold text-muted">{POSE_LABEL[pose]}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 flex items-center gap-2 text-[14px] text-muted"><PlayCircle className="size-4 text-brand" /> Inside your panel, tap the round ? button for a tour of the page you are on.</p>
          </section>
        )}
      </div>
    </div>
  );
}

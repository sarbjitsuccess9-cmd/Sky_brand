import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock, PlayCircle } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { Character } from "@/components/ui/characters";
import { publicTour, publicTours } from "@/features/tutorials/queries";
import { LANGS, PANELS, PANEL_LABEL, tourText, ui } from "@/features/tutorials/types";
import { howToLd } from "@/features/tutorials/seo";
import { StepCard } from "@/features/tutorials/components/StepCard";
import { HelpfulVote, ViewBeacon } from "@/features/tutorials/components/PublicBits";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const t = await publicTour((await params).slug);
  if (!t) return {};
  return buildMetadata({ title: `${t.title}: step-by-step guide`, description: t.summary || t.title, path: `/help/tutorials/${t.slug}`, keywords: [t.title, "sky brand tutorial", PANEL_LABEL[t.panel] ?? ""], kicker: "Tutorial" });
}

export default async function TutorialPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await flag("help_drawer", true))) notFound();
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const t = await publicTour(slug);
  if (!t) notFound();
  const lang = LANGS.some((l) => l.code === sp.lang) ? sp.lang! : "en";
  const tt = tourText(t, lang);
  const next = t.nextSlug ? (await publicTours()).find((x) => x.slug === t.nextSlug) : null;
  const panel = PANELS.find((p) => p.key === t.panel);
  const base = t.route && !t.route.includes("*") ? t.route : t.route.endsWith("/*") && !t.route.slice(0, -2).includes("*") ? t.route.slice(0, -2) : (panel?.prefix ?? "/");
  const live = `${base}${base.includes("?") ? "&" : "?"}tour=${t.slug}`;
  return (
    <div className="pb-16">
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Help & tutorials", path: "/help/tutorials" }, { name: t.title, path: `/help/tutorials/${t.slug}` }]), howToLd(t, lang)]} />
      <ViewBeacon slug={t.slug} lang={lang} />
      <section className="bg-gradient-to-b from-brand-50 to-white">
        <div className="wrap max-w-4xl py-10 sm:py-14">
          <Link href={`/help/tutorials${lang !== "en" ? `?lang=${lang}` : ""}`} className="text-[13px] font-semibold text-brand hover:underline">← All tutorials</Link>
          <div className="mt-4 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <Character pose={t.pose} size={140} className="shrink-0" />
            <div>
              <p className="eyebrow">{t.panel === "site" ? "For everyone" : PANEL_LABEL[t.panel] ?? "Tutorial"}</p>
              <h1 className="mt-1 font-display text-[30px] font-extrabold leading-tight tracking-tight sm:text-4xl">{tt.title}</h1>
              {tt.summary && <p className="mt-2 text-[16px] text-muted">{tt.summary}</p>}
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] font-medium text-faint">
                <span className="inline-flex items-center gap-1"><Clock className="size-4" /> {t.minutes} {ui(lang, "min")}</span>
                <span>{t.kind === "tip" ? ui(lang, "tip") : `${t.stepCount} ${ui(lang, "step").toLowerCase()}`}</span>
                <span className="inline-flex rounded-full border border-line bg-white p-0.5 text-[12px] font-semibold" role="group" aria-label={ui(lang, "language")}>
                  {LANGS.map((l) => <Link key={l.code} href={`/help/tutorials/${t.slug}${l.code !== "en" ? `?lang=${l.code}` : ""}`} aria-current={lang === l.code ? "true" : undefined} className={cn("rounded-full px-2.5 py-1", lang === l.code ? "bg-ink text-white" : "text-muted hover:text-ink")}>{l.native}</Link>)}
                </span>
              </p>
              {t.kind === "tour" && t.panel !== "site" && (
                <Link href={live} className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-semibold text-white shadow-glow hover:bg-brand-600"><PlayCircle className="size-5" /> Start the live tour</Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="wrap max-w-3xl space-y-5 pt-6">
        {t.video && <video src={t.video} muted loop autoPlay playsInline controls preload="metadata" className="aspect-video w-full rounded-3xl bg-night object-cover" aria-label={tt.title} />}
        <ol className="space-y-4">
          {t.steps.map((s, i) => (
            <li key={s.id}><StepCard step={s} tour={t} lang={lang} index={i} total={t.steps.length} showCount={t.kind === "tour"} className="shadow-card" /></li>
          ))}
        </ol>
        <div className="rounded-3xl border border-line bg-mist/60 p-5">
          <HelpfulVote slug={t.slug} lang={lang} />
        </div>
        <div className="flex flex-wrap gap-3">
          {t.learnHref && <Link href={t.learnHref} className="inline-flex h-11 items-center rounded-full border border-line px-5 text-[14px] font-semibold hover:border-brand hover:text-brand">{ui(lang, "learn")}</Link>}
          {next && <Link href={`/help/tutorials/${next.slug}${lang !== "en" ? `?lang=${lang}` : ""}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-semibold text-white hover:bg-night-3">{ui(lang, "nextUp")}: {tourText(next, lang).title} <ArrowRight className="size-4" /></Link>}
          <Link href="/support" className="inline-flex h-11 items-center rounded-full border border-line px-5 text-[14px] font-semibold hover:border-brand hover:text-brand">{ui(lang, "talk")}</Link>
        </div>
      </div>
    </div>
  );
}

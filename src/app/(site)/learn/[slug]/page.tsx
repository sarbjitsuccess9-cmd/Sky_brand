import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, Signal } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";
import { getTutorial, relatedTutorials } from "@/features/learn/queries";
import { TutorialCard } from "@/features/learn/components/TutorialCard";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTutorial((await params).slug);
  return t ? { title: t.title, description: t.summary ?? undefined } : { title: "Lesson not found" };
}

export default async function LessonPage({ params }: Props) {
  const t = await getTutorial((await params).slug);
  if (!t) notFound();
  const related = await relatedTutorials(t, 3);
  const paragraphs = (t.body ?? "").split(/\n{2,}/).filter(Boolean);

  return (
    <div className="wrap pb-16 pt-6">
      <Link href="/learn" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All lessons
      </Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_360px]">
        <article>
          <p className="eyebrow text-brand">{t.category}</p>
          <h1 className="mt-2 font-display text-[34px] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-5xl">{t.title}</h1>
          {t.summary && <p className="mt-3 max-w-2xl text-[17px] text-muted">{t.summary}</p>}
          <p className="mt-4 flex gap-5 text-[13px] text-faint">
            <span className="flex items-center gap-1.5"><Clock className="size-4" /> {t.duration_min} min</span>
            <span className="flex items-center gap-1.5 capitalize"><Signal className="size-4" /> {t.level}</span>
          </p>
          <div className="mt-6 overflow-hidden rounded-3xl bg-night">
            {t.video_url ? (
              <video className="aspect-video w-full" src={t.video_url} poster={t.thumbnail ?? undefined} controls playsInline preload="metadata" />
            ) : (
              <Img src={t.thumbnail || media.banner.education} alt="" className="aspect-video w-full" loading="eager" />
            )}
          </div>
          <div className="mt-8 max-w-2xl space-y-5 text-[17px] leading-[1.75] text-ink/85">
            {paragraphs.map((p, k) => (
              <p key={k} className={k === 0 ? "first-letter:float-left first-letter:mr-2 first-letter:font-display first-letter:text-6xl first-letter:font-extrabold first-letter:leading-[0.85] first-letter:text-brand" : ""}>
                {p}
              </p>
            ))}
          </div>
        </article>

        <aside className="space-y-4 lg:sticky lg:top-36 lg:self-start">
          <Link href="/start" className="group relative block overflow-hidden rounded-3xl bg-night p-6 text-white">
            <Img src={media.wizard.launch} alt="" className="absolute inset-0 size-full opacity-40 transition-transform duration-700 group-hover:scale-110" />
            <div className="absolute inset-0 bg-gradient-to-t from-night via-night/70 to-brand/40" />
            <div className="relative">
              <p className="eyebrow text-glow">Put it to work</p>
              <p className="mt-2 font-display text-2xl font-bold leading-tight">Turn this lesson into your business tonight.</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-glow">
                Start free for 3 months <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
          <p className="eyebrow pt-2 text-muted">Up next</p>
          {related.map((r) => (
            <TutorialCard key={r.id} t={r} />
          ))}
        </aside>
      </div>
    </div>
  );
}

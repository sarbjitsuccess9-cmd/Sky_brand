import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, GraduationCap, Users } from "lucide-react";
import { SectionHeading } from "@/components/ui/Bits";
import { media } from "@/lib/media";
import { cn } from "@/lib/utils";
import { listTutorialCategories, listTutorials } from "@/features/learn/queries";
import { TutorialCard } from "@/features/learn/components/TutorialCard";

export const metadata: Metadata = {
  title: "Education & training",
  description: "Short lessons and playbooks for founders — GST, pricing, marketplaces, import/export and funding, in plain English.",
};

export default async function LearnPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const { cat } = await searchParams;
  const [tutorials, cats] = await Promise.all([listTutorials({ category: cat }), listTutorialCategories()]);
  const total = cats.reduce((n, c) => n + Number(c.n), 0);

  return (
    <div className="space-y-12 pb-16 pt-4 lg:pt-6">
      <section className="wrap">
        <div className="relative isolate grid overflow-hidden rounded-3xl bg-night text-white lg:grid-cols-[1.1fr_1fr]">
          <video
            className="absolute inset-0 -z-20 size-full object-cover opacity-30 lg:static lg:order-2 lg:opacity-100"
            src={media.video.education.src}
            poster={media.video.education.poster}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/90 to-night/40 lg:hidden" />
          <div className="p-7 sm:p-10 lg:p-12">
            <p className="eyebrow text-glow">Education &amp; training</p>
            <h1 className="mt-3 font-display text-[40px] font-extrabold leading-[1] tracking-[-0.04em] sm:text-[54px]">
              Learn · Grow · <span className="font-serif font-normal italic text-gradient">Get certified.</span>
            </h1>
            <p className="mt-4 max-w-md text-[15px] text-white/70">
              Short, practical lessons from founders running real businesses this quarter — GST, pricing, marketplaces, export and funding, in plain English.
            </p>
            <div className="mt-7 grid max-w-md grid-cols-3 gap-3">
              {[
                [BookOpen, `${total}`, "Lessons"],
                [GraduationCap, `${cats.length}`, "Tracks"],
                [Users, "4 wk", "Live cohorts"],
              ].map(([Icon, v, l]) => {
                const I = Icon as typeof BookOpen;
                return (
                  <div key={l as string} className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                    <I className="size-5 text-glow" />
                    <p className="mt-2 font-display text-xl font-bold">{v as string}</p>
                    <p className="text-[11px] text-white/55">{l as string}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="wrap">
        <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto">
          <Link href="/learn" className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition", !cat ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
            All <span className="opacity-60">{total}</span>
          </Link>
          {cats.map((c) => (
            <Link
              key={c.category}
              href={`/learn?cat=${encodeURIComponent(c.category)}`}
              className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition", cat === c.category ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}
            >
              {c.category} <span className="opacity-60">{c.n}</span>
            </Link>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tutorials.map((t) => (
            <TutorialCard key={t.id} t={t} />
          ))}
        </div>
      </section>

      <section className="wrap">
        <SectionHeading eyebrow="Learning by doing" title="The best lesson is your own" accent="business." />
        <Link href="/start" className="group relative isolate flex min-h-[220px] items-center overflow-hidden rounded-3xl bg-brand p-7 text-white sm:p-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={media.wizard.launch} alt="" className="absolute inset-y-0 right-0 -z-10 h-full w-1/2 object-cover opacity-60 [mask-image:linear-gradient(to_right,transparent,black)]" />
          <div className="max-w-lg">
            <p className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">Start a real business while you learn — free for 3 months.</p>
            <span className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-ink transition group-hover:bg-ink group-hover:text-white">
              Open the Business Engine <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </div>
        </Link>
      </section>
    </div>
  );
}

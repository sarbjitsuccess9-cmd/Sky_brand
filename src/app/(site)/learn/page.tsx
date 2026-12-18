import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { ArrowRight, Award, BookOpen, Check, Hammer, MousePointerClick, PlayCircle, Sparkles, Target } from "lucide-react";
import { Avatar, Img } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { CountUp, Marquee } from "@/components/motion/Motion";
import { Reveal } from "@/components/motion/Reveal";
import { formatINR } from "@/lib/format";
import { getSession } from "@/lib/session";
import { academyStats, listCourses, listTracks } from "@/features/learn/queries";
import { learnMedia } from "@/features/learn/media";
import { AcademyExplorer } from "@/features/learn/components/AcademyExplorer";
import { formatMinutes } from "@/features/learn/components/CourseCard";

export const metadata: Metadata = buildMetadata({
  title: "Degrees and courses for founders: Sky Academy",
  description: "Pick a goal and learn it in short, practical lessons: start a company, GST, selling online, ads, websites, export and funding. Free and paid courses with certificates.",
  path: "/learn", kicker: "Academy",
});

const TOPICS = ["GST returns", "Trademark", "Marketplace listings", "Instagram selling", "₹500/day ads", "Domains & email", "VPS & cloud", "IEC & export", "Mudra loans", "Branding", "Invoicing", "Pricing for profit"];

export default async function LearnPage({ searchParams }: { searchParams: Promise<{ track?: string; cat?: string }> }) {
  const sp = await searchParams;
  const [tracks, courses, stats, session] = await Promise.all([listTracks(), listCourses(), academyStats(), getSession()]);
  const featured = courses.find((c) => c.is_featured && c.kind === "course") ?? courses[0];
  const explorer = courses.map((c) => ({
    slug: c.slug,
    title: c.title,
    level: c.level,
    price: c.price,
    compare_price: c.compare_price,
    outcomes: c.outcomes,
    cover: c.cover,
    lessons: c.lessons,
    minutes: c.minutes,
    instructor_name: c.instructor_name,
    instructor_photo: c.instructor_photo,
    category: c.category,
    learners: c.learners,
    track: c.track,
    kind: c.kind,
    access: c.access,
    min_plan: c.min_plan,
    members_roles: c.members_roles,
    rating_avg: c.rating_avg,
    rating_count: c.rating_count,
  }));

  return (
    <div className="space-y-14 pb-16 pt-4 lg:space-y-20 lg:pt-6">
      {/* Hero */}
      <section className="wrap">
        <div className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
          <div className="grid-lines-dark absolute inset-0 -z-10 opacity-40" />
          <div className="absolute -right-24 -top-24 -z-10 size-[420px] rounded-full bg-brand/40 blur-[120px]" />
          <div className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1.05fr_1fr] lg:p-12">
            <Reveal>
              <p className="eyebrow text-glow">Degrees &amp; Courses · Sky Academy</p>
              <h1 className="mt-3 font-display text-[40px] font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-[56px]">
                Learn the skill.
                <br />
                Build the <span className="font-serif font-normal italic text-gradient">business.</span>
              </h1>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/70">
                Pick what you want to do, see exactly what you&apos;ll learn and what it costs, then learn it in short lessons you apply the same evening.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink href="#goals" size="lg" arrow>
                  Choose my goal
                </ButtonLink>
                {session && (
                  <ButtonLink href="/learn/my" variant="glass" size="lg">
                    My courses
                  </ButtonLink>
                )}
              </div>
              <div className="mt-8 grid max-w-xl grid-cols-4 gap-2.5">
                {[
                  [BookOpen, stats.courses, "Courses"],
                  [Award, stats.degrees, "Degrees"],
                  [PlayCircle, stats.lessons, "Lessons"],
                  [Sparkles, stats.free, "Free"],
                ].map(([Icon, v, l]) => {
                  const I = Icon as typeof BookOpen;
                  return (
                    <div key={l as string} className="rounded-2xl bg-white/[0.06] p-3 ring-1 ring-white/10">
                      <I className="size-4 text-glow" />
                      <CountUp to={Number(v)} className="mt-2 block font-display text-2xl font-bold tabular-nums" />
                      <p className="text-[11px] text-white/55">{l as string}</p>
                    </div>
                  );
                })}
              </div>
            </Reveal>

            {/* Collage */}
            <div className="relative hidden h-[420px] lg:block">
              <div className="absolute right-0 top-0 h-[300px] w-[78%] overflow-hidden rounded-3xl ring-1 ring-white/10">
                <Img src={learnMedia.hero} alt="A mentor teaching at a whiteboard" className="size-full animate-pan" loading="eager" />
                <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-sale px-2.5 py-1 text-[11px] font-bold">
                  <span className="size-1.5 animate-pulse rounded-full bg-white" /> Live cohort every month
                </span>
              </div>
              <div className="absolute bottom-0 left-0 h-[210px] w-[52%] animate-float overflow-hidden rounded-3xl shadow-[0_30px_80px_-20px_rgb(0_0_0/0.7)] ring-4 ring-night">
                <video className="size-full object-cover" src="/media/video/education.mp4" poster={learnMedia.liveVideo} autoPlay muted loop playsInline preload="metadata" />
              </div>
              {featured && (
                <Link
                  href={`/learn/${featured.slug}`}
                  className="glass absolute bottom-8 right-4 w-[250px] rounded-2xl p-3.5 transition hover:-translate-y-1"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-glow">Most loved</p>
                  <p className="mt-1 line-clamp-2 font-display text-[15px] font-bold leading-snug">{featured.title}</p>
                  <p className="mt-1.5 flex items-center justify-between text-[12px] text-white/70">
                    <span>
                      {featured.lessons} lessons · {formatMinutes(featured.minutes)}
                    </span>
                    <span className="font-bold text-white">{featured.price > 0 ? formatINR(featured.price) : "Free"}</span>
                  </p>
                </Link>
              )}
            </div>
          </div>
          <div className="border-t border-white/10 py-3">
            <Marquee speed={45}>
              {TOPICS.map((t) => (
                <span key={t} className="mx-5 inline-flex items-center gap-2 text-[13px] font-semibold text-white/60">
                  <Sparkles className="size-3.5 text-glow" /> {t}
                </span>
              ))}
            </Marquee>
          </div>
        </div>
      </section>

      {/* Steps 1 + 2 */}
      <AcademyExplorer tracks={tracks} courses={explorer} initialTrack={sp.track} />

      {/* Featured course */}
      {featured && (
        <section className="wrap">
          <Reveal>
            <Link href={`/learn/${featured.slug}`} className="group grid overflow-hidden rounded-3xl bg-ink text-white lg:grid-cols-[1.1fr_1fr]">
              <div className="relative min-h-[260px] overflow-hidden">
                <Img src={featured.cover ?? learnMedia.fallbackCover} alt="" className="absolute inset-0 size-full animate-pan transition-transform duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent to-ink/90 max-lg:bg-gradient-to-t" />
                <span className="absolute left-5 top-5 rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-ink">Featured programme</span>
              </div>
              <div className="p-6 sm:p-9">
                <p className="eyebrow text-glow">{featured.category}</p>
                <h2 className="mt-2 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] sm:text-[36px]">{featured.title}</h2>
                <p className="mt-2 text-[15px] text-white/65">{featured.summary}</p>
                <p className="mt-5 text-[12px] font-semibold uppercase tracking-wider text-white/50">What you&apos;ll learn</p>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {featured.outcomes.slice(0, 6).map((o) => (
                    <li key={o} className="flex gap-2 text-[13.5px] text-white/85">
                      <Check className="mt-0.5 size-4 shrink-0 text-glow" /> {o}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <span className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold shadow-glow transition group-hover:bg-white group-hover:text-ink">
                    See the course <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                  <span className="font-display text-2xl font-bold tabular-nums">{featured.price > 0 ? formatINR(featured.price) : "Free"}</span>
                  {featured.compare_price && <span className="text-white/45 line-through tabular-nums">{formatINR(featured.compare_price)}</span>}
                  {featured.instructor_name && (
                    <span className="ml-auto flex items-center gap-2 text-[13px] text-white/70">
                      <Avatar name={featured.instructor_name} src={featured.instructor_photo} size={32} /> {featured.instructor_name}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          </Reveal>
        </section>
      )}

      {/* Step 3: how it works */}
      <section className="wrap">
        <div className="mb-5 flex items-end gap-4">
          <span className="font-display text-[56px] font-extrabold leading-[0.8] tracking-[-0.06em] text-brand/15 sm:text-[72px]">03</span>
          <div>
            <h2 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink sm:text-[32px]">Learn it, then do it</h2>
            <p className="text-[14px] text-muted">Every course follows the same simple loop.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Target, title: "Pick a goal", body: "Choose what you want to achieve — not a syllabus. We show only the courses that get you there.", img: "/media/learn/goal-start.jpg" },
            { icon: MousePointerClick, title: "Learn in 5-minute lessons", body: "Watch a short lesson on your phone, read the steps, tick it off. Your progress is saved.", img: learnMedia.liveCohort },
            { icon: Hammer, title: "Apply it the same evening", body: "Each lesson ends with a task you do in your Business Engine — so you finish with a working business.", img: "/media/learn/goal-sell.jpg" },
          ].map((s, k) => (
            <Reveal key={s.title} delay={k * 0.08}>
              <div className="group relative isolate flex h-full min-h-[240px] flex-col justify-end overflow-hidden rounded-3xl p-6 text-white">
                <Img src={s.img} alt="" className="absolute inset-0 -z-20 size-full transition-transform duration-[1.2s] group-hover:scale-110" />
                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/70 to-night/10" />
                <span className="absolute left-6 top-6 grid size-11 place-items-center rounded-2xl bg-brand shadow-glow transition-transform duration-500 group-hover:rotate-[-8deg] group-hover:scale-110">
                  <s.icon className="size-5" />
                </span>
                <p className="font-display text-xl font-bold">{s.title}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-white/70">{s.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Live cohort + Business Engine */}
      <section className="wrap grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Reveal>
          <Link href="/start" className="group relative isolate flex min-h-[260px] items-center overflow-hidden rounded-3xl bg-brand p-7 text-white sm:p-10">
            <Img src={learnMedia.liveCohort} alt="" className="absolute inset-y-0 right-0 -z-10 h-full w-3/5 object-cover opacity-70 [mask-image:linear-gradient(to_right,transparent,black)] transition-transform duration-700 group-hover:scale-105" />
            <div className="max-w-md">
              <p className="eyebrow text-white/70">Learning by doing</p>
              <p className="mt-2 font-display text-3xl font-extrabold leading-tight sm:text-4xl">The best lesson is your own business.</p>
              <span className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-ink transition group-hover:bg-ink group-hover:text-white">
                Open the Business Engine <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        </Reveal>
        <Reveal delay={0.08}>
          <Link href="/support" className="group relative isolate flex h-full min-h-[260px] flex-col justify-end overflow-hidden rounded-3xl p-7 text-white">
            <Img src={learnMedia.liveVideo} alt="" className="absolute inset-0 -z-20 size-full transition-transform duration-700 group-hover:scale-105" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/60 to-transparent" />
            <p className="eyebrow text-glow">Stuck on a lesson?</p>
            <p className="mt-2 font-display text-2xl font-bold leading-tight">Ask a real mentor on call or chat.</p>
            <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-glow">
              Talk to us <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </Reveal>
      </section>
    </div>
  );
}

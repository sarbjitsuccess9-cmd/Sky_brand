import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Award, BookOpen, Check, Clock, Globe, Signal, Star, Users } from "lucide-react";
import { Avatar, Img } from "@/components/ui/Bits";
import { getSession } from "@/lib/session";
import { accessBadge } from "@/features/learn/access-label";
import { accessState } from "@/features/learn/enroll";
import {
  degreeCourses,
  degreesOfCourse,
  getLessons,
  getMyReview,
  getCourse,
  listMyCourses,
  listReviews,
  myCertificateCode,
  relatedCourses,
} from "@/features/learn/queries";
import { learnMedia } from "@/features/learn/media";
import { CourseCard, formatMinutes } from "@/features/learn/components/CourseCard";
import { Curriculum } from "@/features/learn/components/Curriculum";
import { EnrollBox } from "@/features/learn/components/EnrollBox";
import { Reviews } from "@/features/learn/components/Reviews";
import { SampleVideo } from "@/features/learn/components/SampleVideo";
import { SupportPanel } from "@/features/learn/components/SupportPanel";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getCourse((await params).slug);
  return c ? buildMetadata({ title: `${c.title}: course on Sky Academy`, description: c.summary ?? `${c.title}, a practical course on Sky Academy for founders and sellers.`, path: `/learn/${c.slug}`, kicker: "Course" }) : { title: "Course not found", robots: { index: false } };
}

export default async function CoursePage({ params }: Props) {
  const course = await getCourse((await params).slug);
  if (!course) notFound();
  const session = await getSession();
  const { state, enrollment } = await accessState(course, session);
  const access = state.kind === "enrolled";
  const degree = course.kind === "degree";
  const [lessons, members, parents, related, reviews, mine, cert, myAll] = await Promise.all([
    getLessons(course),
    degree ? degreeCourses(course.id) : Promise.resolve([]),
    degree ? Promise.resolve([]) : degreesOfCourse(course.id),
    relatedCourses(course, 4),
    listReviews(course.id),
    session ? getMyReview(session, course.id) : null,
    session ? myCertificateCode(session, course.id) : null,
    session && degree ? listMyCourses(session) : [],
  ]);
  const done = enrollment?.done ?? [];
  const completedMembers = new Set(myAll.filter((m) => m.enrollment.status === "completed").map((m) => m.slug));
  const progress = degree
    ? members.length ? Math.round((members.filter((m) => completedMembers.has(m.slug)).length / members.length) * 100) : 0
    : lessons.length ? Math.round((lessons.filter((l) => done.includes(l.id)).length / lessons.length) * 100) : 0;
  const badge = accessBadge(course);
  const about = (course.body ?? "").split(/\n{2,}/).filter(Boolean);
  const sample = course.sample_video ?? lessons.find((l) => l.is_preview && l.video_url)?.video_url ?? null;
  const canReview = access && !!session && (done.length > 0 || enrollment?.status === "completed");

  const box = (
    <EnrollBox
      slug={course.slug}
      title={course.title}
      kind={course.kind}
      price={course.price}
      compare={course.compare_price}
      lessons={course.lessons}
      minutes={course.minutes}
      validityDays={course.validity_days}
      certificate={course.has_certificate}
      state={state}
      badgeLabel={badge.label}
      progress={progress}
      completed={enrollment?.status === "completed"}
    />
  );

  return (
    <div className="pb-16 pt-4 lg:pt-6">
      <section className="wrap">
        <div className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
          <Img src={course.cover ?? learnMedia.fallbackCover} alt="" className="absolute inset-0 -z-20 size-full animate-pan opacity-45" loading="eager" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/90 to-night/30" />
          <div className="grid items-center gap-6 p-6 sm:p-10 lg:grid-cols-[1fr_380px] lg:p-12">
            <div className="max-w-3xl">
              <Link href={course.track ? `/learn?track=${course.track}#pick-course` : "/learn"} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/70 hover:text-white">
                <ArrowLeft className="size-4" /> Degrees &amp; Courses · {course.category}
              </Link>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {degree && <span className="inline-flex items-center gap-1 rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-ink"><Award className="size-3.5" /> Degree programme</span>}
                <span className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold backdrop-blur" data-testid="access-badge">{badge.label}</span>
              </div>
              <h1 className="mt-3 font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[48px]">{course.title}</h1>
              {course.summary && <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-white/75">{course.summary}</p>}
              <div className="mt-5 flex flex-wrap gap-2 text-[12.5px] font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 capitalize backdrop-blur"><Signal className="size-3.5 text-glow" /> {course.level}</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><BookOpen className="size-3.5 text-glow" /> {course.lessons} {degree ? "courses" : "lessons"}</span>
                {course.minutes > 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><Clock className="size-3.5 text-glow" /> {formatMinutes(course.minutes)}</span>}
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><Globe className="size-3.5 text-glow" /> {course.language}</span>
                {course.has_certificate && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><Award className="size-3.5 text-glow" /> Certificate</span>}
                {course.learners > 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><Users className="size-3.5 text-glow" /> {course.learners.toLocaleString("en-IN")} learning</span>}
                {course.rating_count > 0 && (
                  <a href="#reviews" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><Star className="size-3.5 fill-gold text-gold" /> {course.rating_avg.toFixed(1)} ({course.rating_count})</a>
                )}
              </div>
              {course.instructors.length > 0 && (
                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                  {course.instructors.map((i) => (
                    <div key={i.name} className="flex items-center gap-3">
                      <Avatar name={i.name} src={i.photo} size={44} className="ring-2 ring-white/30" />
                      <div className="text-[13px] leading-tight"><p className="font-semibold">{i.name}</p>{i.title && <p className="text-white/60">{i.title}</p>}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {sample && <SampleVideo src={sample} poster={course.cover} className="aspect-video rounded-2xl shadow-[0_30px_80px_-20px_rgb(0_0_0/0.7)] ring-1 ring-white/15" />}
          </div>
        </div>
      </section>

      <div className="wrap mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-10">
          <div className="lg:hidden">{box}</div>

          {parents.length > 0 && (
            <div className="rounded-2xl bg-gold/10 p-4 text-[14px]">
              <p className="font-semibold">Part of a degree</p>
              <p className="mt-1 text-muted">This course counts towards {parents.map((p, k) => (<span key={p.slug}>{k ? ", " : ""}<Link href={`/learn/${p.slug}`} className="font-semibold text-brand hover:underline">{p.title}</Link></span>))}.</p>
            </div>
          )}

          {course.outcomes.length > 0 && (
            <section>
              <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">What you&apos;ll learn</h2>
              <ul className="mt-4 grid gap-3 rounded-3xl bg-mist p-5 sm:grid-cols-2 sm:p-6">
                {course.outcomes.map((o) => (
                  <li key={o} className="flex gap-3 text-[14.5px] leading-snug text-ink">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ok text-white"><Check className="size-3.5" /></span>
                    {o}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-3 font-display text-2xl font-bold tracking-[-0.02em]">{degree ? "Courses in this degree" : "Curriculum"}</h2>
            {degree ? (
              <ol className="space-y-3">
                {members.map((m, k) => (
                  <li key={m.slug}>
                    <Link href={`/learn/${m.slug}`} className="group flex items-center gap-4 rounded-2xl border border-line bg-white p-3 transition hover:-translate-y-0.5 hover:shadow-lift">
                      <span className="relative size-20 shrink-0 overflow-hidden rounded-xl"><Img src={m.cover ?? learnMedia.fallbackCover} alt="" className="size-full transition group-hover:scale-110" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-brand">Course {k + 1}</span>
                        <span className="block font-display text-[16px] font-bold leading-snug">{m.title}</span>
                        <span className="text-[12px] text-muted">{m.lessons} lessons · {formatMinutes(m.minutes)}</span>
                      </span>
                      {completedMembers.has(m.slug) && <span className="rounded-full bg-ok/10 px-2.5 py-1 text-[12px] font-bold text-ok">Completed</span>}
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <Curriculum slug={course.slug} lessons={lessons} access={access} done={done} />
            )}
          </section>

          {(about.length > 0 || course.audience) && (
            <section className="grid gap-6 md:grid-cols-[1fr_260px]">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">About this {degree ? "degree" : "course"}</h2>
                <div className="mt-3 space-y-4 text-[16px] leading-[1.75] text-ink/85">{about.map((p, k) => <p key={k}>{p}</p>)}</div>
              </div>
              {course.audience && (
                <div className="self-start rounded-2xl border border-line p-5">
                  <p className="eyebrow text-brand">Who it&apos;s for</p>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted">{course.audience}</p>
                </div>
              )}
            </section>
          )}

          {course.resources.length > 0 && (
            <section>
              <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">Resources &amp; downloads</h2>
              <ul className="mt-3 space-y-2">
                {course.resources.map((r) => (
                  <li key={r.url}>{access ? <a href={r.url} download className="font-semibold text-brand hover:underline">{r.title}</a> : <span className="text-muted">{r.title} — unlocks when you enrol</span>}</li>
                ))}
              </ul>
            </section>
          )}

          {course.faqs.length > 0 && (
            <section>
              <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">Frequently asked</h2>
              <div className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
                {course.faqs.map((f) => (
                  <details key={f.q} className="group p-4"><summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">{f.q}</summary><p className="mt-2 text-[14.5px] leading-relaxed text-muted">{f.a}</p></details>
                ))}
              </div>
            </section>
          )}

          <SupportPanel course={course} />
          <Reviews slug={course.slug} avg={course.rating_avg} count={course.rating_count} reviews={reviews} canReview={canReview} mine={mine} />
          {state.kind === "enrolled" && state.status === "completed" && cert && (
            <Link href={`/learn/verify/${cert}`} className="flex items-center gap-3 rounded-2xl bg-ink p-4 text-white"><Award className="size-6 text-gold" /> <span className="font-semibold">View your certificate</span></Link>
          )}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-32 -mt-36 space-y-3">
            <div className="overflow-hidden rounded-3xl ring-4 ring-white"><Img src={course.cover ?? learnMedia.fallbackCover} alt="" className="aspect-video w-full" loading="eager" /></div>
            {box}
            {cert && <Link href={`/learn/verify/${cert}`} className="flex items-center gap-2 rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-white"><Award className="size-4 text-gold" /> Your certificate</Link>}
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="wrap mt-14">
          <h2 className="mb-5 font-display text-2xl font-bold tracking-[-0.02em]">Learners also took</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{related.map((r) => <CourseCard key={r.slug} c={r} />)}</div>
        </section>
      )}
    </div>
  );
}

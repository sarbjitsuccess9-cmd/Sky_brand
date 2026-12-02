import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, Check, Clock, Signal, Users } from "lucide-react";
import { Avatar, Img } from "@/components/ui/Bits";
import { getSession } from "@/lib/session";
import { razorpayEnabled } from "@/features/orders/razorpay";
import { getCourse, getEnrollment, getLessons, hasAccess, relatedCourses } from "@/features/learn/queries";
import { learnMedia } from "@/features/learn/media";
import { CourseCard, formatMinutes } from "@/features/learn/components/CourseCard";
import { Curriculum } from "@/features/learn/components/Curriculum";
import { EnrollBox } from "@/features/learn/components/EnrollBox";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getCourse((await params).slug);
  return c ? { title: `${c.title} · Sky Academy`, description: c.summary ?? undefined } : { title: "Course not found" };
}

export default async function CoursePage({ params }: Props) {
  const course = await getCourse((await params).slug);
  if (!course) notFound();
  const session = await getSession();
  const [lessons, enrollment, related] = await Promise.all([getLessons(course), session ? getEnrollment(session, course.id) : null, relatedCourses(course, 4)]);
  const access = hasAccess(enrollment);
  const done = enrollment?.done ?? [];
  const progress = lessons.length ? Math.round((lessons.filter((l) => done.includes(l.id)).length / lessons.length) * 100) : 0;
  const about = (course.body ?? "").split(/\n{2,}/).filter(Boolean);

  return (
    <div className="pb-16 pt-4 lg:pt-6">
      {/* Hero */}
      <section className="wrap">
        <div className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
          <Img src={course.cover ?? learnMedia.fallbackCover} alt="" className="absolute inset-0 -z-20 size-full animate-pan opacity-45" loading="eager" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/90 to-night/30" />
          <div className="max-w-3xl p-6 sm:p-10 lg:p-12">
            <Link href={course.track ? `/learn?track=${course.track}#pick-course` : "/learn"} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/70 hover:text-white">
              <ArrowLeft className="size-4" /> Sky Academy · {course.category}
            </Link>
            <h1 className="mt-4 font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[48px]">{course.title}</h1>
            {course.summary && <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-white/75">{course.summary}</p>}
            <div className="mt-5 flex flex-wrap gap-2 text-[12.5px] font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 capitalize backdrop-blur">
                <Signal className="size-3.5 text-glow" /> {course.level}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur">
                <BookOpen className="size-3.5 text-glow" /> {lessons.length} lessons
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur">
                <Clock className="size-3.5 text-glow" /> {formatMinutes(course.minutes)}
              </span>
              {course.learners > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur">
                  <Users className="size-3.5 text-glow" /> {course.learners.toLocaleString("en-IN")} learning
                </span>
              )}
            </div>
            {course.instructor_name && (
              <div className="mt-6 flex items-center gap-3">
                <Avatar name={course.instructor_name} src={course.instructor_photo} size={44} className="ring-2 ring-white/30" />
                <div className="text-[13px] leading-tight">
                  <p className="font-semibold">{course.instructor_name}</p>
                  {course.instructor_title && <p className="text-white/60">{course.instructor_title}</p>}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="wrap mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-10">
          {/* Price box first on phones */}
          <div className="lg:hidden">
            <EnrollBox
              slug={course.slug}
              title={course.title}
              price={course.price}
              compare={course.compare_price}
              lessons={lessons.length}
              minutes={course.minutes}
              signedIn={Boolean(session)}
              razorpay={razorpayEnabled()}
              status={enrollment?.status ?? null}
              progress={progress}
            />
          </div>

          {course.outcomes.length > 0 && (
            <section>
              <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">What you&apos;ll learn</h2>
              <ul className="mt-4 grid gap-3 rounded-3xl bg-mist p-5 sm:grid-cols-2 sm:p-6">
                {course.outcomes.map((o) => (
                  <li key={o} className="flex gap-3 text-[14.5px] leading-snug text-ink">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ok text-white">
                      <Check className="size-3.5" />
                    </span>
                    {o}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-1 font-display text-2xl font-bold tracking-[-0.02em]">Curriculum</h2>
            <Curriculum slug={course.slug} lessons={lessons} access={access} done={done} />
          </section>

          {(about.length > 0 || course.audience) && (
            <section className="grid gap-6 md:grid-cols-[1fr_260px]">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">About this course</h2>
                <div className="mt-3 space-y-4 text-[16px] leading-[1.75] text-ink/85">
                  {about.map((p, k) => (
                    <p key={k}>{p}</p>
                  ))}
                </div>
              </div>
              {course.audience && (
                <div className="self-start rounded-2xl border border-line p-5">
                  <p className="eyebrow text-brand">Who it&apos;s for</p>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted">{course.audience}</p>
                </div>
              )}
            </section>
          )}

          {course.instructor_name && (
            <section className="flex flex-col gap-5 rounded-3xl bg-ink p-6 text-white sm:flex-row sm:items-center">
              <Img src={course.instructor_photo ?? learnMedia.meeting} alt={course.instructor_name} className="size-28 shrink-0 rounded-2xl object-top" />
              <div>
                <p className="eyebrow text-glow">Your instructor</p>
                <p className="mt-1 font-display text-2xl font-bold">{course.instructor_name}</p>
                {course.instructor_title && <p className="text-[14px] text-white/65">{course.instructor_title}</p>}
                <p className="mt-2 text-[14px] text-white/75">Questions during the course? Ask in the lesson — answers come from people who do this work every day.</p>
              </div>
            </section>
          )}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-32 -mt-36">
            <div className="mb-3 overflow-hidden rounded-3xl ring-4 ring-white">
              <Img src={course.cover ?? learnMedia.fallbackCover} alt="" className="aspect-video w-full" loading="eager" />
            </div>
            <EnrollBox
              slug={course.slug}
              title={course.title}
              price={course.price}
              compare={course.compare_price}
              lessons={lessons.length}
              minutes={course.minutes}
              signedIn={Boolean(session)}
              razorpay={razorpayEnabled()}
              status={enrollment?.status ?? null}
              progress={progress}
            />
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="wrap mt-14">
          <h2 className="mb-5 font-display text-2xl font-bold tracking-[-0.02em]">Learners also took</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((r) => (
              <CourseCard key={r.slug} c={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

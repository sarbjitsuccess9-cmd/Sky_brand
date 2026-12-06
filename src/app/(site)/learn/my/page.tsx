import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, BookOpen, Clock, GraduationCap, PhoneCall, PlayCircle } from "lucide-react";
import { EmptyState, Img } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { formatDate } from "@/lib/format";
import { getSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listMyCourses } from "@/features/learn/queries";
import { learnMedia } from "@/features/learn/media";
import { formatMinutes } from "@/features/learn/components/CourseCard";

export const metadata: Metadata = { title: "My courses · Sky Academy", robots: { index: false } };

const status0 = (c: { enrollment: { status: string } }) => c.enrollment.status;

export default async function MyCoursesPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Flearn%2Fmy");
  const mine = await listMyCourses(session);
  const active = mine.filter((c) => c.enrollment.status === "enrolled");
  const completed = mine.filter((c) => c.enrollment.status === "completed");
  const pending = mine.filter((c) => c.enrollment.status === "pending_payment");
  const minutesLearned = mine.reduce((n, c) => n + Math.round((c.minutes * Math.min(c.enrollment.done, c.lessons)) / Math.max(c.lessons, 1)), 0);

  return (
    <div className="wrap space-y-8 pb-16 pt-4 lg:pt-6">
      <div className="relative isolate overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-10">
        <Img src={learnMedia.liveCohort} alt="" className="absolute inset-y-0 right-0 -z-10 h-full w-1/2 opacity-50 [mask-image:linear-gradient(to_right,transparent,black)]" />
        <p className="eyebrow text-glow">Sky Academy</p>
        <h1 className="mt-2 font-display text-[34px] font-extrabold tracking-[-0.035em] sm:text-5xl">
          My <span className="font-serif font-normal italic text-gradient">courses</span>
        </h1>
        <p className="mt-2 text-white/65">Hi {session.name.split(" ")[0] || "there"} — pick up right where you left off.</p>
        <div className="mt-6 grid max-w-xl grid-cols-3 gap-2.5">
          {[
            [PlayCircle, active.length, "In progress"],
            [Award, completed.length, "Completed"],
            [Clock, formatMinutes(minutesLearned), "Learned"],
          ].map(([Icon, v, l]) => {
            const I = Icon as typeof PlayCircle;
            return (
              <div key={l as string} className="rounded-2xl bg-white/[0.06] p-3 ring-1 ring-white/10">
                <I className="size-4 text-glow" />
                <p className="mt-2 font-display text-2xl font-bold tabular-nums">{v as string}</p>
                <p className="text-[11px] text-white/55">{l as string}</p>
              </div>
            );
          })}
        </div>
      </div>

      {mine.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="size-5" />}
          title="No courses yet"
          body="Pick a goal and start with a free course — it takes five minutes."
          action={
            <ButtonLink href="/learn#goals" arrow>
              Find a course
            </ButtonLink>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[...active, ...pending, ...completed].map((c) => {
            const pct = status0(c) === "completed" ? 100 : Math.min(100, Math.round((c.enrollment.done / Math.max(c.lessons, 1)) * 100));
            const status = c.enrollment.status;
            return (
              <div key={c.slug} className="group flex overflow-hidden rounded-2xl border border-line bg-white transition hover:-translate-y-0.5 hover:shadow-lift">
                <Link href={`/learn/${c.slug}`} className="relative w-32 shrink-0 overflow-hidden sm:w-40">
                  <Img src={c.cover ?? learnMedia.fallbackCover} alt="" className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-110" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col p-4">
                  <span
                    className={cn(
                      "self-start rounded-full px-2 py-0.5 text-[11px] font-bold",
                      status === "completed" ? "bg-ok/10 text-ok" : status === "pending_payment" ? "bg-gold/15 text-[#9a6400]" : "bg-brand-50 text-brand",
                    )}
                  >
                    {status === "completed" ? "Completed" : status === "pending_payment" ? "Awaiting payment" : "In progress"}
                  </span>
                  <Link href={`/learn/${c.slug}`} className="mt-1.5 line-clamp-2 font-display text-[16px] font-bold leading-snug text-ink hover:text-brand">
                    {c.title}
                  </Link>
                  <p className="mt-1 flex items-center gap-3 text-[12px] text-faint">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="size-3.5" /> {c.lessons} {c.kind === "degree" ? "courses" : "lessons"}
                    </span>
                    <span>Since {formatDate(c.enrollment.created_at)}</span>
                  </p>
                  {status === "pending_payment" ? (
                    <p className="mt-auto flex items-center gap-1.5 pt-3 text-[12.5px] text-muted">
                      <PhoneCall className="size-3.5 text-brand" /> Our team will call you to complete enrolment.
                    </p>
                  ) : (
                    <div className="mt-auto pt-3">
                      <div className="mb-1 flex justify-between text-[11px] font-semibold text-muted">
                        <span>
                          {Math.min(c.enrollment.done, c.lessons)}/{c.lessons} lessons
                        </span>
                        <span className="tabular-nums text-brand">{pct}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-mist">
                        <div className="h-full rounded-full bg-gradient-to-r from-brand to-glow" style={{ width: `${pct}%` }} />
                      </div>
                      <Link href={`/learn/${c.slug}/play`} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand hover:underline">
                        <PlayCircle className="size-4" /> {status === "completed" ? "Watch again" : pct > 0 ? "Continue" : "Start"}
                      </Link>
                      {c.enrollment.cert && (
                        <Link href={`/learn/verify/${c.enrollment.cert}`} className="ml-4 mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink hover:underline">
                          <Award className="size-4 text-gold" /> Certificate
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

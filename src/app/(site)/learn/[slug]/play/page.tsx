import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Lock, PartyPopper, PlayCircle, Rocket } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { getSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { markLessonDoneAction } from "@/features/learn/actions";
import { getCourse, getEnrollment, getLessons, hasAccess } from "@/features/learn/queries";
import { learnMedia } from "@/features/learn/media";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ l?: string; done?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getCourse((await params).slug);
  return { title: c ? `Learning: ${c.title}` : "Lesson", robots: { index: false } };
}

/** Lesson player. Enrolled users see every lesson and save progress; everyone else can watch preview lessons. */
export default async function PlayPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const course = await getCourse(slug);
  if (!course) notFound();
  const session = await getSession();
  const [lessons, enrollment] = await Promise.all([getLessons(course), session ? getEnrollment(session, course.id) : null]);
  const access = hasAccess(enrollment);
  const done = new Set(enrollment?.done ?? []);
  const canOpen = (id: number) => access || Boolean(lessons.find((l) => l.id === id)?.is_preview);

  const requested = sp.l !== undefined ? Number(sp.l) : NaN;
  const picked =
    lessons.find((l) => l.id === requested) ?? (access ? lessons.find((l) => !done.has(l.id)) : undefined) ?? lessons.find((l) => canOpen(l.id));
  if (!picked || !canOpen(picked.id)) {
    if (!session) redirect(`/login?next=${encodeURIComponent(`/learn/${slug}/play${sp.l ? `?l=${sp.l}` : ""}`)}`);
    redirect(`/learn/${slug}`);
  }
  const current = picked;

  const idx = lessons.findIndex((l) => l.id === current.id);
  const next = lessons[idx + 1];
  const prev = lessons[idx - 1];
  const doneCount = lessons.filter((l) => done.has(l.id)).length;
  const pct = lessons.length ? Math.round((doneCount / lessons.length) * 100) : 0;
  const finished = enrollment?.status === "completed";
  const paragraphs = (current.body ?? "").split(/\n{2,}/).filter(Boolean);

  return (
    <div className="wrap pb-16 pt-4 lg:pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/learn/${slug}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> {course.title}
        </Link>
        {session && (
          <Link href="/learn/my" className="text-sm font-semibold text-brand hover:underline">
            My courses
          </Link>
        )}
      </div>

      {sp.done === "1" && finished && (
        <div className="relative isolate mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-brand via-brand-700 to-night p-6 text-white sm:p-8">
          <div className="absolute -right-10 -top-10 -z-10 size-60 rounded-full bg-glow/40 blur-3xl" />
          <PartyPopper className="size-9 text-gold" />
          <p className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em]">Course complete. Well done!</p>
          <p className="mt-1 max-w-xl text-white/75">You finished every lesson of {course.title}. Now put it to work — the fastest way to remember is to use it this week.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <ButtonLink href="/start" variant="light" arrow>
              Apply it in my business
            </ButtonLink>
            <ButtonLink href="/learn" variant="glass">
              Pick my next course
            </ButtonLink>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <article className="min-w-0">
          <div className="overflow-hidden rounded-3xl bg-night">
            {current.video_url ? (
              <video key={current.id} className="aspect-video w-full" src={current.video_url} poster={course.cover ?? undefined} controls playsInline preload="metadata" />
            ) : (
              <div className="relative aspect-video">
                <Img src={course.cover ?? learnMedia.fallbackCover} alt="" className="absolute inset-0 size-full opacity-60" loading="eager" />
                <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
                <p className="absolute bottom-5 left-5 right-5 font-display text-2xl font-bold text-white sm:text-3xl">{current.title}</p>
              </div>
            )}
          </div>

          <p className="eyebrow mt-6 text-brand">
            Lesson {idx + 1} of {lessons.length} · {current.duration_min} min
          </p>
          <h1 className="mt-1.5 font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">{current.title}</h1>
          {current.summary && <p className="mt-2 text-[17px] text-muted">{current.summary}</p>}
          <div className="mt-5 max-w-2xl space-y-4 text-[16.5px] leading-[1.75] text-ink/85">
            {paragraphs.map((p, k) => (
              <p key={k}>{p}</p>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-mist p-4">
            <Rocket className="size-5 shrink-0 text-brand" />
            <p className="min-w-0 flex-1 text-[14px] text-ink">
              <span className="font-semibold">Do it now:</span> open your Business Engine and apply this lesson before you move on.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {prev && canOpen(prev.id) && (
              <ButtonLink href={`/learn/${slug}/play?l=${prev.id}`} variant="outline">
                <ArrowLeft className="size-4" /> Previous
              </ButtonLink>
            )}
            {access ? (
              done.has(current.id) ? (
                <>
                  <span className="inline-flex h-11 items-center gap-2 rounded-full bg-ok/10 px-5 text-sm font-semibold text-ok">
                    <CheckCircle2 className="size-4" /> Done
                  </span>
                  {next && (
                    <ButtonLink href={`/learn/${slug}/play?l=${next.id}`} arrow>
                      Next lesson
                    </ButtonLink>
                  )}
                </>
              ) : (
                <form action={markLessonDoneAction}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="lesson" value={current.id} />
                  {next && <input type="hidden" name="next" value={next.id} />}
                  <Button type="submit" arrow>
                    {next ? "Mark as done & next lesson" : "Mark as done & finish"}
                  </Button>
                </form>
              )
            ) : (
              <ButtonLink href={`/learn/${slug}`} arrow>
                Enrol to unlock all {lessons.length} lessons
              </ButtonLink>
            )}
          </div>
        </article>

        <aside className="lg:sticky lg:top-32 lg:self-start">
          <div className="rounded-3xl border border-line bg-white p-5">
            <p className="font-display text-[17px] font-bold leading-snug">{course.title}</p>
            {access ? (
              <>
                <div className="mb-1.5 mt-4 flex justify-between text-[12px] font-semibold">
                  <span>
                    {doneCount} of {lessons.length} done
                  </span>
                  <span className="tabular-nums text-brand">{pct}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-mist">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand to-glow" style={{ width: `${pct}%` }} />
                </div>
              </>
            ) : (
              <p className="mt-2 text-[13px] text-muted">You&apos;re watching a free preview.</p>
            )}
            <ol className="mt-4 space-y-1">
              {lessons.map((l, k) => {
                const open = canOpen(l.id);
                const isCurrent = l.id === current.id;
                const Icon = done.has(l.id) ? CheckCircle2 : isCurrent ? PlayCircle : open ? Circle : Lock;
                const inner = (
                  <>
                    <Icon className={cn("size-4 shrink-0", done.has(l.id) ? "text-ok" : isCurrent ? "text-brand" : "text-faint")} />
                    <span className="min-w-0 flex-1 truncate">
                      {k + 1}. {l.title}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-faint">{l.duration_min}m</span>
                  </>
                );
                const cls = cn("flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px]", isCurrent ? "bg-brand-50 font-semibold text-ink" : open ? "text-ink hover:bg-mist" : "text-faint");
                return (
                  <li key={l.id}>
                    {open ? (
                      <Link href={`/learn/${slug}/play?l=${l.id}`} className={cls} aria-current={isCurrent ? "step" : undefined}>
                        {inner}
                      </Link>
                    ) : (
                      <span className={cls}>{inner}</span>
                    )}
                  </li>
                );
              })}
            </ol>
            {!access && (
              <Link href={`/learn/${slug}`} className="mt-4 flex items-center justify-between rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-white">
                See price & enrol <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

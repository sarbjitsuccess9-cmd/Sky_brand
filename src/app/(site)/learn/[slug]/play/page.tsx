import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Award, CheckCircle2, Circle, ClipboardList, Lock, PartyPopper, PlayCircle } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Img } from "@/components/ui/Bits";
import { getSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { accessState } from "@/features/learn/enroll";
import { degreeCourses, getCourse, getLessons, getNote, listLessonStates, listMyCourses, listQuestions, myCertificateCode } from "@/features/learn/queries";
import { lockReason, type RuleLesson } from "@/features/learn/rules";
import { learnMedia } from "@/features/learn/media";
import { LessonPlayer, type PlayerLesson } from "@/features/learn/components/LessonPlayer";
import { QnA } from "@/features/learn/components/QnA";
import { SupportPanel } from "@/features/learn/components/SupportPanel";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ l?: string; done?: string; auto?: string; err?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getCourse((await params).slug);
  return { title: c ? `Learning: ${c.title}` : "Lesson", robots: { index: false } };
}

/** Lesson player page. Enrolled learners get every unlocked lesson with saved progress; everyone else can watch the free-preview lessons. */
export default async function PlayPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const course = await getCourse(slug);
  if (!course) notFound();
  const session = await getSession();
  const { state, enrollment } = await accessState(course, session);
  const access = state.kind === "enrolled" && !!enrollment;

  // A degree has no lessons of its own: continue with its next unfinished course.
  if (course.kind === "degree") {
    if (!access || !session) redirect(`/learn/${slug}`);
    const mine = await listMyCourses(session);
    const doneSet = new Set(mine.filter((m) => m.enrollment.status === "completed").map((m) => m.slug));
    const next = (await degreeCourses(course.id)).find((m) => !doneSet.has(m.slug));
    redirect(next ? `/learn/${next.slug}/play` : `/learn/${slug}`);
  }

  const lessons = await getLessons(course);
  const done = new Set(enrollment?.done ?? []);
  const rule: RuleLesson[] = lessons.map((l) => ({ id: l.id, sort_order: l.sort_order, kind: l.kind, video_url: l.video_url, duration_sec: l.duration_sec, require_full_watch: l.require_full_watch, drip_days: l.drip_days }));
  const lockOf = (id: number) => (access ? lockReason(course, rule.find((r) => r.id === id)!, rule, done, enrollment!.created_ms, Date.now()) : null);
  const canOpen = (id: number) => (access ? true : !!lessons.find((l) => l.id === id)?.is_preview);

  const requested = sp.l !== undefined ? Number(sp.l) : NaN;
  const picked =
    lessons.find((l) => l.id === requested) ??
    (access ? lessons.find((l) => !done.has(l.id) && !lockOf(l.id)) : undefined) ??
    lessons.find((l) => canOpen(l.id));
  if (!picked || !canOpen(picked.id)) {
    if (!session) redirect(`/login?next=${encodeURIComponent(`/learn/${slug}/play${sp.l ? `?l=${sp.l}` : ""}`)}`);
    redirect(`/learn/${slug}`);
  }
  const current = picked;
  const locked = lockOf(current.id);
  const idx = lessons.findIndex((l) => l.id === current.id);
  const next = lessons[idx + 1];
  const prev = lessons[idx - 1];
  const doneCount = lessons.filter((l) => done.has(l.id)).length;
  const pct = lessons.length ? Math.round((doneCount / lessons.length) * 100) : 0;

  const states = access ? await listLessonStates(enrollment!.id) : [];
  const st = states.find((s) => s.lesson_id === current.id);
  const [note, questions, cert] = await Promise.all([
    access && !locked ? getNote(enrollment!.id, current.id) : "",
    course.channels.forum ? listQuestions(course.id) : [],
    sp.done === "1" && session ? myCertificateCode(session, course.id) : null,
  ]);

  const pl: PlayerLesson = {
    id: current.id,
    kind: current.kind,
    title: current.title,
    summary: current.summary,
    video_url: current.video_url,
    embed_url: current.embed_url,
    poster: current.poster,
    duration_sec: current.duration_sec,
    chapters: current.chapters,
    require_full_watch: current.require_full_watch,
    transcript: current.transcript,
    takeaways: current.takeaways,
    body: current.body,
    quiz: current.quiz.map((q) => ({ q: q.q, options: q.options })), // never send the answers to the browser
    assignment_prompt: current.assignment_prompt,
  };

  return (
    <div className="wrap pb-16 pt-4 lg:pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/learn/${slug}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" /> {course.title}</Link>
        {session && <Link href="/learn/my" className="text-sm font-semibold text-brand hover:underline">My courses</Link>}
      </div>

      {sp.done === "1" && (
        <div className="relative isolate mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-brand via-brand-700 to-night p-6 text-white sm:p-8" data-testid="done-banner">
          <div className="absolute -right-10 -top-10 -z-10 size-60 rounded-full bg-glow/40 blur-3xl" />
          <PartyPopper className="size-9 text-gold" />
          <p className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em]">Course complete. Well done!</p>
          <p className="mt-1 max-w-xl text-white/75">You finished every lesson of {course.title}. Now put it to work — the fastest way to remember is to use it this week.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {cert && <ButtonLink href={`/learn/verify/${cert}`} variant="light" data-testid="cert-link"><Award className="size-4" /> View my certificate</ButtonLink>}
            <ButtonLink href="/start" variant="glass" arrow>Apply it in my business</ButtonLink>
            <ButtonLink href="/learn" variant="glass">Pick my next course</ButtonLink>
          </div>
        </div>
      )}
      {sp.err && <p className="mb-4 rounded-2xl bg-sale/10 px-4 py-3 text-[14px] text-sale">{sp.err}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <article className="min-w-0">
          <p className="eyebrow mb-3 text-brand">Lesson {idx + 1} of {lessons.length} · {current.duration_min} min{current.kind !== "video" ? ` · ${current.kind}` : ""}</p>
          {locked ? (
            <div className="relative overflow-hidden rounded-3xl bg-night p-8 text-white">
              <Img src={course.cover ?? learnMedia.fallbackCover} alt="" className="absolute inset-0 size-full opacity-30" />
              <div className="relative"><Lock className="size-8 text-glow" /><p className="mt-3 font-display text-2xl font-bold">{current.title}</p><p className="mt-1 text-white/70">{locked}. Come back then — or finish the earlier lessons.</p></div>
            </div>
          ) : (
            <LessonPlayer
              key={current.id}
              slug={slug}
              lesson={pl}
              cover={course.cover}
              passMark={course.pass_mark}
              canSave={access}
              autoplay={sp.auto === "1"}
              nextHref={next && (access ? !lockOf(next.id) : canOpen(next.id)) ? `/learn/${slug}/play?l=${next.id}&auto=1` : null}
              initial={{
                position: st?.position_sec ?? 0,
                segments: st?.segments ?? "",
                watchedSec: st?.watched_sec ?? 0,
                quizScore: st?.quiz_score ?? null,
                answer: st?.answer ?? "",
                note,
                done: done.has(current.id),
              }}
            />
          )}
          {prev && canOpen(prev.id) && (
            <Link href={`/learn/${slug}/play?l=${prev.id}`} className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" /> Previous: {prev.title}</Link>
          )}
          {access && course.channels.forum && <QnA slug={slug} lessonId={current.id} questions={questions} />}
        </article>

        <aside className="space-y-4 lg:sticky lg:top-32 lg:self-start">
          <div className="rounded-3xl border border-line bg-white p-5">
            <p className="font-display text-[17px] font-bold leading-snug">{course.title}</p>
            {access ? (
              <>
                <div className="mb-1.5 mt-4 flex justify-between text-[12px] font-semibold"><span>{doneCount} of {lessons.length} done</span><span className="tabular-nums text-brand">{pct}%</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-gradient-to-r from-brand to-glow" style={{ width: `${pct}%` }} /></div>
              </>
            ) : (
              <p className="mt-2 text-[13px] text-muted">You&apos;re watching a free preview.</p>
            )}
            <ol className="mt-4 space-y-1">
              {lessons.map((l, k) => {
                const lk = access ? lockOf(l.id) : null;
                const open = canOpen(l.id) && !lk;
                const isCurrent = l.id === current.id;
                const Icon = done.has(l.id) ? CheckCircle2 : isCurrent ? PlayCircle : l.kind === "quiz" || l.kind === "assignment" ? ClipboardList : open ? Circle : Lock;
                const inner = (
                  <>
                    <Icon className={cn("size-4 shrink-0", done.has(l.id) ? "text-ok" : isCurrent ? "text-brand" : "text-faint")} />
                    <span className="min-w-0 flex-1 truncate">{k + 1}. {l.title}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-faint">{lk ? "Locked" : `${l.duration_min}m`}</span>
                  </>
                );
                const cls = cn("flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px]", isCurrent ? "bg-brand-50 font-semibold text-ink" : open ? "text-ink hover:bg-mist" : "text-faint");
                return (
                  <li key={l.id} title={lk ?? undefined}>
                    {canOpen(l.id) ? <Link href={`/learn/${slug}/play?l=${l.id}`} className={cls} aria-current={isCurrent ? "step" : undefined}>{inner}</Link> : <span className={cls}>{inner}</span>}
                  </li>
                );
              })}
            </ol>
            {!access && <Link href={`/learn/${slug}`} className="mt-4 flex items-center justify-between rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-white">See price &amp; enrol <ArrowRight className="size-4" /></Link>}
          </div>
          <SupportPanel course={course} compact />
        </aside>
      </div>
    </div>
  );
}

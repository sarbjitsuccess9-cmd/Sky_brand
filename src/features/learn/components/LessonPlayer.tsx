"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, ClipboardList, FileText, Lightbulb, ListVideo, Loader2, Lock, NotebookPen, Play, Volume2, VolumeX } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { completeLessonAction, reportWatchAction, saveNoteAction, submitAssignmentAction, submitQuizAction } from "../actions";
import { WATCH_THRESHOLD, completionBlocker, mergeRanges, parseSegments, type RuleLesson } from "../rules";

export type PlayerLesson = {
  id: number;
  kind: "video" | "reading" | "quiz" | "assignment";
  title: string;
  summary: string | null;
  video_url: string | null;
  embed_url: string | null;
  poster: string | null;
  duration_sec: number | null;
  chapters: { t: number; title: string }[];
  require_full_watch: boolean;
  transcript: string | null;
  takeaways: string[];
  body: string | null;
  quiz: { q: string; options: string[] }[];
  assignment_prompt: string | null;
};
export type PlayerInitial = { position: number; segments: string; watchedSec: number; quizScore: number | null; answer: string; note: string; done: boolean };

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * Lesson player: real <video> with resume, speed, chapters, verified watch tracking, quiz / assignment steps,
 * notes, transcript and key takeaways. `canSave` is false for free-preview viewers (nothing is stored).
 */
export function LessonPlayer({
  slug,
  lesson,
  cover,
  passMark,
  canSave,
  initial,
  nextHref,
  autoplay,
  lockedMessage,
}: {
  slug: string;
  lesson: PlayerLesson;
  cover: string | null;
  passMark: number;
  canSave: boolean;
  initial: PlayerInitial;
  nextHref: string | null;
  autoplay: boolean;
  lockedMessage?: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const video = useRef<HTMLVideoElement>(null);
  const ranges = useRef<[number, number][]>(parseSegments(initial.segments));
  const last = useRef<number | null>(null);
  const sentAt = useRef(0);
  const [duration, setDuration] = useState<number | null>(lesson.duration_sec);
  const [watchedSec, setWatchedSec] = useState(initial.watchedSec);
  const [localSec, setLocalSec] = useState(0);
  const [rate, setRate] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(initial.done);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(true);
  const [muted, setMuted] = useState(false);
  const [quizScore, setQuizScore] = useState<number | null>(initial.quizScore);
  const [picked, setPicked] = useState<number[]>([]);
  const [answer, setAnswer] = useState(initial.answer);
  const [answerSaved, setAnswerSaved] = useState(initial.answer.trim().length >= 10);
  const [note, setNote] = useState(initial.note);
  const [noteState, setNoteState] = useState<"idle" | "saving" | "saved">("idle");
  const [resumed, setResumed] = useState(false);

  useEffect(() => {
    try {
      setAuto(localStorage.getItem("sky-learn-auto") !== "0");
    } catch {}
  }, []);

  const rule: RuleLesson = useMemo(
    () => ({ id: lesson.id, sort_order: 0, kind: lesson.kind, video_url: lesson.video_url, duration_sec: duration, require_full_watch: lesson.require_full_watch, drip_days: 0 }),
    [lesson, duration],
  );
  const blocker = canSave && !lockedMessage ? completionBlocker({ sequential: false, pass_mark: passMark }, rule, { watched_sec: watchedSec, quiz_score: quizScore, answer: answerSaved ? answer : null }) : null;
  const pct = duration ? Math.min(100, Math.round((Math.max(watchedSec, 0) / duration) * 100)) : 0;
  const localPct = duration ? Math.min(100, Math.round(((localSec || 0) / duration) * 100)) : 0;
  const shownPct = Math.max(pct, canSave ? 0 : localPct);

  /** Send what was played to the server; it answers with the verified amount. */
  const flush = useCallback(async () => {
    const v = video.current;
    if (!canSave || !lesson.video_url || !v) return null;
    const r = await reportWatchAction({ slug, lessonId: lesson.id, position: v.currentTime || 0, duration: Number.isFinite(v.duration) ? v.duration : 0, ranges: ranges.current.slice(-300) });
    if (r.ok) {
      if (r.watchedSec != null) setWatchedSec(r.watchedSec);
      if (r.duration) setDuration(r.duration);
    }
    return r;
  }, [canSave, lesson.id, lesson.video_url, slug]);

  const onTime = () => {
    const v = video.current;
    if (!v) return;
    const cur = v.currentTime;
    if (last.current != null && !v.paused && !v.seeking && cur > last.current && cur - last.current < 1.5 * v.playbackRate + 0.5) {
      ranges.current = mergeRanges([...ranges.current, [last.current, cur]]);
      setLocalSec(ranges.current.reduce((n, [a, b]) => n + (b - a), 0));
    }
    last.current = cur;
    if (canSave && Date.now() - sentAt.current > 6000 && !v.paused) {
      sentAt.current = Date.now();
      void flush();
    }
  };

  const finish = useCallback(
    async (andNext: boolean) => {
      setBusy(true);
      await flush();
      const r = await completeLessonAction({ slug, lessonId: lesson.id });
      setBusy(false);
      if (!r.ok) {
        toast({ kind: "error", title: "Not quite yet", body: r.error });
        return false;
      }
      setDone(true);
      if (r.finished) {
        toast({ kind: "success", title: "Course complete!", body: r.certCode ? "Your certificate is ready." : "Well done." });
        router.push(`/learn/${slug}/play?done=1`);
      } else if (andNext && nextHref) router.push(nextHref);
      else router.refresh();
      return true;
    },
    [flush, lesson.id, nextHref, router, slug, toast],
  );

  const onEnded = async () => {
    setPlaying(false);
    await flush();
    if (canSave && auto && !done) {
      // Only advance on its own when the rule is met; otherwise the learner sees what is missing.
      const r = await reportWatchAction({ slug, lessonId: lesson.id, position: video.current?.currentTime ?? 0, duration: video.current?.duration || 0, ranges: ranges.current.slice(-300) });
      const ok = r.ok && completionBlocker({ sequential: false, pass_mark: passMark }, { ...rule, duration_sec: r.duration ?? duration }, { watched_sec: r.watchedSec ?? 0, quiz_score: quizScore, answer: null }) === null;
      if (ok) await finish(true);
    } else if (done && auto && nextHref) router.push(nextHref);
  };

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const start = initial.position;
    const onMeta = () => {
      if (Number.isFinite(v.duration) && !lesson.duration_sec) setDuration(Math.round(v.duration));
      if (start > 3 && start < v.duration - 3 && !initial.done) {
        v.currentTime = start;
        last.current = start;
        setResumed(true);
      }
      if (autoplay) v.play().catch(() => {});
    };
    if (v.readyState >= 1) onMeta();
    else v.addEventListener("loadedmetadata", onMeta, { once: true });
    const id = window.setInterval(() => {
      if (!v.paused) void flush();
    }, 15000);
    return () => {
      window.clearInterval(id);
      void flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  // Notes autosave
  const noteTimer = useRef<number | undefined>(undefined);
  const onNote = (v: string) => {
    setNote(v);
    setNoteState("saving");
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(async () => {
      await saveNoteAction({ slug, lessonId: lesson.id, body: v });
      setNoteState("saved");
    }, 900);
  };

  const setSpeed = (r: number) => {
    setRate(r);
    if (video.current) video.current.playbackRate = r;
  };
  const seek = (t: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = t;
    last.current = t;
    void v.play().catch(() => {});
  };

  const submitQuiz = async () => {
    setBusy(true);
    const r = await submitQuizAction({ slug, lessonId: lesson.id, answers: picked });
    setBusy(false);
    if (!r.ok) return toast({ kind: "error", title: r.error ?? "Couldn't check your answers" });
    setQuizScore((s) => Math.max(s ?? 0, r.score ?? 0));
    toast({ kind: r.passed ? "success" : "info", title: r.passed ? `Passed — ${r.score}%` : `You scored ${r.score}%`, body: r.passed ? "You can complete this lesson now." : `You need ${r.passMark}% to pass. Try again.` });
  };
  const submitAnswer = async () => {
    setBusy(true);
    const r = await submitAssignmentAction({ slug, lessonId: lesson.id, answer });
    setBusy(false);
    if (!r.ok) return toast({ kind: "error", title: r.error ?? "Couldn't save your answer" });
    setAnswerSaved(true);
    toast({ kind: "success", title: "Answer saved" });
  };

  const paragraphs = (lesson.body ?? "").split(/\n{2,}/).filter(Boolean);

  return (
    <div>
      {/* Media */}
      {(lesson.kind === "video" || lesson.video_url || lesson.embed_url) && (
        <div className="overflow-hidden rounded-3xl bg-night">
          {lesson.video_url ? (
            <div className="relative">
              <video
                key={lesson.id}
                ref={video}
                data-testid="lesson-video"
                className="aspect-video w-full bg-black"
                src={lesson.video_url}
                poster={lesson.poster ?? cover ?? undefined}
                controls
                controlsList="nodownload"
                playsInline
                preload="metadata"
                muted={muted}
                onPlay={() => {
                  setPlaying(true);
                  last.current = video.current?.currentTime ?? null;
                }}
                onPause={() => {
                  setPlaying(false);
                  void flush();
                }}
                onSeeking={() => (last.current = null)}
                onSeeked={() => (last.current = video.current?.currentTime ?? null)}
                onTimeUpdate={onTime}
                onEnded={onEnded}
                onRateChange={() => video.current && setRate(video.current.playbackRate)}
              />
              {resumed && !playing && <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-night/70 px-3 py-1 text-[12px] font-semibold text-white backdrop-blur">Resumed at {mmss(initial.position)}</span>}
            </div>
          ) : lesson.embed_url ? (
            <iframe className="aspect-video w-full" src={lesson.embed_url} title={lesson.title} allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          ) : (
            <div className="grid aspect-video place-items-center text-white/60">Video coming soon</div>
          )}
        </div>
      )}

      {/* Player tools */}
      {lesson.video_url && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
            <span className="mr-1 text-[12px] font-semibold text-muted">Speed</span>
            {SPEEDS.map((r) => (
              <button key={r} type="button" onClick={() => setSpeed(r)} aria-pressed={rate === r} className={cn("h-8 rounded-full px-2.5 text-[12px] font-semibold tabular-nums transition", rate === r ? "bg-ink text-white" : "bg-mist text-muted hover:text-ink")}>
                {r}×
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setMuted((m) => !m)} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-mist px-3 text-[12px] font-semibold text-muted hover:text-ink">
            {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />} {muted ? "Unmute" : "Mute"}
          </button>
          {nextHref && (
            <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-muted">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => {
                  setAuto(e.target.checked);
                  try {
                    localStorage.setItem("sky-learn-auto", e.target.checked ? "1" : "0");
                  } catch {}
                }}
                className="size-4 accent-brand"
              />
              Autoplay next lesson
            </label>
          )}
        </div>
      )}

      {/* Watch progress */}
      {canSave && lesson.video_url && (
        <div className="mt-3" data-testid="watch-progress">
          <div className="mb-1 flex justify-between text-[12px] font-semibold">
            <span className="text-muted">{lesson.require_full_watch ? `Watch the whole video to complete (${WATCH_THRESHOLD}% needed)` : "Watched"}</span>
            <span className={cn("tabular-nums", pct >= WATCH_THRESHOLD ? "text-ok" : "text-brand")}>{pct}%</span>
          </div>
          <div className="relative h-2 overflow-hidden rounded-full bg-mist">
            <div className={cn("h-full rounded-full transition-all duration-500", pct >= WATCH_THRESHOLD ? "bg-ok" : "bg-gradient-to-r from-brand to-glow")} style={{ width: `${pct}%` }} />
            {lesson.require_full_watch && <span className="absolute inset-y-0 w-0.5 bg-ink/40" style={{ left: `${WATCH_THRESHOLD}%` }} />}
          </div>
        </div>
      )}
      {!canSave && lesson.video_url && shownPct > 0 && <p className="mt-3 text-[12px] text-muted">Free preview · {shownPct}% watched</p>}

      {/* Chapters */}
      {lesson.video_url && lesson.chapters.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><ListVideo className="size-4 text-brand" /> Chapters</p>
          <div className="flex flex-wrap gap-2">
            {lesson.chapters.map((c) => (
              <button key={c.t} type="button" onClick={() => seek(c.t)} className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-medium transition hover:border-brand hover:text-brand">
                <Play className="size-3 fill-current" /> <span className="tabular-nums text-faint">{mmss(c.t)}</span> {c.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Title */}
      <h1 className="mt-6 font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">{lesson.title}</h1>
      {lesson.summary && <p className="mt-2 text-[17px] text-muted">{lesson.summary}</p>}

      {/* Quiz */}
      {lesson.kind === "quiz" && (
        <div className="mt-6 space-y-5 rounded-3xl border border-line bg-white p-5" data-testid="quiz">
          <p className="flex items-center gap-2 font-semibold"><ClipboardList className="size-4 text-brand" /> Quiz — {passMark}% to pass{quizScore != null && <span className={cn("ml-2 rounded-full px-2 py-0.5 text-[12px]", quizScore >= passMark ? "bg-ok/10 text-ok" : "bg-sale/10 text-sale")}>Best: {quizScore}%</span>}</p>
          {lesson.quiz.map((q, i) => (
            <fieldset key={i}>
              <legend className="font-medium">{i + 1}. {q.q}</legend>
              <div className="mt-2 grid gap-2">
                {q.options.map((o, k) => (
                  <label key={k} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[14.5px] transition", picked[i] === k ? "border-brand bg-brand-50" : "border-line hover:border-ink/30")}>
                    <input type="radio" name={`q${i}`} checked={picked[i] === k} onChange={() => setPicked((p) => Object.assign([...p], { [i]: k }))} className="accent-brand" /> {o}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <Button type="button" onClick={submitQuiz} disabled={busy || picked.filter((x) => x != null).length < lesson.quiz.length}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null} Check my answers
          </Button>
        </div>
      )}

      {/* Assignment */}
      {lesson.kind === "assignment" && (
        <div className="mt-6 rounded-3xl border border-line bg-white p-5" data-testid="assignment">
          <p className="font-semibold">Your assignment</p>
          <p className="mt-1 text-[14.5px] text-muted">{lesson.assignment_prompt}</p>
          <Textarea className="mt-3" value={answer} onChange={(e) => { setAnswer(e.target.value); setAnswerSaved(false); }} placeholder="Write your answer here…" maxLength={4000} />
          <Button type="button" className="mt-3" onClick={submitAnswer} disabled={busy || answer.trim().length < 10}>{answerSaved ? "Saved ✓" : "Save my answer"}</Button>
        </div>
      )}

      {/* Complete / next */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {lockedMessage ? (
          <span className="inline-flex h-11 items-center gap-2 rounded-full bg-mist px-5 text-sm font-semibold text-muted"><Lock className="size-4" /> {lockedMessage}</span>
        ) : !canSave ? (
          <ButtonLink href={`/learn/${slug}`} arrow>Enrol to unlock every lesson</ButtonLink>
        ) : done ? (
          <>
            <span className="inline-flex h-11 items-center gap-2 rounded-full bg-ok/10 px-5 text-sm font-semibold text-ok"><CheckCircle2 className="size-4" /> Completed</span>
            {nextHref && <ButtonLink href={nextHref} arrow>Next lesson</ButtonLink>}
          </>
        ) : (
          <>
            <Button type="button" data-testid="complete" onClick={() => finish(true)} disabled={busy || !!blocker} arrow={!busy && !blocker}>
              {busy ? <><Loader2 className="size-4 animate-spin" /> Checking…</> : nextHref ? "Mark complete & next" : "Mark complete & finish"}
            </Button>
            {blocker && <p className="text-[13px] text-muted" data-testid="blocker">{blocker}</p>}
          </>
        )}
      </div>

      {/* Takeaways */}
      {lesson.takeaways.length > 0 && (
        <section className="mt-8 rounded-3xl bg-brand-50 p-5">
          <p className="flex items-center gap-2 font-display text-lg font-bold"><Lightbulb className="size-5 text-brand" /> Key takeaways</p>
          <ul className="mt-3 space-y-2">
            {lesson.takeaways.map((t) => (
              <li key={t} className="flex gap-2.5 text-[15px] leading-snug"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" /> {t}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Written lesson (also the SEO text version) */}
      {paragraphs.length > 0 && lesson.kind !== "quiz" && (
        <div className="mt-6 max-w-2xl space-y-4 text-[16.5px] leading-[1.75] text-ink/85">
          {paragraphs.map((p, k) => <p key={k}>{p}</p>)}
        </div>
      )}
      {lesson.transcript && (
        <details className="mt-6 rounded-2xl border border-line bg-white p-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden"><FileText className="size-4 text-brand" /> Transcript</summary>
          <p className="mt-3 max-w-2xl whitespace-pre-line text-[14.5px] leading-relaxed text-muted">{lesson.transcript}</p>
        </details>
      )}

      {/* Notes */}
      {canSave && (
        <div className="mt-6">
          <p className="mb-2 flex items-center gap-2 text-[14px] font-semibold"><NotebookPen className="size-4 text-brand" /> My notes <span className="text-[12px] font-normal text-faint">{noteState === "saving" ? "Saving…" : noteState === "saved" ? "Saved" : "Private to you"}</span></p>
          <Textarea value={note} onChange={(e) => onNote(e.target.value)} placeholder="Jot down what you'll do after this lesson…" maxLength={5000} />
        </div>
      )}
    </div>
  );
}

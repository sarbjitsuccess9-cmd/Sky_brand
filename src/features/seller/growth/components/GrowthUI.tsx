"use client";

import { useActionState, useEffect, useOptimistic, useRef, useState, startTransition } from "react";
import { CalendarCheck, CalendarPlus, Heart, ImagePlus, Play, Send, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { btnClass } from "../../ui/kit";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { answerPulseAction, createPostAction, deletePostAction, rsvpAction, toggleLikeAction } from "../actions";
import type { PulseQuestion } from "../queries";

export function LikeButton({ postId, likes, liked }: { postId: number; likes: number; liked: boolean }) {
  const [state, action] = useActionState(toggleLikeAction, undefined);
  const [opt, setOpt] = useOptimistic({ likes, liked }, (s) => ({ liked: !s.liked, likes: s.likes + (s.liked ? -1 : 1) }));
  useActionToast(state?.error ? state : undefined);
  return (
    <form
      action={(fd) => {
        setOpt(null);
        action(fd);
      }}
    >
      <input type="hidden" name="post_id" value={postId} />
      <button
        type="submit"
        className={cn(btnClass(opt.liked ? "soft-danger" : "ghost", "sm"), "gap-1.5")}
        aria-pressed={opt.liked}
        aria-label={opt.liked ? "Unlike" : "Like"}
      >
        <Heart className={cn("size-4 transition", opt.liked && "scale-110 fill-current")} />
        <span className="tabular-nums">{opt.likes}</span>
      </button>
    </form>
  );
}

export function DeletePost({ postId }: { postId: number }) {
  const [state, action] = useActionState(deletePostAction, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="post_id" value={postId} />
      <SubmitBtn variant="ghost" size="sm" confirm="Remove this post?">
        <Trash2 className="size-3.5" />
        <span className="sr-only">Remove post</span>
      </SubmitBtn>
    </form>
  );
}

export function PostComposer({ name }: { name: string }) {
  const [state, action] = useActionState(createPostAction, undefined);
  const [kind, setKind] = useState<"photo" | "tip" | "win">("photo");
  const [preview, setPreview] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useActionToast(state, () => {
    form.current?.reset();
    setPreview(null);
  });
  return (
    <form ref={form} action={action} className="ph-card space-y-3 p-4">
      <div className="flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: "var(--phoenix-primary)" }}>
          {name.slice(0, 1).toUpperCase()}
        </span>
        <div className="flex gap-1">
          {(
            [
              ["photo", "Photo"],
              ["win", "A win"],
              ["tip", "A tip"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={btnClass(kind === k ? "soft-primary" : "ghost", "sm")}>
              {label}
            </button>
          ))}
        </div>
        <input type="hidden" name="kind" value={kind} />
      </div>
      <input name="title" required minLength={4} maxLength={200} className="ph-input" placeholder={kind === "win" ? "We just crossed 100 orders!" : kind === "tip" ? "What worked for you?" : "Show your latest product or shop"} />
      <textarea name="body" maxLength={2000} rows={2} className="ph-input" placeholder="Tell other sellers how you did it (optional)" />
      <div className="flex flex-wrap items-center gap-2">
        <label className={cn(btnClass("phoenix", "sm"), "cursor-pointer")}>
          <ImagePlus className="size-4" /> {preview ? "Change photo" : "Add photo"}
          <input
            type="file"
            name="media"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              setPreview(f ? URL.createObjectURL(f) : null);
            }}
          />
        </label>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="size-10 rounded-lg object-cover" />
        )}
        <SubmitBtn size="sm" className="ml-auto">
          <Send className="size-3.5" /> Post
        </SubmitBtn>
      </div>
    </form>
  );
}

export function RsvpButton({ eventId, going }: { eventId: number; going: boolean }) {
  const [state, action] = useActionState(rsvpAction, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="event_id" value={eventId} />
      <SubmitBtn variant={going ? "soft-success" : "primary"} size="sm">
        {going ? <CalendarCheck className="size-3.5" /> : <CalendarPlus className="size-3.5" />}
        {going ? "Going" : "RSVP"}
      </SubmitBtn>
    </form>
  );
}

/** One pulse question at a time; shows the community's answers after you answer. */
export function PulseCard({ questions }: { questions: PulseQuestion[] }) {
  const firstOpen = Math.max(0, questions.findIndex((q) => !q.answer));
  const [i, setI] = useState(firstOpen);
  const [state, action] = useActionState(answerPulseAction, undefined);
  const [picked, setPicked] = useState<string | null>(null);
  useActionToast(state, () => setPicked(null));
  const q = questions[i];
  if (!q) return null;
  const answered = questions.filter((x) => x.answer).length;

  return (
    <div className="relative overflow-hidden rounded-3xl p-5 text-white" style={{ background: "linear-gradient(135deg, #1463ff, #0a1f5c 70%)" }}>
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" />
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/70">Seller pulse · {answered}/{questions.length} answered</p>
        <div className="flex gap-1">
          {questions.map((x, k) => (
            <button
              key={x.id}
              type="button"
              aria-label={`Question ${k + 1}`}
              onClick={() => setI(k)}
              className={cn("h-1.5 rounded-full transition-all", k === i ? "w-5 bg-white" : x.answer ? "w-1.5 bg-white/80" : "w-1.5 bg-white/35")}
            />
          ))}
        </div>
      </div>
      <h3 className="mt-3 text-[19px] font-extrabold leading-snug">{q.question}</h3>
      {q.answer ? (
        <div className="mt-4 space-y-2">
          {q.results.map((r) => {
            const pct = q.total ? Math.round((r.n / q.total) * 100) : 0;
            return (
              <div key={r.option} className="relative overflow-hidden rounded-xl bg-white/10 px-3 py-2 text-[13px]">
                <span className="absolute inset-y-0 left-0 bg-white/20 transition-[width] duration-700" style={{ width: `${pct}%` }} />
                <span className="relative flex justify-between font-bold">
                  <span>
                    {r.option}
                    {r.option === q.answer && " · you"}
                  </span>
                  <span className="tabular-nums">{pct}%</span>
                </span>
              </div>
            );
          })}
          <div className="flex justify-between pt-1 text-[12px] text-white/70">
            <span>{q.total} seller{q.total === 1 ? "" : "s"} answered this month</span>
            {i < questions.length - 1 && (
              <button type="button" className="font-bold text-white underline-offset-2 hover:underline" onClick={() => setI(i + 1)}>
                Next question →
              </button>
            )}
          </div>
        </div>
      ) : (
        <form action={action} className="mt-4 space-y-3">
          <input type="hidden" name="question_id" value={q.id} />
          <div className="flex flex-wrap gap-2">
            {q.options.map((o) => (
              <label key={o} className={cn("cursor-pointer rounded-full px-3.5 py-2 text-[13px] font-bold transition", picked === o ? "bg-white text-[#0a1f5c]" : "bg-white/10 hover:bg-white/20")}>
                <input type="radio" name="answer" value={o} className="sr-only" onChange={() => setPicked(o)} required />
                {o}
              </label>
            ))}
          </div>
          {picked && (
            <input name="comment" maxLength={1000} placeholder="Anything we should know? (optional)" className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-[13px] text-white placeholder:text-white/50 focus:outline-none" />
          )}
          <button type="submit" disabled={!picked} className="rounded-full bg-white px-4 py-2 text-[13px] font-extrabold text-[#0a1f5c] transition disabled:opacity-40">
            Share answer
          </button>
        </form>
      )}
    </div>
  );
}

/** Video tutorial grid that opens a player overlay. */
export function TutorialGallery({ items }: { items: { id: number; title: string; summary: string | null; video_url: string | null; thumbnail: string; duration_min: number; category: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const current = items.find((x) => x.id === open);
  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current]);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((t) => (
          <button key={t.id} type="button" onClick={() => startTransition(() => setOpen(t.id))} className="ph-card group overflow-hidden text-left">
            <span className="relative block aspect-video overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.thumbnail} alt="" className="size-full object-cover transition duration-500 group-hover:scale-105" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              <span className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#141824] shadow-lg transition group-hover:scale-110">
                <Play className="ml-0.5 size-5 fill-current" />
              </span>
              <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 text-[11px] font-bold text-white">{t.duration_min} min</span>
            </span>
            <span className="block p-3">
              <span className="ph-primary text-[10.5px] font-extrabold uppercase tracking-wider">{t.category}</span>
              <span className="ph-strong mt-0.5 block text-[14px] font-extrabold leading-snug">{t.title}</span>
              {t.summary && <span className="ph-muted mt-1 line-clamp-2 block text-[12.5px]">{t.summary}</span>}
            </span>
          </button>
        ))}
      </div>
      {current && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal aria-label={current.title} onClick={() => setOpen(null)}>
          <div className="w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between text-white">
              <p className="text-[15px] font-extrabold">{current.title}</p>
              <button type="button" onClick={() => setOpen(null)} className="grid size-9 place-items-center rounded-full bg-white/15 hover:bg-white/25" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            {current.video_url ? (
              <video src={current.video_url} poster={current.thumbnail} controls autoPlay playsInline className="aspect-video w-full rounded-2xl bg-black" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.thumbnail} alt="" className="aspect-video w-full rounded-2xl object-cover" />
            )}
            {current.summary && <p className="mt-3 text-[14px] text-white/80">{current.summary}</p>}
          </div>
        </div>
      )}
    </>
  );
}


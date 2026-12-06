"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Flag, Loader2, Send, Star, ThumbsUp } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { helpfulReviewAction, replyReviewAction, reportReviewAction, submitReviewAction, type ReviewResult } from "../actions";

const input = "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[14px] outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";

function useResultToast(state: ReviewResult) {
  const { toast } = useToast();
  useEffect(() => {
    if (state) toast({ kind: state.ok ? "success" : "error", title: state.ok ? state.message ?? "Done" : state.error ?? "Something went wrong" });
  }, [state, toast]);
}

/** Star picker + short form. Eligibility is checked on the server; `target` identifies what is being reviewed. */
export function WriteReviewForm({ type, id, role, path, noun }: { type: string; id: number; role?: string; path?: string; noun: string }) {
  const [state, action, pending] = useActionState(submitReviewAction, undefined);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  useResultToast(state);
  if (state?.ok) return <p className="rounded-2xl bg-ok/10 p-4 text-[14px] font-semibold text-ok">{state.message}</p>;
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-line bg-white p-5">
      <h3 className="font-display text-[17px] font-bold">How was your experience with this {noun}?</h3>
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="role" value={role ?? ""} />
      <input type="hidden" name="path" value={path ?? ""} />
      <input type="hidden" name="rating" value={rating} />
      <div className="flex gap-1" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onMouseEnter={() => setHover(n)} onClick={() => setRating(n)} className="rounded-lg p-1 transition active:scale-90">
            <Star className={cn("size-8 transition-all", (hover || rating) >= n ? "scale-110 fill-gold text-gold" : "text-line")} />
          </button>
        ))}
      </div>
      <input name="title" maxLength={160} placeholder="Headline (optional)" className={input} />
      <textarea name="body" required minLength={10} maxLength={2000} rows={4} placeholder="What was good? What could be better?" className={input} />
      {state?.error && <p className="text-[13px] font-medium text-sale">{state.error}</p>}
      <button disabled={pending || !rating} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-[14px] font-semibold text-white transition hover:bg-brand disabled:opacity-50">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Post review
      </button>
    </form>
  );
}

export function HelpfulButton({ id, count, voted }: { id: number; count: number; voted: boolean }) {
  const [n, setN] = useState(count);
  const [done, setDone] = useState(voted);
  const [, start] = useTransition();
  const { toast } = useToast();
  return (
    <button
      disabled={done}
      onClick={() => start(async () => {
        const r = await helpfulReviewAction(id);
        if (r?.ok) (setDone(true), setN((x) => x + 1));
        else if (r?.error) toast({ kind: "error", title: r.error });
      })}
      className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1 transition", done ? "bg-brand/10 text-brand ring-brand/20" : "text-muted ring-line hover:text-ink")}
    >
      <ThumbsUp className="size-3.5" /> Helpful{n > 0 ? ` · ${n}` : ""}
    </button>
  );
}

export function ReportButton({ id }: { id: number }) {
  const [done, setDone] = useState(false);
  const [, start] = useTransition();
  const { toast } = useToast();
  return (
    <button
      disabled={done}
      onClick={() => {
        const reason = window.prompt("What's wrong with this review? (spam, abuse, not about this item…)") ?? "";
        if (!reason.trim()) return;
        start(async () => {
          const r = await reportReviewAction({ id, reason });
          if (r?.ok) setDone(true);
          toast({ kind: r?.ok ? "success" : "error", title: r?.ok ? r.message ?? "Reported" : r?.error ?? "Couldn't report" });
        });
      }}
      className="inline-flex items-center gap-1 text-[12px] text-faint transition hover:text-sale"
    >
      <Flag className="size-3.5" /> {done ? "Reported" : "Report"}
    </button>
  );
}

export function ReplyForm({ id, path }: { id: number; path?: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(replyReviewAction, undefined);
  useResultToast(state);
  if (!open) return <button onClick={() => setOpen(true)} className="text-[12px] font-semibold text-brand hover:underline">Reply as the business</button>;
  return (
    <form action={action} className="mt-2 flex gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="path" value={path ?? ""} />
      <input name="body" required maxLength={1000} placeholder="Thank them, or make it right…" className={input} />
      <button disabled={pending} className="inline-flex h-11 shrink-0 items-center rounded-full bg-ink px-5 text-[13px] font-semibold text-white hover:bg-brand disabled:opacity-50">{pending ? "…" : "Reply"}</button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { submitReviewAction } from "../actions";
import type { Review } from "../queries";

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} style={{ width: size, height: size }} className={cn(i <= Math.round(value) ? "fill-gold text-gold" : "text-line")} />
      ))}
    </span>
  );
}

/** Rating summary + verified reviews + (for enrolled learners) a form. Feeds sky_reviews target_type 'course'. */
export function Reviews({ slug, avg, count, reviews, canReview, mine }: { slug: string; avg: number; count: number; reviews: Review[]; canReview: boolean; mine: Review | null }) {
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [title, setTitle] = useState(mine?.title ?? "");
  const [body, setBody] = useState(mine?.body ?? "");
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const router = useRouter();
  const send = async () => {
    setBusy(true);
    const r = await submitReviewAction({ slug, rating, title, body });
    setBusy(false);
    if (!r.ok) return toast({ kind: "error", title: r.error ?? "Couldn't save your review" });
    toast({ kind: "success", title: "Thanks for your review!" });
    router.refresh();
  };
  return (
    <section id="reviews">
      <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">Ratings &amp; reviews</h2>
      <div className="mt-4 flex items-center gap-4">
        <p className="font-display text-5xl font-extrabold tabular-nums">{count ? avg.toFixed(1) : "—"}</p>
        <div>
          <Stars value={avg} size={20} />
          <p className="mt-1 text-[13px] text-muted">{count ? `${count} verified ${count === 1 ? "review" : "reviews"}` : "No reviews yet — be the first after your first lesson."}</p>
        </div>
      </div>
      {canReview && (
        <div className="mt-5 rounded-2xl border border-line bg-white p-4" data-testid="review-form">
          <p className="font-semibold">{mine ? "Update your review" : "How is this course for you?"}</p>
          <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} onClick={() => setRating(i)}>
                <Star className={cn("size-7 transition", i <= rating ? "fill-gold text-gold" : "text-line hover:text-gold")} />
              </button>
            ))}
          </div>
          <Input className="mt-3" placeholder="Headline (optional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
          <Textarea className="mt-2" placeholder="What did you learn? Would you recommend it?" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} />
          <Button type="button" className="mt-3" onClick={send} disabled={busy || !rating}>{busy ? "Saving…" : mine ? "Update review" : "Post review"}</Button>
        </div>
      )}
      <ul className="mt-5 space-y-3">
        {reviews.map((r) => (
          <li key={r.id} className="rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Stars value={r.rating} size={14} />
              <span className="text-[13px] font-semibold">{r.reviewer_name || "Learner"}</span>
              {r.is_verified && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ok"><BadgeCheck className="size-3.5" /> Verified learner</span>}
              <span className="ml-auto text-[12px] text-faint">{formatDate(r.created_at)}</span>
            </div>
            {r.title && <p className="mt-1.5 font-semibold">{r.title}</p>}
            {r.body && <p className="mt-1 text-[14.5px] leading-relaxed text-muted">{r.body}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

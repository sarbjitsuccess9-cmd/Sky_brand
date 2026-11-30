"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CheckCircle2, Star } from "lucide-react";
import { submitReviewAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { FormError, Input, Textarea } from "@/components/ui/Form";
import { cn } from "@/lib/utils";

export function ReviewForm({ productId, canReview, alreadyReviewed, loginHref }: { productId: number; canReview: boolean; alreadyReviewed: boolean; loginHref: string }) {
  const [state, action, pending] = useActionState(submitReviewAction, undefined);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);

  if (!canReview)
    return (
      <div className="rounded-2xl bg-mist p-5 text-sm">
        <p className="font-semibold">Bought this? Tell others what you think.</p>
        <p className="mt-1 text-muted">Sign in with your shopping account to write a review.</p>
        <Link href={loginHref} className="mt-3 inline-flex text-sm font-semibold text-brand">Sign in to review →</Link>
      </div>
    );
  if (alreadyReviewed || state?.ok)
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-ok/10 p-5 text-sm text-ok">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
        <p>{state?.message ?? "You've reviewed this product. Thank you for helping other shoppers!"}</p>
      </div>
    );

  return (
    <form action={action} className="space-y-3 rounded-2xl border border-line p-5">
      <p className="font-display text-lg font-bold">Write a review</p>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      <div className="flex gap-1" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => setRating(n)}
            className="transition hover:scale-110"
          >
            <Star className={cn("size-7", (hover || rating) >= n ? "fill-gold text-gold" : "text-line")} />
          </button>
        ))}
      </div>
      <FormError message={state?.error} />
      <Input name="title" placeholder="Sum it up in a line (optional)" maxLength={200} aria-label="Review title" />
      <Textarea name="review" placeholder="What did you like? How's the quality, fit or performance?" required minLength={10} aria-label="Your review" />
      <Button type="submit" disabled={pending || rating === 0}>{pending ? "Posting…" : "Post review"}</Button>
    </form>
  );
}

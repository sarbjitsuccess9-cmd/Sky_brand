import { BadgeCheck, CornerDownRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { canReview, ownsTarget } from "../eligibility";
import { listReviews, myReview, votedIds } from "../queries";
import { TARGET_LABEL, type TargetRef } from "../types";
import { Stars } from "./Stars";
import { HelpfulButton, ReplyForm, ReportButton, WriteReviewForm } from "./ReviewClient";

/**
 * Reviews of one target with the write-a-review flow, helpful votes, report button and the business reply.
 *   <ReviewList target={{ type: "product", id }} path={`/shop/p/${slug}`} />
 *   <ReviewList target={{ type: "business", role: "entrepreneur", id: store.id }} />
 * `path` is revalidated after a review or reply so the page updates straight away.
 */
export async function ReviewList({ target, path, limit = 8, title = "Reviews", visitor = false }: { target: TargetRef; path?: string; limit?: number; title?: string; visitor?: boolean }) {
  // visitor: the signed-out view, used inside cached pages (no cookies read). The signed-in view is swapped in by <MemberSwap>.
  const [session, reviews] = await Promise.all([visitor ? Promise.resolve(null) : getSession(), listReviews(target, { limit, sort: "helpful" })]);
  const who = session ? { role: session.role, uid: session.uid } : null;
  const [voted, mine, elig, canReply] = await Promise.all([
    votedIds(reviews.map((r) => r.id), who),
    who ? myReview(target, who) : null,
    who ? canReview(target, who) : null,
    who ? ownsTarget(target, who) : false,
  ]);
  const noun = TARGET_LABEL[target.type];
  return (
    <section aria-label={title} className="space-y-4">
      <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">{title}</h2>
      {!session ? (
        <p className="rounded-2xl bg-mist p-4 text-[13.5px] text-muted">Sign in to review this {noun} after you&apos;ve used it.</p>
      ) : mine ? (
        <p className="rounded-2xl bg-mist p-4 text-[13.5px] text-muted">You reviewed this {noun}{mine.status === "pending" ? " — it's waiting for a quick check by our team." : ". Thank you!"}</p>
      ) : elig?.ok ? (
        <WriteReviewForm type={target.type} id={target.id} role={target.role} path={path} noun={noun} />
      ) : elig && !canReply ? (
        <p className="rounded-2xl bg-mist p-4 text-[13.5px] text-muted">{elig.reason}</p>
      ) : null}
      {reviews.length === 0 ? (
        <p className="text-[14px] text-muted">No reviews yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {reviews.map((r) => (
            <li key={`${r.source}-${r.id}`} className="py-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars value={r.rating} />
                <span className="text-[13.5px] font-semibold">{r.reviewer_name || "Customer"}</span>
                {r.verified === 1 && <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ok"><BadgeCheck className="size-3.5" /> Verified {r.target_type === "course" ? "learner" : "buyer"}</span>}
                <span className="ml-auto text-[12px] text-faint">{formatDate(r.created_at)}</span>
              </div>
              {r.about && <p className="mt-1 text-[12px] text-faint">About: {r.about}</p>}
              {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
              {r.body && <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-ink/85">{r.body}</p>}
              {r.reply_body && (
                <div className="mt-3 flex gap-2 rounded-xl bg-mist p-3 text-[13.5px]">
                  <CornerDownRight className="mt-0.5 size-4 shrink-0 text-faint" />
                  <div><p className="text-[12px] font-bold text-muted">Reply from the business{r.reply_at ? ` · ${formatDate(r.reply_at)}` : ""}</p><p className="mt-0.5">{r.reply_body}</p></div>
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {r.source === "sky" && <HelpfulButton id={r.id} count={r.helpful_count} voted={voted.has(r.id)} />}
                {r.source === "sky" && session && <ReportButton id={r.id} />}
                {r.source === "sky" && canReply && r.target_type === target.type && !r.reply_body && <ReplyForm id={r.id} path={path} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

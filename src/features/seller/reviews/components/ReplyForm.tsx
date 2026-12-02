"use client";

import { useActionState, useState } from "react";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { replyReviewAction } from "../actions";

const QUICK = ["Thank you so much for the kind words!", "Sorry about this — we've messaged you to make it right.", "Thanks for the feedback, we're on it."];

export function ReplyForm({ reviewId, reply }: { reviewId: number; reply: string | null }) {
  const [state, action] = useActionState(replyReviewAction, undefined);
  const [editing, setEditing] = useState(!reply);
  const [text, setText] = useState(reply ?? "");
  useActionToast(state, () => setEditing(false));
  if (!editing && reply)
    return (
      <div className="ph-surface mt-3 rounded-2xl px-3 py-2 text-[13px]">
        <p className="ph-primary text-[11px] font-extrabold uppercase tracking-wider">Your reply</p>
        <p className="ph-strong">{text || reply}</p>
        <button type="button" onClick={() => setEditing(true)} className="ph-muted mt-1 text-[12px] font-bold hover:underline">Edit reply</button>
      </div>
    );
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="review_id" value={reviewId} />
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <button key={q} type="button" onClick={() => setText(q)} className="ph-btn ph-btn-phoenix ph-btn-sm !h-7 !text-[11.5px]">{q.split(" ").slice(0, 4).join(" ")}…</button>
        ))}
      </div>
      <textarea name="reply" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={2} className="ph-input !min-h-0" placeholder="Reply publicly — buyers read these before they order." />
      <SubmitBtn size="sm">Post reply</SubmitBtn>
    </form>
  );
}

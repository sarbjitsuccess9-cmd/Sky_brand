"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { reviewListingAction } from "../listing";

/** Approve / reject a member's consultancy listing (Admin → Experts). */
export function ListingReview({ id }: { id: number }) {
  const [state, action, pending] = useActionState(reviewListingAction, undefined);
  if (state?.ok) return <p className="text-[13px] font-semibold text-ok">{state.message}</p>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input name="note" placeholder="Note to applicant (required to reject)" className="h-9 min-w-[220px] flex-1 rounded-lg border border-line px-2.5 text-[13px] outline-none focus:border-brand" />
      <button name="decision" value="approve" disabled={pending} className="h-9 rounded-full bg-ok px-4 text-[13px] font-semibold text-white disabled:opacity-60">
        {pending ? <Loader2 className="size-4 animate-spin" /> : "Approve"}
      </button>
      <button name="decision" value="reject" disabled={pending} className="h-9 rounded-full bg-sale/10 px-4 text-[13px] font-semibold text-sale disabled:opacity-60">Reject</button>
      {state && !state.ok && <p className="w-full text-[12px] text-sale">{state.message}</p>}
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { toggleRsvpAction } from "./actions";
import { useActionToast } from "../shared/client";

export function RsvpButton({ id, going }: { id: number; going: boolean }) {
  const [state, action, pending] = useActionState(toggleRsvpAction, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="event_id" value={id} />
      <button disabled={pending} className={going ? "h-10 rounded-full border border-line bg-white px-4 text-[13px] font-semibold text-ok" : "h-10 rounded-full bg-brand px-5 text-[13px] font-semibold text-white shadow-glow hover:bg-brand-600"}>
        {going ? "✓ You're going" : "Save my seat"}
      </button>
    </form>
  );
}

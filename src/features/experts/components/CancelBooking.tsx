"use client";

import { startTransition, useActionState, useState } from "react";
import { Loader2, XCircle } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cancelMyBookingAction } from "../actions";
import type { ExpertActionResult } from "../types";

/** Two-step cancel for one of my bookings. */
export function CancelBooking({ id }: { id: number }) {
  const { toast } = useToast();
  const [armed, setArmed] = useState(false);
  const [, act, pending] = useActionState(async (prev: ExpertActionResult, fd: FormData) => {
    const r = await cancelMyBookingAction(prev, fd);
    if (r) toast({ kind: r.ok ? "success" : "error", title: r.message });
    setArmed(false);
    return r;
  }, undefined);

  if (!armed)
    return (
      <button type="button" onClick={() => setArmed(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-sale transition hover:bg-sale/10">
        <XCircle className="size-4" /> Cancel
      </button>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("id", String(id));
        startTransition(() => act(fd));
      }}
      className="flex items-center gap-1"
    >
      <button type="submit" disabled={pending} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-sale px-3 text-[12px] font-semibold text-white disabled:opacity-60">
        {pending && <Loader2 className="size-3.5 animate-spin" />} Yes, cancel
      </button>
      <button type="button" onClick={() => setArmed(false)} className="h-9 rounded-full px-3 text-[12px] font-medium text-muted hover:text-ink">
        Keep it
      </button>
    </form>
  );
}

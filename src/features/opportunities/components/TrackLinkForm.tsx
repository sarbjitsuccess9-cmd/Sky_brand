"use client";

import { Loader2 } from "lucide-react";
import { Field, Input } from "@/components/ui/Form";
import { requestTrackLinkAction } from "../actions";
import { useAct } from "./useAct";

export function TrackLinkForm() {
  const [state, action, pending] = useAct(requestTrackLinkAction);
  return (
    <form action={action} className="mt-6 space-y-4 rounded-3xl border border-line bg-white p-6 shadow-card">
      {state?.ok && <p role="status" className="rounded-xl bg-ok/10 px-3.5 py-3 text-[14px] text-ok">{state.message}</p>}
      {state && !state.ok && <p role="alert" className="rounded-xl bg-sale/10 px-3.5 py-3 text-[14px] text-sale">{state.error}</p>}
      <Field label="E-mail you applied with" htmlFor="tk-email"><Input id="tk-email" name="email" type="email" required autoComplete="email" /></Field>
      <button disabled={pending} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-semibold text-white disabled:opacity-60">{pending && <Loader2 className="size-4 animate-spin" />} Send me my link</button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { subscribeAction } from "@/features/newsletter/actions";

export function NewsletterForm({ dark = true }: { dark?: boolean }) {
  const [state, action, pending] = useActionState(subscribeAction, undefined);
  return (
    <form action={action}>
      <div className={`flex h-12 items-center rounded-full p-1 ${dark ? "bg-white/5 ring-1 ring-white/15 focus-within:ring-glow" : "bg-white ring-1 ring-line focus-within:ring-brand"}`}>
        <input
          type="email"
          name="email"
          required
          placeholder="Enter your email"
          aria-label="Email address"
          className={`h-full flex-1 bg-transparent px-4 text-sm outline-none ${dark ? "text-white placeholder:text-white/40" : "text-ink placeholder:text-faint"}`}
        />
        <button disabled={pending} className="flex h-full items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60">
          {state?.ok ? <Check className="size-4" /> : <>Subscribe <ArrowRight className="size-4" /></>}
        </button>
      </div>
      {state?.message && <p className={`mt-2 text-[13px] ${state.ok ? "text-ok" : "text-sale"}`}>{state.message}</p>}
    </form>
  );
}

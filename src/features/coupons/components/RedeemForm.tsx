"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { redeemLinkAction } from "../memberActions";

export function RedeemForm({ token, label, plans }: { token: string; label: string; plans?: { plan_id: string; plan_name: string }[] }) {
  const [state, action, pending] = useActionState(redeemLinkAction, undefined);
  return (
    <form action={action} className="mt-5 space-y-3">
      <input type="hidden" name="token" value={token} />
      {plans && plans.length > 0 && (
        <fieldset>
          <legend className="text-[13px] font-semibold">Pick the plan you want</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {plans.map((p, i) => (
              <label key={p.plan_id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white p-3 text-[14px] has-[:checked]:border-brand has-[:checked]:bg-brand-50">
                <input type="radio" name="plan" value={p.plan_id} defaultChecked={i === 1 || plans.length === 1} className="accent-[var(--color-brand,#0a6ad8)]" /> {p.plan_name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <button type="submit" disabled={pending} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand px-6 text-[15px] font-semibold text-white transition hover:bg-brand-600 active:scale-[0.98] disabled:opacity-60">
        {pending && <Loader2 className="size-4 animate-spin" />} {label}
      </button>
      {state?.error && <p role="alert" className="rounded-xl bg-sale/10 px-3 py-2 text-[13px] font-medium text-sale">{state.error}</p>}
    </form>
  );
}

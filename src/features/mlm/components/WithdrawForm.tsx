"use client";

import { useActionState } from "react";
import { ArrowUpRight } from "lucide-react";
import { requestWithdrawalAction, type MlmFormState } from "../actions";

export function WithdrawForm({ balance, min, payoutTo }: { balance: number; min: number; payoutTo: string | null }) {
  const [state, action, pending] = useActionState<MlmFormState, FormData>(requestWithdrawalAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <label className="block text-[12px] font-semibold uppercase tracking-wider text-white/50">
        Amount to withdraw
        <div className="mt-1.5 flex h-12 items-center rounded-2xl border border-white/15 bg-white/5 px-4 focus-within:border-glow">
          <span className="text-lg text-white/50">₹</span>
          <input name="amount" type="number" min={min} max={balance} step="1" defaultValue={Math.floor(balance) >= min ? Math.floor(balance) : ""} className="h-full flex-1 bg-transparent px-2 text-lg font-bold text-white outline-none" />
        </div>
      </label>
      <p className="text-[12px] text-white/50">
        Minimum ₹{min}. {payoutTo ? `Paid to ${payoutTo}.` : "Add a UPI ID or bank account in your profile first."}
      </p>
      {state?.error && <p className="rounded-xl bg-sale/15 p-3 text-[13px] text-red-300">{state.error}</p>}
      {state?.ok && <p className="rounded-xl bg-emerald-400/15 p-3 text-[13px] text-emerald-300">{state.message}</p>}
      <button disabled={pending || balance < min} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-brand to-glow text-[15px] font-bold disabled:opacity-40">
        {pending ? "Sending…" : "Withdraw to my account"} <ArrowUpRight className="size-4" />
      </button>
    </form>
  );
}

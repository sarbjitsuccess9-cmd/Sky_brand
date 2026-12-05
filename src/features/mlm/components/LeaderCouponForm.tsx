"use client";

import { useActionState } from "react";
import { createLeaderCouponAction, type CatState } from "../catalogActions";

const inp = "mt-1 h-11 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-[14px] text-white outline-none focus:border-glow";

export function LeaderCouponForm({ code, maxPercent }: { code: string; maxPercent: number }) {
  const [state, action, pending] = useActionState<CatState, FormData>(createLeaderCouponAction, undefined);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="text-[12px] font-semibold text-white/55">Coupon name<span className="mt-1 flex h-11 items-center rounded-xl border border-white/15 bg-white/5 px-3 text-[14px]"><span className="text-white/45">{code}-</span><input name="suffix" required maxLength={12} placeholder="TEAM10" className="min-w-0 flex-1 bg-transparent uppercase outline-none" /></span></label>
      <label className="text-[12px] font-semibold text-white/55">Percent off (max {maxPercent}%)<input name="percent" type="number" step="0.5" min={1} max={maxPercent} defaultValue={Math.min(5, maxPercent)} required className={inp} /></label>
      <label className="text-[12px] font-semibold text-white/55">Minimum order ₹<input name="minOrder" type="number" min={0} defaultValue={0} className={inp} /></label>
      <label className="text-[12px] font-semibold text-white/55">Valid for (days, max 90)<input name="days" type="number" min={1} max={90} defaultValue={30} required className={inp} /></label>
      <label className="text-[12px] font-semibold text-white/55">Total uses (max 500)<input name="usageLimit" type="number" min={1} max={500} defaultValue={50} required className={inp} /></label>
      <fieldset className="text-[12px] font-semibold text-white/55">
        Works on
        <div className="mt-2 flex flex-wrap gap-3 text-[13px] text-white">
          {(["products", "services", "franchise"] as const).map((a) => <label key={a} className="flex items-center gap-1.5 capitalize"><input type="checkbox" name="applies" value={a} defaultChecked className="size-4 accent-[#22d3ee]" /> {a}</label>)}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        {state?.error && <p className="mb-2 rounded-xl bg-sale/15 p-3 text-[13px] text-red-300">{state.error}</p>}
        {state?.ok && <p className="mb-2 rounded-xl bg-emerald-400/15 p-3 text-[13px] text-emerald-300">{state.message}</p>}
        <button disabled={pending} className="h-12 rounded-full bg-gradient-to-r from-brand to-glow px-8 text-[14px] font-bold disabled:opacity-50">{pending ? "Creating…" : "Create team coupon"}</button>
      </div>
    </form>
  );
}

"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { describeComponent } from "../engine/describe";
import { TYPE_LABEL } from "../engine/params";
import type { Plan } from "../engine/types";
import { CoinTree } from "../ui/art";
import { Glossified, tone } from "../ui/kit";
import { BLOCKS, buildStory, inr } from "../ui/model";

export const toneOf = (type: string) => BLOCKS.find((b) => b.type === type)?.tone ?? "sky";

/** "Ravi joins with ₹2,500 → ..." computed by the real engine, with coins flying up a mini tree. */
export function StoryCard({ plan, offer, only, title }: { plan: Plan; offer: Parameters<typeof buildStory>[1]; only?: string; title?: string }) {
  const [run, setRun] = useState(0);
  const s = useMemo(() => buildStory(plan, offer, only), [plan, offer, only]);
  if (!s) return null;
  return (
    <div className="mlb-pop @container overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-white">
      <div className="flex items-center gap-2 bg-amber-400 px-4 py-2 text-[13px] font-extrabold text-amber-950">
        <span aria-hidden>🪙</span> {title ?? "See it with real numbers"}
        <button type="button" onClick={() => setRun((r) => r + 1)} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-white/60 px-3 text-[12px] font-bold hover:bg-white"><RotateCcw className="size-3.5" /> Replay</button>
      </div>
      <div className="grid items-center gap-4 p-4 @2xl:grid-cols-[minmax(0,380px)_1fr]">
        <div key={run} className="mx-auto w-full"><CoinTree story={s} /></div>
        <div>
          <p className="font-display text-[19px] font-extrabold leading-snug">{s.headline}</p>
          <ul className="mt-3 space-y-2">
            {s.lines.map((l) => (
              <li key={l} className="flex gap-2.5 rounded-xl bg-white px-3 py-2 text-[14px] font-medium shadow-card"><span className="mt-0.5 text-emerald-500">●</span><span><Glossified text={l} /></span></li>
            ))}
          </ul>
          {s.total > 0 && <p className="mt-3 text-[13px] text-muted">That is <b className="text-ink">{inr(s.total)}</b> paid out of {inr(offer.pv || offer.price)} sold, about {Math.round((s.total / Math.max(1, offer.pv || offer.price)) * 100)}%.</p>}
        </div>
      </div>
    </div>
  );
}

/** Sticky "Your plan in words": one coloured line per component. */
export function PlanWords({ plan, extra }: { plan: Plan; extra?: React.ReactNode }) {
  const r = plan.rules;
  return (
    <div className="overflow-hidden rounded-3xl border-2 border-brand/25 bg-white shadow-card">
      <div className="bg-gradient-to-r from-brand to-brand-600 px-4 py-2.5 text-white">
        <p className="eyebrow text-white/80">Your plan in words</p>
      </div>
      <div className="max-h-[52vh] space-y-2.5 overflow-y-auto p-3.5">
        {!plan.components.length && <p className="text-[14px] text-muted">Nothing chosen yet. Pick a way to pay and it is explained here, in plain words.</p>}
        {plan.components.map((c) => {
          const t = tone(toneOf(c.type));
          return (
            <div key={c.id} className={cn("rounded-2xl p-3", t.soft)}>
              <b className="block text-[13px] font-extrabold">{c.type === "extra" ? String(c.params.name ?? "Custom bonus") : TYPE_LABEL[c.type]}</b>
              <p className="mt-0.5 text-[13px] leading-snug"><Glossified text={describeComponent(c, plan).replace(/^[A-Za-z\- /()]+?: /, "")} /></p>
            </div>
          );
        })}
        {plan.components.length > 0 && (
          <p className="rounded-2xl bg-mist p-3 text-[13px] leading-snug">
            A member is <b>active</b> with {r.activePV.toLocaleString("en-IN")} points each {r.cycle === "daily" ? "day" : r.cycle === "weekly" ? "week" : "month"}. {r.spillEligible ? "People placed under you by others also earn you income." : "You earn only from people you invited yourself."}
          </p>
        )}
      </div>
      {extra && <div className="space-y-2.5 border-t border-line p-3.5">{extra}</div>}
    </div>
  );
}

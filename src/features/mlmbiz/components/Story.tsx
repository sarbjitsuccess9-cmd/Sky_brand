"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { describeComponentMsg } from "../engine/describe";
import type { Plan } from "../engine/types";
import { CoinTree } from "../ui/art";
import { Glossified, tone } from "../ui/kit";
import { useT } from "../i18n";
import { BLOCKS, buildStory, inr } from "../ui/model";

export const toneOf = (type: string) => BLOCKS.find((b) => b.type === type)?.tone ?? "sky";

/** "Ravi joins with ₹2,500 → ..." computed by the real engine, with coins flying up a mini tree. */
export function StoryCard({ plan, offer, only, title }: { plan: Plan; offer: Parameters<typeof buildStory>[1]; only?: string; title?: string }) {
  const [run, setRun] = useState(0);
  const { t, msg } = useT();
  const s = useMemo(() => buildStory(plan, offer, only), [plan, offer, only]);
  if (!s) return null;
  const d = s.data;
  const side = d.side === "L" ? t("story.onleft") : d.side === "R" ? t("story.onright") : d.side === "M" ? t("story.onmid") : "";
  const head = t(`story.${d.verb}`, { name: d.offerName || "…", amt: inr(d.price), extra: `${d.pv ? t("story.pts", { n: d.pv.toLocaleString("en-IN") }) : ""}${d.parent ? t("story.under", { parent: d.parent, side }) : ""}` });
  const kindName = (k: string) => msg({ k: `comp.${k}` });
  const lines = d.groups.map((g) => t(g.name === "You" ? "story.youEarn" : "story.earns", { name: g.name, amt: inr(g.amt), what: g.kinds.map(kindName).join(" + ") }));
  if (d.carry) lines.push(t("story.carry", { parts: [d.carry.L && t("story.cl", { n: d.carry.L.toLocaleString("en-IN") }), d.carry.M && t("story.cm", { n: d.carry.M.toLocaleString("en-IN") }), d.carry.R && t("story.cr", { n: d.carry.R.toLocaleString("en-IN") })].filter(Boolean).join(t("story.and")) }));
  if (!d.groups.length) lines.push(t("story.none"));
  return (
    <div className="mlb-pop @container overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-white">
      <div className="flex items-center gap-2 bg-amber-400 px-4 py-2 text-[13px] font-extrabold text-amber-950">
        <span aria-hidden>🪙</span> {title ?? t("story.title")}
        <button type="button" onClick={() => setRun((r) => r + 1)} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-white/60 px-3 text-[12px] font-bold hover:bg-white"><RotateCcw className="size-3.5" /> {t("story.replay")}</button>
      </div>
      <div className="grid items-center gap-4 p-4 @2xl:grid-cols-[minmax(0,380px)_1fr]">
        <div key={run} className="mx-auto w-full"><CoinTree story={s} /></div>
        <div>
          <p className="font-display text-[19px] font-extrabold leading-snug">{head}</p>
          <ul className="mt-3 space-y-2">
            {lines.map((l) => (
              <li key={l} className="flex gap-2.5 rounded-xl bg-white px-3 py-2 text-[14px] font-medium shadow-card"><span className="mt-0.5 text-emerald-500">●</span><span><Glossified text={l} /></span></li>
            ))}
          </ul>
          {s.total > 0 && <p className="mt-3 text-[13px] text-muted">{t("story.total", { paid: inr(s.total), sold: inr(offer.pv || offer.price), pct: Math.round((s.total / Math.max(1, offer.pv || offer.price)) * 100) })}</p>}
        </div>
      </div>
    </div>
  );
}

/** Sticky "Your plan in words": one coloured line per component. */
export function PlanWords({ plan, extra }: { plan: Plan; extra?: React.ReactNode }) {
  const r = plan.rules;
  const { t, msg } = useT();
  return (
    <div className="overflow-hidden rounded-3xl border-2 border-brand/25 bg-white shadow-card">
      <div className="bg-gradient-to-r from-brand to-brand-600 px-4 py-2.5 text-white">
        <p className="eyebrow text-white/80">{t("words.title")}</p>
      </div>
      <div className="max-h-[52vh] space-y-2.5 overflow-y-auto p-3.5">
        {!plan.components.length && <p className="text-[14px] text-muted">{t("words.empty")}</p>}
        {plan.components.map((c) => {
          const tn = tone(toneOf(c.type));
          return (
            <div key={c.id} className={cn("rounded-2xl p-3", tn.soft)}>
              <b className="block text-[13px] font-extrabold">{c.type === "extra" ? String(c.params.name ?? "Custom bonus") : msg({ k: `comp.${c.type}` })}</b>
              <p className="mt-0.5 text-[13px] leading-snug"><Glossified text={msg(describeComponentMsg(c, plan)).replace(/^[^:\d₹%]{2,40}: /, "")} /></p>
            </div>
          );
        })}
        {plan.components.length > 0 && (
          <p className="rounded-2xl bg-mist p-3 text-[13px] leading-snug">
            {t("words.active", { pv: r.activePV.toLocaleString("en-IN"), cycle: t(`cyc.${r.cycle}`) })} {t(r.spillEligible ? "words.spillYes" : "words.spillNo")}
          </p>
        )}
      </div>
      {extra && <div className="space-y-2.5 border-t border-line p-3.5">{extra}</div>}
    </div>
  );
}

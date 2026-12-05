"use client";

import { useMemo, useState } from "react";
import { Check, Play, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { exampleForPlan } from "../engine/describe";
import { TYPE_LABEL } from "../engine/params";
import { comp, type Template } from "../engine/templates";
import type { ComponentType, Plan } from "../engine/types";
import { StructureDiagram } from "../ui/art";
import { Hint, tone } from "../ui/kit";
import { BLOCKS, GOOD_FOR, blockFit, rankTemplates, type ModelKind } from "../ui/model";

const FAMILIES = [["all", "All"], ["binary", "Left & right"], ["unilevel", "Levels"], ["matrix", "Matrix"], ["rank", "Ranks"], ["hybrid", "Mixed"], ["other", "Other"]] as const;

export function StructureStep({ plan, setPlan, model, templates, slug, onPreview }: { plan: Plan; setPlan: (f: (p: Plan) => Plan) => void; model: ModelKind | null; templates: Template[]; slug: string | null; onPreview: (t: Template) => void }) {
  const [fam, setFam] = useState<(typeof FAMILIES)[number][0]>("all");
  const [all, setAll] = useState(false);
  const has = (t: ComponentType) => plan.components.some((c) => c.type === t);
  const toggle = (t: ComponentType) =>
    setPlan((p) => {
      if (p.components.some((c) => c.type === t)) return { ...p, components: p.components.filter((c) => c.type !== t) };
      const drop = t === "binary" ? "trinary" : t === "trinary" ? "binary" : "";
      return { ...p, components: [...p.components.filter((c) => c.type !== drop), comp(t)] };
    });
  const blocks = useMemo(() => [...BLOCKS].sort((a, b) => blockFit(b.type, model) - blockFit(a.type, model)), [model]);
  const ranked = useMemo(() => rankTemplates(templates, model).filter((t) => fam === "all" || t.family === fam), [templates, model, fam]);
  const shown = all ? ranked : ranked.slice(0, 6);

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h3 className="font-display text-xl font-extrabold">Pick one or more ways to pay</h3>
          {plan.components.length > 0 && <span className="rounded-full bg-brand px-3 py-1 text-[12.5px] font-bold text-white">{plan.components.length} chosen</span>}
        </div>
        <p className="mb-4 text-[14px] text-muted">Tap a card to add it. Mix as many as you like. Most good plans use two or three.</p>
        <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-2">
          {blocks.map((b) => {
            const on = has(b.type);
            const t = tone(b.tone);
            const fit = blockFit(b.type, model);
            return (
              <button key={b.type} type="button" onClick={() => toggle(b.type)} aria-pressed={on} className={cn("relative flex gap-3 overflow-hidden rounded-3xl border-2 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:shadow-lift", on ? cn(t.border, "ring-4", t.ring) : "border-line")}>
                <span className={cn("grid w-[112px] shrink-0 place-items-center rounded-2xl", t.soft)}><StructureDiagram type={b.type} className="h-[84px] w-full" /></span>
                <span className="min-w-0 flex-1 pr-6">
                  <b className="block font-display text-[16px] leading-tight">{b.title}</b>
                  <span className="mt-1 block text-[13px] leading-snug text-muted">{b.feel}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {fit >= 4 && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-white"><Sparkles className="size-3" /> Fits your model</span>}
                    {b.goodFor.map((g) => <span key={g} className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", t.chip)}>{g}</span>)}
                  </span>
                </span>
                <span className={cn("absolute right-2.5 top-2.5 grid size-7 place-items-center rounded-full border-2 transition", on ? cn(t.solid, "border-white") : "border-line bg-white")}>{on && <Check className="size-4" />}</span>
              </button>
            );
          })}
        </div>
        <Hint>A <b>binary</b> plan pays you when your left team and right team both sell. <b>Levels</b> pay a small share of everyone in your downline. A <b>direct bonus</b> pays the moment you invite someone. You can combine them.</Hint>
      </section>

      <section>
        <h3 className="font-display text-xl font-extrabold">Or start from a ready-made plan</h3>
        <p className="mb-3 text-[14px] text-muted">{model ? "Sorted for your business model. " : ""}Tap one to watch a sample team earn, then use it. It fills in the cards above. You can still change everything.</p>
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
          {FAMILIES.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFam(k)} className={cn("h-10 shrink-0 rounded-full border-2 px-4 text-[13.5px] font-bold", fam === k ? "border-ink bg-ink text-white" : "border-line bg-white")}>{l}</button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {shown.map((t) => {
            const on = slug === t.slug;
            const ex = exampleForPlan(t.plan)[0];
            return (
              <button key={t.slug} type="button" onClick={() => onPreview(t)} className={cn("flex flex-col rounded-2xl border-2 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift", on ? "border-brand ring-4 ring-brand/15" : "border-line")}>
                <span className="flex items-start gap-2">
                  <b className="font-display text-[16px] leading-tight">{t.name}</b>
                  {on && <span className="ml-auto grid size-6 shrink-0 place-items-center rounded-full bg-brand text-white"><Check className="size-4" /></span>}
                </span>
                <span className="mt-1 text-[13px] leading-snug text-muted">{t.summary}</span>
                <span className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold text-muted">Good for: {GOOD_FOR[t.family]}</span>
                  {t.plan.components.slice(0, 3).map((c) => <span key={c.id} className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">{TYPE_LABEL[c.type]}</span>)}
                </span>
                {ex && <span className="mt-2 rounded-lg bg-mist px-2.5 py-1.5 text-[12.5px] font-medium">{ex}</span>}
                <span className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-brand"><Play className="size-3.5" /> Watch it work</span>
              </button>
            );
          })}
        </div>
        {!all && ranked.length > 6 && <button type="button" onClick={() => setAll(true)} className="mt-3 h-11 rounded-full border-2 border-line px-5 text-[13.5px] font-bold hover:border-ink">Show all {ranked.length} plans</button>}
      </section>
    </div>
  );
}

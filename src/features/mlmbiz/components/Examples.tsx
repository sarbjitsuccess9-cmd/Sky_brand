"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { workedExamplesMsg } from "../engine/intake";
import type { Plan } from "../engine/types";
import { Glossified } from "../ui/kit";
import { useT } from "../i18n";
import { toEngineIntake, type BizIntake } from "../ui/model";

/** Worked examples built from the owner's own offers, computed by the real evaluator (engine/intake.ts). */
export function Examples({ plan, intake, title }: { plan: Plan; intake: BizIntake; title?: string }) {
  const { t, msg } = useT();
  const list = useMemo(() => {
    try { return workedExamplesMsg(plan, toEngineIntake(intake, plan)); } catch { return []; }
  }, [plan, intake]);
  const [open, setOpen] = useState(0);
  if (!list.length) return null;
  return (
    <div className="overflow-hidden rounded-3xl border-2 border-violet-300 bg-violet-50/50">
      <p className="bg-violet-500 px-4 py-2.5 text-[13px] font-extrabold text-white">{title ?? t("ex.title")}</p>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-3 pt-3">
        {list.map((e, i) => (
          <button key={i} type="button" onClick={() => setOpen(i)} className={cn("h-10 shrink-0 rounded-full border-2 px-4 text-[13px] font-bold", open === i ? "border-violet-500 bg-violet-500 text-white" : "border-violet-200 bg-white text-violet-800")}>{msg(e.title)}</button>
        ))}
      </div>
      {list[open] && (
        <div key={open} className="mlb-pop grid gap-4 p-4 md:grid-cols-[1.3fr_1fr]">
          <ol className="space-y-2">
            {list[open]!.story.map((l, i) => (
              <li key={i} className="flex gap-2.5 rounded-xl bg-white px-3 py-2 text-[14px] shadow-card"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-violet-500 text-[12px] font-extrabold text-white">{i + 1}</span><span><Glossified text={msg(l)} /></span></li>
            ))}
          </ol>
          {list[open]!.rows.length > 0 && (
            <div className="self-start overflow-hidden rounded-2xl border border-violet-200 bg-white">
              <table className="w-full text-[13px]"><tbody>{list[open]!.rows.map((r, i) => <tr key={i} className="border-t border-line first:border-0"><td className="px-3 py-2 text-muted">{msg(r.label)}</td><td className="px-3 py-2 text-right font-display font-extrabold text-emerald-700">{r.value}</td></tr>)}</tbody></table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input, Select } from "@/components/ui/Form";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { PARAM_DEFS, resolved, type ParamDef } from "../engine/params";
import type { Component, ParamValue, Rank } from "../engine/types";
import { cn } from "@/lib/utils";

/** Number input that lets you type "0." and "12.5" without fighting you; commits valid numbers as you go. */
export function Num({ value, onChange, min, max, step = 1, className, suffix }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; className?: string; suffix?: string }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => {
    if (Number(txt) !== value) setTxt(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className={cn("relative", className)}>
      <Input
        type="number"
        inputMode="decimal"
        value={txt}
        min={min}
        max={max}
        step={step}
        className={cn("h-11", suffix && "pr-9")}
        onChange={(e) => {
          setTxt(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n)));
        }}
        onBlur={() => setTxt(String(value))}
      />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">{suffix}</span>}
    </div>
  );
}

const visible = (d: ParamDef, p: Record<string, ParamValue>) => {
  if (d.key === "pct" && p.mode === "fixed" && "mode" in p) return false;
  if (d.key === "fixed" && p.mode === "percent" && "mode" in p) return false;
  if (d.key === "carryMax" && p.carry !== "limited") return false;
  if (d.key === "milestonePV" && p.trigger !== "milestone") return false;
  if (d.key === "infinityRank" && !Number(p.infinityPct)) return false;
  if (d.key === "fastPct" && !Number(p.fastDays)) return false;
  return true;
};

export function ParamEditor({ comp, groups, onChange }: { comp: Component; groups: ParamDef["group"][]; onChange: (params: Record<string, ParamValue>) => void }) {
  const p = resolved(comp);
  const set = (k: string, v: ParamValue) => onChange({ ...comp.params, ...p, [k]: v });
  const defs = PARAM_DEFS[comp.type].filter((d) => groups.includes(d.group) && visible(d, p));
  if (!defs.length) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {defs.map((d) => (
        <div key={d.key} className={cn(d.kind === "list" && "sm:col-span-2")}>
          {d.kind === "bool" ? (
            <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5">
              <span className="text-[14px] font-medium">{d.label}</span>
              <LiquidToggle checked={Boolean(p[d.key])} onChange={(v: boolean) => set(d.key, v)} label={d.label} />
            </div>
          ) : (
            <>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink">{d.label}</label>
              {d.kind === "select" ? (
                <Select value={String(p[d.key])} onChange={(e) => set(d.key, e.target.value)}>
                  {d.options!.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              ) : d.kind === "text" ? (
                <Input value={String(p[d.key] ?? "")} maxLength={60} onChange={(e) => set(d.key, e.target.value)} />
              ) : d.kind === "list" ? (
                <div className="flex flex-wrap gap-2">
                  {(p[d.key] as number[]).map((v, i) => (
                    <div key={i} className="w-[84px]">
                      <span className="mb-0.5 block text-center text-[11px] text-muted">{d.key === "unlock" ? `L${i + 1} directs` : `Level ${i + 1}`}</span>
                      <Num value={v} min={d.min} max={d.max} step={d.step} suffix={d.key === "unlock" ? "" : "%"} onChange={(n) => set(d.key, (p[d.key] as number[]).map((x, j) => (j === i ? n : x)))} />
                    </div>
                  ))}
                </div>
              ) : (
                <Num value={Number(p[d.key])} min={d.min} max={d.max} step={d.step} suffix={d.kind === "percent" ? "%" : d.kind === "money" ? "₹" : undefined} onChange={(n) => set(d.key, n)} />
              )}
            </>
          )}
          {d.help && <p className="mt-1 text-[12.5px] text-muted">{d.help}</p>}
        </div>
      ))}
    </div>
  );
}

export function RankEditor({ ranks, onChange, show }: { ranks: Rank[]; onChange: (r: Rank[]) => void; show: { pct: boolean; pool: boolean; cap: boolean } }) {
  const upd = (i: number, patch: Partial<Rank>) => onChange(ranks.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      {ranks.map((r, i) => (
        <div key={i} className="rounded-2xl border border-line bg-white p-4">
          <div className="mb-3 flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-full bg-brand text-[12px] font-bold text-white">{i + 1}</span>
            <Input value={r.name} maxLength={30} className="h-10 max-w-[200px] font-semibold" onChange={(e) => upd(i, { name: e.target.value })} />
            <button type="button" aria-label="Remove rank" onClick={() => onChange(ranks.filter((_, j) => j !== i))} className="ml-auto grid size-10 place-items-center rounded-full text-muted hover:bg-mist hover:text-sale">
              <Trash2 className="size-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Lbl t="Group PV needed"><Num value={r.minGroupPV} min={0} step={1000} onChange={(n) => upd(i, { minGroupPV: n })} /></Lbl>
            <Lbl t="Direct members needed"><Num value={r.minDirects} min={0} onChange={(n) => upd(i, { minDirects: n })} /></Lbl>
            <Lbl t="Personal PV needed"><Num value={r.minPersonalPV} min={0} step={100} onChange={(n) => upd(i, { minPersonalPV: n })} /></Lbl>
            {show.pct && <Lbl t="Rank % (stair-step)"><Num value={r.pct} min={0} max={60} step={0.5} suffix="%" onChange={(n) => upd(i, { pct: n })} /></Lbl>}
            {show.pool && <Lbl t="Pool shares"><Num value={r.poolShares} min={0} onChange={(n) => upd(i, { poolShares: n })} /></Lbl>}
            <Lbl t="Matched cycles needed"><Num value={r.minCycles ?? 0} min={0} onChange={(n) => upd(i, { minCycles: n })} /></Lbl>
            <Lbl t="Directs needed on each leg"><Num value={r.minLegDirects ?? 0} min={0} onChange={(n) => upd(i, { minLegDirects: n })} /></Lbl>
            <Lbl t="One-time cash reward (₹)"><Num value={r.rewardCash ?? 0} min={0} step={500} onChange={(n) => upd(i, { rewardCash: n })} /></Lbl>
            <Lbl t="% boost on every bonus"><Num value={r.boostPct ?? 0} min={0} max={100} suffix="%" onChange={(n) => upd(i, { boostPct: n })} /></Lbl>
            <Lbl t="Caps raised by (₹)"><Num value={r.capLift ?? 0} min={0} step={500} onChange={(n) => upd(i, { capLift: n })} /></Lbl>
            {show.cap && <Lbl t="Daily income cap (₹, 0 = none)"><Num value={r.capDaily} min={0} step={500} onChange={(n) => upd(i, { capDaily: n })} /></Lbl>}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...ranks, { name: `Rank ${ranks.length + 1}`, minGroupPV: (ranks.at(-1)?.minGroupPV ?? 5000) * 3, minDirects: (ranks.at(-1)?.minDirects ?? 2) + 1, minPersonalPV: 500, pct: (ranks.at(-1)?.pct ?? 3) + 3, poolShares: (ranks.at(-1)?.poolShares ?? 0) * 2 || 1, capDaily: 0 }])}
        className="inline-flex h-11 items-center gap-2 rounded-full border border-dashed border-brand/50 px-5 text-[14px] font-semibold text-brand hover:bg-brand/5"
      >
        <Plus className="size-4" /> Add a rank
      </button>
    </div>
  );
}

const Lbl = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <div>
    <label className="mb-1.5 block text-[12.5px] font-semibold">{t}</label>
    {children}
  </div>
);

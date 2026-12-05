"use client";

// Big, colour-coded controls for every plan parameter. Driven entirely by PARAM_DEFS, so new params/components appear automatically.
import { Input, Select } from "@/components/ui/Form";
import { LiquidSlider, LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { resolved, PARAM_DEFS, type ParamDef } from "../engine/params";
import type { Component, ParamValue } from "../engine/types";
import { Glossified, GROUPS, Hint, TONES } from "../ui/kit";
import { Num } from "./ParamEditor";

const EXTRA: Record<string, string> = {
  pct: "Out of every ₹100 of volume that counts, this many rupees are paid out. Small numbers add up fast.",
  fixed: "A flat rupee amount instead of a percentage. Easy for members to understand.",
  pairUnit: "One 'pair' is this many points on the left AND on the right. Smaller means more pairs, so more payouts.",
  pcts: "Level 1 is the people closest to you. Usually the share gets smaller further away.",
  levels: "How many rows down your team you get paid on.",
  unlock: "Members must recruit this many people themselves before the level opens for them. It rewards effort.",
  compress: "If someone in the line is not active, their level is skipped and the next active person is paid instead.",
  requireActive: "Members who did not buy the minimum this round earn nothing from this bonus.",
  carry: "Points that did not find a pair. Choose whether they wait for later or expire.",
  carryMax: "The most unpaired points a member can save on each side.",
  capDaily: "The most one member can earn from this bonus in a day. 0 means no limit.",
  capWeekly: "The most one member can earn from this bonus in a week. 0 means no limit.",
  capCycle: "The most one member can earn from this bonus in one round. 0 means no limit.",
  minPV: "Points a member must buy in the round before this bonus is paid to them.",
  reqLeft: "A member must have personally invited this many people onto their left side.",
  reqRight: "A member must have personally invited this many people onto their right side.",
};

const visible = (d: ParamDef, p: Record<string, ParamValue>) => {
  if (d.showIf && !d.showIf.in.includes(String(p[d.showIf.key]))) return false;
  if (d.key === "pct" && p.mode === "fixed" && "mode" in p) return false;
  if (d.key === "fixed" && p.mode === "percent" && "mode" in p) return false;
  if (d.key === "carryMax" && p.carry !== "limited") return false;
  if (d.key === "milestonePV" && p.trigger !== "milestone") return false;
  if (d.key === "infinityRank" && !Number(p.infinityPct)) return false;
  if (d.key === "fastPct" && !Number(p.fastDays)) return false;
  return true;
};

const sliderMax = (d: ParamDef, v: number) => d.max ?? Math.max(10, Math.ceil(Math.max(v * 2, Number(d.def) * 4, (d.step ?? 1) * 20) / (d.step ?? 1)) * (d.step ?? 1));
const fmt = (d: ParamDef, v: number) => (d.kind === "percent" ? `${v}%` : d.kind === "money" ? `₹${v.toLocaleString("en-IN")}` : v.toLocaleString("en-IN"));

function Big({ d, v, set, group }: { d: ParamDef; v: number; set: (n: number) => void; group: ParamDef["group"] }) {
  const t = TONES[GROUPS[group].tone];
  const max = sliderMax(d, v);
  const useSlider = d.kind !== "money" || d.max !== undefined || (d.step ?? 1) >= 10;
  return (
    <div className="flex items-center gap-3">
      {useSlider && <LiquidSlider className="min-w-0 flex-1" value={Math.min(v, max)} min={d.min ?? 0} max={max} step={d.step ?? 1} label={d.label} onChange={set} style={{ ["--lq-checked" as string]: "var(--color-brand)" }} />}
      <span className={cn("hidden min-w-[76px] shrink-0 rounded-xl px-2.5 py-1.5 text-center font-display text-[17px] font-extrabold sm:block", t.soft)}>{fmt(d, v)}</span>
      <Num className="w-[104px] shrink-0" value={v} min={d.min} max={d.max} step={d.step} suffix={d.kind === "percent" ? "%" : d.kind === "money" ? "₹" : undefined} onChange={set} />
    </div>
  );
}

export function ParamControls({ comp, groups, onChange, omit }: { comp: Component; groups: ParamDef["group"][]; onChange: (p: Record<string, ParamValue>) => void; omit?: string[] }) {
  const p = resolved(comp);
  const set = (k: string, v: ParamValue) => onChange({ ...comp.params, ...p, [k]: v });
  const defs = PARAM_DEFS[comp.type].filter((d) => groups.includes(d.group) && !omit?.includes(d.key) && visible(d, p));
  if (!defs.length) return null;
  return (
    <div className="space-y-5">
      {defs.map((d) => {
        const t = TONES[GROUPS[d.group].tone];
        return (
          <div key={d.key}>
            {d.kind === "bool" ? (
              <div className={cn("flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 py-3", t.soft)}>
                <span className="text-[14.5px] font-bold">{d.label}</span>
                <LiquidToggle checked={Boolean(p[d.key])} onChange={(v: boolean) => set(d.key, v)} label={d.label} />
              </div>
            ) : (
              <>
                <label className="mb-2 flex items-center gap-2 text-[14.5px] font-bold text-ink">
                  <span className={cn("size-2.5 rounded-full", t.solid.split(" ")[0])} />
                  {d.label}
                </label>
                {d.kind === "select" ? (
                  d.options!.length <= 4 ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {d.options!.map((o) => (
                        <button key={o.value} type="button" onClick={() => set(d.key, o.value)} className={cn("min-h-12 rounded-2xl border-2 px-3.5 py-2 text-left text-[14px] font-semibold transition", String(p[d.key]) === o.value ? cn(t.border, t.soft, "ring-4", t.ring) : "border-line bg-white hover:border-ink")}>
                          {o.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <Select value={String(p[d.key])} onChange={(e) => set(d.key, e.target.value)}>
                      {d.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </Select>
                  )
                ) : d.kind === "text" ? (
                  <Input value={String(p[d.key] ?? "")} maxLength={60} onChange={(e) => set(d.key, e.target.value)} />
                ) : d.kind === "list" ? (
                  <div className="flex items-end gap-2 overflow-x-auto rounded-2xl bg-mist p-3 no-scrollbar">
                    {(p[d.key] as number[]).map((v, i) => {
                      const mx = d.max ?? 40;
                      return (
                        <div key={i} className="flex w-[78px] shrink-0 flex-col items-center gap-1.5">
                          <div className="flex h-20 w-full items-end overflow-hidden rounded-xl bg-white">
                            <div className={cn("w-full rounded-t-lg bg-gradient-to-t transition-all", t.grad)} style={{ height: `${Math.max(6, Math.min(100, (v / mx) * 100))}%` }} />
                          </div>
                          <Num value={v} min={d.min} max={d.max} step={d.step} suffix={d.key === "unlock" ? "" : "%"} onChange={(n) => set(d.key, (p[d.key] as number[]).map((x, j) => (j === i ? n : x)))} />
                          <span className="text-[11px] font-semibold text-muted">{d.key === "unlock" ? `L${i + 1} needs` : `Level ${i + 1}`}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <Big d={d} v={Number(p[d.key])} group={d.group} set={(n) => set(d.key, n)} />
                )}
              </>
            )}
            {d.help && <p className="mt-1.5 text-[12.5px] text-muted"><Glossified text={d.help} /></p>}
            {EXTRA[d.key] && <Hint>{EXTRA[d.key]}</Hint>}
          </div>
        );
      })}
    </div>
  );
}

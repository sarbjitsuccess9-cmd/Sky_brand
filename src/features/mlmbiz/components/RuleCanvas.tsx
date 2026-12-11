"use client";

// Visual structure builder: the plan drawn as a tree of payout rules. Same data as the cards (plan.components), another view.
// Parameters come from PARAM_DEFS, so new components and params appear here automatically.
import { useState } from "react";
import { closestCenter, DndContext, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Copy, GripVertical, Plus, Sparkles, Trash2, Users } from "lucide-react";
import { Select } from "@/components/ui/Form";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { describeComponentMsg } from "../engine/describe";
import { PARAM_DEFS, resolved, TYPE_LABEL, type ParamDef } from "../engine/params";
import type { Component, ComponentType, ParamValue, Plan } from "../engine/types";
import { useT } from "../i18n";
import { Glossified, tone } from "../ui/kit";
import { inr } from "../ui/model";
import { ParamControls } from "./ParamControls";
import { Num } from "./ParamEditor";
import { toneOf } from "./Story";

type Params = Record<string, ParamValue>;
const num = (v: unknown) => Number(v) || 0;
const lst = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
const UPLINE_OWN = ["levels", "modes", "values", "gates", "directIncome", "repeatLast", "line"];

/** Makes the per-level lists exactly n long, copying the last row. */
const copyLevels = (p: Params, n: number): Params => {
  const out: Params = { ...p, levels: n };
  for (const k of ["modes", "values", "gates"]) {
    const cur = lst(out[k]);
    out[k] = Array.from({ length: n }, (_, i) => cur[i] ?? cur[cur.length - 1] ?? 0);
  }
  return out;
};

/** The first percent list of a component (levels/depth/gens): used to draw "level 1 → level 2 → ..." chips. */
function levelList(c: Component): { def: ParamDef; values: number[]; lenKey: string } | null {
  const d = PARAM_DEFS[c.type]?.find((x) => x.kind === "list" && x.lenKey && x.key !== "unlock" && x.key !== "thresholds");
  if (!d) return null;
  return { def: d, values: lst(resolved(c)[d.key]), lenKey: d.lenKey! };
}

function amountBadge(c: Component): string | null {
  const p = resolved(c);
  if (c.type === "upline_levels") return `${lst(p.values).length} ${lst(p.values).length === 1 ? "level" : "levels"}${p.repeatLast ? " ∞" : ""}`;
  if (p.mode === "fixed" || p.mode === "cycle" || p.mode === "count") return `${inr(num(p.fixed))}${p.mode === "cycle" ? " / cycle" : c.type === "binary" ? " / pair" : ""}`;
  if (num(p.pct) > 0) return `${num(p.pct)}%`;
  if (num(p.fixed) > 0) return inr(num(p.fixed));
  if (c.type === "extra") return p.mode === "fixed" ? inr(num(p.value)) : `${num(p.value)}%`;
  const l = levelList(c);
  return l ? `${l.values.length} levels` : null;
}

function Rule({ c, plan, open, toggle, onChange, onRemove, onMove, first, last, canvasIdx }: { c: Component; plan: Plan; open: boolean; toggle: () => void; onChange: (p: Params) => void; onRemove: () => void; onMove: (d: -1 | 1) => void; first: boolean; last: boolean; canvasIdx: number }) {
  const { t, msg } = useT();
  const sort = useSortable({ id: c.id });
  const p = resolved(c);
  const tn = tone(toneOf(c.type));
  const badge = amountBadge(c);
  const levels = levelList(c);
  const gate = String(p.requires ?? "none");
  const gates = [
    gate === "pair_made" && t("rc.gate.pair"),
    gate === "legs_directs" && t("rc.gate.legs", { n: num(p.gateDirects) }),
    gate === "rank" && t("rc.gate.rank", { n: num(p.gateRank) }),
    p.requireActive === true && t("rc.gate.active"),
  ].filter(Boolean) as string[];
  const label = c.type === "extra" ? String(c.params.name ?? "Custom bonus") : msg({ k: `comp.${c.type}` });
  const sentence = msg(describeComponentMsg(c, plan)).replace(/^[^:\d₹%]{2,40}: /, "");

  return (
    <div ref={sort.setNodeRef} style={{ transform: CSS.Transform.toString(sort.transform), transition: sort.transition }} className={cn("relative", sort.isDragging && "z-10 opacity-70")}>
      <span className="absolute -left-[22px] top-7 h-0.5 w-[22px] bg-slate-300" aria-hidden />
      <div className={cn("overflow-hidden rounded-2xl border-2 bg-white shadow-card transition", open ? tn.border : "border-line")}>
        <div className="flex items-stretch">
          <button type="button" aria-label="Drag to reorder" {...sort.listeners} {...sort.attributes} className={cn("grid w-9 shrink-0 cursor-grab touch-none place-items-center active:cursor-grabbing", tn.solid)}><GripVertical className="size-4" /></button>
          <div role="button" tabIndex={0} onClick={toggle} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggle())} aria-expanded={open} className="min-w-0 flex-1 cursor-pointer p-3 text-left">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className={cn("rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold", tn.chip)}>#{canvasIdx + 1} {label}</span>
              {badge && <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[12px] font-extrabold text-white">{badge}</span>}
              {c.type === "upline_levels" && (p.directIncome === false ? <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">{t("rc.noDirect")}</span> : <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">{t("rc.direct")}</span>)}
              {gates.map((g) => <span key={g} className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800">{g}</span>)}
              <span className="ml-auto text-muted">{open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</span>
            </span>
            <span className="mt-1.5 block text-[13px] leading-snug text-muted"><Glossified text={sentence} /></span>
          </div>
          <div className="flex shrink-0 flex-col justify-center gap-0.5 pr-1.5">
            <button type="button" aria-label={t("rc.up")} disabled={first} onClick={() => onMove(-1)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-mist disabled:opacity-30"><ArrowUp className="size-4" /></button>
            <button type="button" aria-label={t("rc.down")} disabled={last} onClick={() => onMove(1)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-mist disabled:opacity-30"><ArrowDown className="size-4" /></button>
            <button type="button" aria-label={t("rc.remove")} onClick={onRemove} className="grid size-8 place-items-center rounded-full text-muted hover:bg-mist hover:text-sale"><Trash2 className="size-4" /></button>
          </div>
        </div>

        {c.type !== "upline_levels" && levels && levels.values.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto border-t border-line bg-mist/60 px-3 py-2 no-scrollbar" aria-label="Levels">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-[11px] font-extrabold text-white" title={t("rc.root")}>You</span>
            {levels.values.slice(0, 12).map((v, i) => (
              <span key={i} className="flex shrink-0 items-center gap-1.5"><span className="text-slate-400">←</span><span className={cn("rounded-full px-2.5 py-1 text-[12px] font-extrabold", tn.soft)}>L{i + 1} · {levels.def.kind === "money" ? inr(v) : `${v}%`}</span></span>
            ))}
            {levels.values.length > 12 && <span className="text-[12px] text-muted">+{levels.values.length - 12}</span>}
          </div>
        )}

        {open && (
          <div className="space-y-4 border-t-2 border-line bg-white p-3.5">
            {c.type === "upline_levels" && <UplineEditor p={p} onChange={onChange} />}
            {levels && c.type !== "upline_levels" && <LevelTools c={c} lenKey={levels.lenKey} listKey={levels.def.key} p={p} onChange={onChange} />}
            <ParamControls comp={c} groups={["core", "qual", "caps"]} onChange={onChange} omit={c.type === "upline_levels" ? UPLINE_OWN : undefined} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Add / copy levels for ordinary level lists (unilevel, repeat levels, matrix...). */
function LevelTools({ c, lenKey, listKey, p, onChange }: { c: Component; lenKey: string; listKey: string; p: Params; onChange: (p: Params) => void }) {
  const { t } = useT();
  const [n, setN] = useState(10);
  const values = lst(p[listKey]);
  const max = PARAM_DEFS[c.type]?.find((d) => d.key === lenKey)?.max ?? 30;
  const setLen = (len: number) => {
    const out: Params = { ...p, [lenKey]: len };
    for (const d of PARAM_DEFS[c.type] ?? []) if (d.kind === "list" && d.lenKey === lenKey) { const cur = lst(p[d.key]); out[d.key] = Array.from({ length: len }, (_, i) => cur[i] ?? cur[cur.length - 1] ?? 0); }
    onChange(out);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-mist p-2.5">
      <button type="button" disabled={values.length >= max} onClick={() => setLen(values.length + 1)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-bold text-white disabled:opacity-40"><Plus className="size-4" /> {t("rc.addLevel")}</button>
      <Num className="w-[84px]" value={n} min={1} max={max} onChange={setN} />
      <button type="button" onClick={() => setLen(Math.min(max, n))} className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-line bg-white px-3.5 text-[13px] font-bold"><Copy className="size-4" /> {t("rc.dup", { n })}</button>
    </div>
  );
}

/** The fully flexible per-level upline editor: each row is a level with its own ₹ or %, and its own condition. */
function UplineEditor({ p, onChange }: { p: Params; onChange: (p: Params) => void }) {
  const { t } = useT();
  const [n, setN] = useState(10);
  const modes = lst(p.modes), values = lst(p.values), gates = lst(p.gates);
  const rows = Math.max(1, values.length);
  const setAt = (k: "modes" | "values" | "gates", i: number, v: number) => onChange({ ...p, [k]: lst(p[k]).map((x, j) => (j === i ? v : x)) });
  const addLevel = () => onChange(copyLevels(p, rows + 1));
  const delLevel = (i: number) => onChange({ ...p, levels: rows - 1, modes: modes.filter((_, j) => j !== i), values: values.filter((_, j) => j !== i), gates: gates.filter((_, j) => j !== i) });
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-2.5">
          <span className="text-[14px] font-bold">{t("rc.direct")}<span className="block text-[12px] font-normal text-muted">{PARAM_DEFS.upline_levels?.find((d) => d.key === "directIncome")?.help}</span></span>
          <LiquidToggle checked={p.directIncome !== false} onChange={(v: boolean) => onChange({ ...p, directIncome: v })} label={t("rc.direct")} />
        </div>
        <div className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-sky-50 px-4 py-2.5">
          <span className="text-[14px] font-bold">{t("rc.unlimited")}<span className="block text-[12px] font-normal text-muted">{PARAM_DEFS.upline_levels?.find((d) => d.key === "repeatLast")?.help}</span></span>
          <LiquidToggle checked={Boolean(p.repeatLast)} onChange={(v: boolean) => onChange({ ...p, repeatLast: v })} label={t("rc.unlimited")} />
        </div>
      </div>
      <div className="space-y-2">
        {Array.from({ length: rows }, (_, i) => {
          const rupee = num(modes[i]) === 1;
          return (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-2.5">
              <span className="grid h-10 min-w-[72px] place-items-center rounded-xl bg-emerald-500 px-2 text-[12.5px] font-extrabold text-white">{t("rc.level", { n: i + 1 })}{i === 0 && p.directIncome !== false ? " ★" : ""}</span>
              <div className="inline-flex rounded-full bg-white p-0.5 shadow-inner">
                {([[0, "%"], [1, "₹"]] as const).map(([m, l]) => <button key={m} type="button" onClick={() => setAt("modes", i, m)} className={cn("h-9 min-w-10 rounded-full px-3 text-[14px] font-extrabold", num(modes[i]) === m ? "bg-brand text-white" : "text-muted")}>{l}</button>)}
              </div>
              <Num className="w-[110px]" value={num(values[i])} min={0} step={rupee ? 10 : 0.5} suffix={rupee ? "₹" : "%"} onChange={(v) => setAt("values", i, v)} />
              <Select className="min-w-[170px] flex-1" value={String(num(gates[i]))} onChange={(e) => setAt("gates", i, Number(e.target.value))} aria-label={t("rc.gate")}>
                <option value="0">{t("rc.gate.none")}</option><option value="1">{t("rc.gate.pair")}</option><option value="2">{t("rc.gate.legs", { n: num(p.gateDirects) })}</option><option value="3">{t("rc.gate.rank", { n: num(p.gateRank) })}</option>
              </Select>
              {rows > 1 && <button type="button" aria-label={t("rc.remove")} onClick={() => delLevel(i)} className="grid size-10 place-items-center rounded-full text-muted hover:bg-white hover:text-sale"><Trash2 className="size-4" /></button>}
            </div>
          );
        })}
        {p.repeatLast && <p className="rounded-xl bg-sky-50 px-3 py-2 text-[12.5px] font-semibold text-sky-900">∞ {t("rc.unlimited")}: {t("rc.level", { n: rows })}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={rows >= 30} onClick={addLevel} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-bold text-white disabled:opacity-40"><Plus className="size-4" /> {t("rc.addLevel")}</button>
        <Num className="w-[84px]" value={n} min={1} max={30} onChange={setN} />
        <button type="button" onClick={() => onChange(copyLevels(p, Math.min(30, Math.max(1, n))))} className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-line bg-white px-3.5 text-[13px] font-bold"><Copy className="size-4" /> {t("rc.dup", { n })}</button>
      </div>
    </div>
  );
}

export function RuleCanvas({ plan, offer, onChange, onAdd, onRemove, onReorder, onExample }: {
  plan: Plan;
  offer: { name: string; price: number };
  onChange: (id: string, p: Params) => void;
  onAdd: (t: ComponentType) => void;
  onRemove: (id: string) => void;
  onReorder: (from: number, to: number) => void;
  onExample: () => void;
}) {
  const { t, msg } = useT();
  const [open, setOpen] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }));
  const comps = plan.components.filter((c) => c.type !== "rank_cap");
  const end = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = plan.components.findIndex((c) => c.id === e.active.id);
    const to = plan.components.findIndex((c) => c.id === e.over!.id);
    if (from >= 0 && to >= 0) onReorder(from, to);
  };
  const move = (id: string, d: -1 | 1) => {
    const from = plan.components.findIndex((c) => c.id === id);
    const to = from + d;
    if (to >= 0 && to < plan.components.length) onReorder(from, to);
  };
  return (
    <div className="rounded-3xl border-2 border-line bg-gradient-to-b from-sky-50/60 to-white p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div>
          <h3 className="font-display text-xl font-extrabold">{t("rc.title")}</h3>
          <p className="max-w-2xl text-[13px] text-muted">{t("rc.sub")}</p>
        </div>
        <button type="button" onClick={onExample} className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-dashed border-brand/60 px-4 py-1.5 text-left text-[12.5px] font-bold text-brand hover:bg-brand/5">
          <Sparkles className="size-4 shrink-0" /> <span>{t("rc.preset")}<span className="block text-[11px] font-medium text-muted">{t("rc.presetSub", { amt: inr(2500) })}</span></span>
        </button>
      </div>

      <div className="flex flex-col items-start">
        <div className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-brand to-brand-600 p-3 text-white sm:w-auto sm:min-w-[340px]">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/20"><Users className="size-5" /></span>
          <span className="min-w-0">
            <b className="block font-display text-[16px] leading-tight">{t("rc.root")} ↻</b>
            <span className="block text-[12.5px] text-white/85">{t("rc.rootSub")}</span>
            <span className="mt-1 inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[12px] font-bold">{t("rc.buys", { pkg: offer.name, amt: inr(offer.price) })}</span>
          </span>
        </div>
        <div className="ml-6 w-[calc(100%-1.5rem)] border-l-2 border-slate-300 pb-1 pl-[22px] pt-3">
          {comps.length === 0 && <p className="rounded-2xl border-2 border-dashed border-line bg-white p-4 text-[13.5px] text-muted">{t("words.empty")}</p>}
          <DndContext id="mlmbiz-rules" sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
            <SortableContext items={plan.components.map((c) => c.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-3">
                {comps.map((c, i) => (
                  <Rule key={c.id} c={c} plan={plan} canvasIdx={i} open={open === c.id} toggle={() => setOpen(open === c.id ? null : c.id)} onChange={(p) => onChange(c.id, p)} onRemove={() => onRemove(c.id)} onMove={(d) => move(c.id, d)} first={i === 0} last={i === comps.length - 1} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          <div className="relative mt-3">
            <span className="absolute -left-[22px] top-5 h-0.5 w-[22px] bg-slate-300" aria-hidden />
            <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold"><Plus className="size-4 text-brand" /> {t("rc.add")}</p>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(TYPE_LABEL) as ComponentType[]).filter((x) => x !== "rank_cap").map((x) => (
                <button key={x} type="button" onClick={() => { onAdd(x); }} className="h-9 rounded-full border-2 border-line bg-white px-3 text-[12.5px] font-bold hover:border-brand hover:text-brand">{msg({ k: `comp.${x}` })}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

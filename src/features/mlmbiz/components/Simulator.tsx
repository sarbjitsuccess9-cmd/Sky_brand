"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { GripVertical, Pencil, Plus, RotateCcw, Sparkles, Trash2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { matrixWidth, simulate, structureOf, type SimMember } from "../engine/evaluate";
import { TYPE_LABEL } from "../engine/params";
import type { Plan, Side, SimNode } from "../engine/types";
import { Hint, SustainMeter } from "../ui/kit";
import { NAMES, SLOTS, healthFromResult, inr, sampleNodes } from "../ui/model";
import { Num } from "./ParamEditor";

// "Try it": drag sample members into a team; every payout is recomputed with the real engine.
type SNode = SimNode & { name: string; placed: boolean };
const SIDE = { L: { bg: "from-sky-400 to-sky-600", ring: "border-sky-400", word: "Left", chip: "bg-sky-100 text-sky-800" }, R: { bg: "from-orange-400 to-orange-600", ring: "border-orange-400", word: "Right", chip: "bg-orange-100 text-orange-800" }, M: { bg: "from-violet-400 to-violet-600", ring: "border-violet-400", word: "Middle", chip: "bg-violet-100 text-violet-800" }, N: { bg: "from-emerald-400 to-emerald-600", ring: "border-emerald-400", word: "", chip: "bg-emerald-100 text-emerald-800" }, T: { bg: "from-brand to-brand-700", ring: "border-brand", word: "You", chip: "bg-brand/10 text-brand" } } as const;

function CarryBars({ r }: { r: SimMember }) {
  const rows = ([["L", r.tL, r.L, "bg-sky-500"], ["M", r.tM, r.M, "bg-violet-500"], ["R", r.tR, r.R, "bg-orange-500"]] as const).filter(([, t]) => t > 0);
  if (!rows.length) return null;
  const mx = Math.max(...rows.map(([, t]) => t), 1);
  return (
    <div className="mt-1.5 space-y-1">
      {rows.map(([k, t, c, col]) => (
        <div key={k} className="flex items-center gap-1.5 text-[10.5px] font-bold text-muted" title={`${k}: ${t} points arrived, ${c} saved for later`}>
          <span className="w-3">{k}</span>
          <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <span className={cn("absolute inset-y-0 left-0 rounded-full", col)} style={{ width: `${(t / mx) * 100}%` }} />
            {c > 0 && <span className="absolute inset-y-0 right-0 rounded-full bg-amber-300" style={{ width: `${(c / mx) * 100}%` }} />}
          </span>
        </div>
      ))}
    </div>
  );
}

function Chip({ n, r, onRemove, onPatch, all }: { n: SNode; r?: SimMember; onRemove?: () => void; onPatch: (p: Partial<SNode>) => void; all: SNode[] }) {
  const drag = useDraggable({ id: `m:${n.id}`, disabled: n.id === 1 });
  const [edit, setEdit] = useState(false);
  const s = SIDE[n.id === 1 ? "T" : n.side ?? "N"];
  return (
    <div ref={drag.setNodeRef} className={cn("w-[150px] shrink-0 overflow-hidden rounded-2xl border-2 bg-white text-left shadow-card transition", s.ring, drag.isDragging && "opacity-40")}>
      <div className={cn("bg-gradient-to-r px-2 py-1.5 text-white", s.bg)}>
        <div className="flex items-center gap-1.5">
          <b className="min-w-0 flex-1 truncate text-[15px]">{n.name}</b>
          {r && r.rankNo > 0 && <span className="rounded-full bg-white/90 px-1.5 text-[10px] font-extrabold text-ink">R{r.rankNo}</span>}
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          {n.id !== 1 && <button type="button" aria-label={`Drag ${n.name}`} {...drag.listeners} {...drag.attributes} className="grid h-8 flex-1 cursor-grab touch-none place-items-center rounded-lg bg-white/25 active:cursor-grabbing"><GripVertical className="size-4" /></button>}
          <button type="button" aria-label={`Edit ${n.name}`} onClick={() => setEdit((e) => !e)} className="grid size-8 place-items-center rounded-lg bg-white/25"><Pencil className="size-3.5" /></button>
          {n.id !== 1 && onRemove && <button type="button" aria-label={`Remove ${n.name}`} onClick={onRemove} className="grid size-8 place-items-center rounded-lg bg-white/25"><Trash2 className="size-3.5" /></button>}
        </div>
      </div>
      <div className="p-2">
        {r && (
          <div className={cn("flex items-center justify-between rounded-xl px-2 py-1", r.total > 0 ? "bg-amber-100" : "bg-mist")}>
            <span className="flex items-center gap-1 text-[11px] font-bold text-muted"><span className={cn(r.total > 0 && "mlb-coin inline-block")}>🪙</span> Earns</span>
            <b className={cn("font-display text-[16px]", r.total > 0 ? "text-emerald-700" : "text-faint")}>{inr(r.total)}</b>
          </div>
        )}
        {r && <CarryBars r={r} />}
        {r && r.flushed > 0 && <p className="mt-1 text-[10.5px] font-bold text-sale">{r.flushed.toLocaleString("en-IN")} points expired</p>}
        {edit && (
          <div className="mt-2 space-y-1.5">
            <label className="block text-[10.5px] font-semibold text-muted">Joining points<Num value={n.pv} min={0} step={100} onChange={(v) => onPatch({ pv: v })} className="[&_input]:h-8 [&_input]:px-2 [&_input]:text-[12.5px]" /></label>
            <label className="block text-[10.5px] font-semibold text-muted">Repeat-order points<Num value={n.repv ?? 0} min={0} step={100} onChange={(v) => onPatch({ repv: v })} className="[&_input]:h-8 [&_input]:px-2 [&_input]:text-[12.5px]" /></label>
            {n.id !== 1 && n.placed && (
              <select aria-label="Invited by" value={n.sponsorId ?? ""} onChange={(e) => onPatch({ sponsorId: Number(e.target.value) })} className="h-8 w-full rounded-lg border border-line bg-white px-1.5 text-[11.5px] text-muted">
                {all.filter((x) => x.id !== n.id && x.placed).map((x) => <option key={x.id} value={x.id}>Invited by {x.name}</option>)}
              </select>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Slot({ id, tag }: { id: string; tag: Side | null }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const s = SIDE[tag ?? "N"];
  return (
    <div ref={setNodeRef} className={cn("grid h-[76px] w-[76px] shrink-0 place-items-center rounded-2xl border-2 border-dashed px-1 text-center text-[11px] font-bold leading-tight transition", isOver ? cn(s.ring, "bg-brand/10 text-brand") : "border-slate-300 text-faint")}>
      Drop here
    </div>
  );
}

export function Simulator({ plan, offer }: { plan: Plan; offer: { price: number; pv: number } }) {
  const st = structureOf(plan);
  const basePV = Math.max(1, offer.pv || offer.price || Math.max(1000, plan.rules.activePV * 2));
  const [nodes, setNodes] = useState<SNode[]>(() => sampleNodes(plan, st === "binary" || st === "trinary" ? 9 : 10, basePV, Math.round(basePV / 2)));
  const [active, setActive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }));
  const placed = useMemo(() => nodes.filter((n) => n.placed), [nodes]);
  const res = useMemo(() => simulate(plan, placed), [plan, placed]);
  const health = useMemo(() => healthFromResult(plan, res), [plan, res]);
  const tray = nodes.filter((n) => !n.placed);
  const shape = placed.map((n) => `${n.id}:${n.parentId}`).join(",");
  // shrink a wide tree to fit its box (CSS zoom keeps drag-and-drop hit boxes correct)
  useLayoutEffect(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i) return;
    i.style.zoom = "1";
    const sc = Math.max(0.3, Math.min(1, (b.clientWidth - 32) / Math.max(1, i.scrollWidth)));
    i.style.zoom = String(sc);
    b.scrollLeft = Math.max(0, (b.scrollWidth - b.clientWidth) / 2);
  }, [shape]);
  const fixed = SLOTS[st];
  const width = st === "matrix" ? matrixWidth(plan) : 99;
  const fresh = () => sampleNodes(plan, st === "binary" || st === "trinary" ? 9 : 10, basePV, Math.round(basePV / 2));
  const patch = (id: number, p: Partial<SNode>) => setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, ...p } : n)));
  const kids = (id: number) => placed.filter((n) => n.parentId === id).sort((a, b) => a.seq - b.seq);
  const subtree = (id: number): number[] => [id, ...kids(id).flatMap((k) => subtree(k.id))];
  const remove = (id: number) => {
    const gone = new Set(subtree(id));
    setNodes((ns) => ns.filter((n) => !gone.has(n.id)).map((n) => (n.sponsorId != null && gone.has(n.sponsorId) ? { ...n, sponsorId: n.parentId } : n)));
  };
  const add = () => {
    const id = Math.max(...nodes.map((n) => n.id)) + 1;
    setNodes((ns) => [...ns, { id, parentId: null, sponsorId: null, side: null, seq: 0, pv: basePV, repv: 0, name: NAMES[id - 1] ?? `M${id}`, placed: false }]);
  };

  const onEnd = (e: DragEndEvent) => {
    setActive(null);
    const mid = Number(String(e.active.id).slice(2));
    const over = e.over ? String(e.over.id) : "";
    if (!over.startsWith("s:")) return;
    const [, p, s] = over.split(":");
    const parent = Number(p);
    if (subtree(mid).includes(parent)) return;
    const side = s === "n" ? null : (s as Side);
    const seq = Math.max(0, ...nodes.map((n) => n.seq)) + 1;
    setNodes((ns) => ns.map((n) => (n.id === mid ? { ...n, parentId: parent, sponsorId: n.placed && n.sponsorId != null && !subtree(mid).includes(n.sponsorId) ? n.sponsorId : parent, side, seq, placed: true } : n)));
  };

  const renderNode = (n: SNode): React.ReactNode => {
    const c = kids(n.id);
    const slotDefs = fixed ? fixed.map((f) => ({ key: f.key as Side | null, label: f.label, child: c.find((k) => k.side === f.key) })) : [...c.map((child) => ({ key: null as Side | null, label: "", child })), ...(c.length < width ? [{ key: null as Side | null, label: "", child: undefined }] : [])];
    return (
      <div className="flex flex-col items-center">
        <Chip n={n} r={res.members[n.id]} onPatch={(p) => patch(n.id, p)} onRemove={() => remove(n.id)} all={nodes} />
        {slotDefs.length > 0 && (
          <div className="relative mt-3 flex items-start gap-3 border-t-4 border-slate-200 pt-3">
            {slotDefs.map((s, i) => (
              <div key={`${s.key}-${s.child?.id ?? `e${i}`}`} className="flex flex-col items-center">
                {fixed && <span className={cn("mb-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide", SIDE[s.key ?? "N"].chip)}>{s.label}</span>}
                {s.child ? renderNode(s.child) : <Slot id={`s:${n.id}:${s.key ?? "n"}`} tag={s.key} />}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const comps = plan.components.filter((c) => c.type !== "rank_cap");
  const byComp = comps.map((c) => ({ c, total: res.payouts.filter((p) => p.component === c.id).reduce((t, p) => t + p.amount, 0) }));
  const rows = Object.values(res.members).sort((a, b) => b.total - a.total);
  const mx = Math.max(...byComp.map((x) => x.total), 1);

  return (
    <DndContext id="mlmbiz-sim" sensors={sensors} onDragStart={(e) => setActive(Number(String(e.active.id).slice(2)))} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={add} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-5 text-[14px] font-bold text-white shadow-glow hover:bg-brand-600"><Plus className="size-4" /> Add a member</button>
            <button type="button" onClick={() => setNodes(fresh())} className="inline-flex h-12 items-center gap-2 rounded-full border-2 border-line px-5 text-[14px] font-bold hover:border-ink"><Sparkles className="size-4" /> Fill a sample team</button>
            <button type="button" onClick={() => setNodes([fresh()[0]!])} className="inline-flex h-12 items-center gap-2 rounded-full border-2 border-line px-5 text-[14px] font-bold hover:border-ink"><RotateCcw className="size-4" /> Start empty</button>
          </div>
          <p className="text-[13px] text-muted">Drag the <GripVertical className="inline size-3.5" /> handle to move someone. Tap the pencil to change what they buy. <span className="font-bold text-sky-600">Blue is left</span>, <span className="font-bold text-orange-600">orange is right</span>. The 🪙 is what each person earns.</p>
          <Hint>Each person has a card. The coins show what they earn. The bars show points on each side: the coloured part arrived, the yellow part is saved for next time (carry).</Hint>
          {tray.length > 0 && (
            <div className="rounded-2xl border-2 border-brand/30 bg-brand/5 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-brand"><Users className="size-4" /> Waiting to be placed. Drag into a slot.</p>
              <div className="flex flex-wrap gap-3">{tray.map((n) => <Chip key={n.id} n={n} onPatch={(p) => patch(n.id, p)} onRemove={() => remove(n.id)} all={nodes} />)}</div>
            </div>
          )}
          <div ref={box} className="overflow-x-auto rounded-3xl border-2 border-line bg-gradient-to-b from-sky-50/60 to-white p-4 pb-6">
            <div ref={inner} className="mx-auto w-max min-w-full"><div className="flex justify-center">{renderNode(nodes.find((n) => n.id === 1)!)}</div></div>
          </div>

          <div className="overflow-hidden rounded-3xl border-2 border-line bg-white">
            <p className="bg-ink px-4 py-2.5 text-[13px] font-extrabold text-white">Results: who earned what</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-[13.5px]">
                <thead className="bg-mist text-[11.5px] uppercase tracking-wide text-muted"><tr><th className="px-3 py-2">Member</th><th className="px-3 py-2 text-right">Bought</th><th className="px-3 py-2 text-right">Left / Right</th><th className="px-3 py-2 text-right">Saved</th><th className="px-3 py-2 text-right">Earned</th></tr></thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.id} className="border-t border-line">
                      <td className="px-3 py-2 font-bold">{m.name}{!m.active && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-[10px] font-bold text-muted">not active</span>}</td>
                      <td className="px-3 py-2 text-right text-muted">{m.pvCycle.toLocaleString("en-IN")}</td>
                      <td className="px-3 py-2 text-right text-muted">{m.tL || m.tR || m.tM ? <><span className="font-bold text-sky-600">{m.tL.toLocaleString("en-IN")}</span> / <span className="font-bold text-orange-600">{m.tR.toLocaleString("en-IN")}</span></> : "-"}</td>
                      <td className="px-3 py-2 text-right text-muted">{(m.L + m.M + m.R).toLocaleString("en-IN")}</td>
                      <td className={cn("px-3 py-2 text-right font-display text-[15px] font-extrabold", m.total > 0 ? "text-emerald-700" : "text-faint")}>{inr(m.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <SustainMeter h={health} />
          <div className="rounded-2xl border-2 border-line bg-white p-4">
            <dl className="space-y-1.5 text-[14px]">
              <div className="flex justify-between"><dt className="text-muted">Members</dt><dd className="font-bold">{placed.length}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Sales (points)</dt><dd className="font-bold">{res.sales.toLocaleString("en-IN")}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Total paid out</dt><dd className="font-display text-lg font-extrabold">{inr(res.totalPaid)}</dd></div>
              {res.flushedPV > 0 && <div className="flex justify-between"><dt className="text-muted">Points expired</dt><dd className="font-bold text-sale">{res.flushedPV.toLocaleString("en-IN")}</dd></div>}
            </dl>
          </div>
          <div className="rounded-2xl border-2 border-line bg-white p-4">
            <p className="eyebrow text-muted">Where the money goes</p>
            <ul className="mt-2 space-y-2.5 text-[13px]">
              {byComp.map(({ c, total }) => (
                <li key={c.id}>
                  <div className="flex justify-between gap-2"><span className="truncate font-semibold">{c.type === "extra" ? String(c.params.name ?? "Custom bonus") : TYPE_LABEL[c.type]}</span><b>{inr(total)}</b></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-gradient-to-r from-brand to-glow" style={{ width: `${(total / mx) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
      <DragOverlay>{active ? <div className="w-[150px] rounded-2xl border-2 border-brand bg-white px-3 py-2 text-[13.5px] font-extrabold shadow-lift">{nodes.find((n) => n.id === active)?.name}</div> : null}</DragOverlay>
    </DndContext>
  );
}

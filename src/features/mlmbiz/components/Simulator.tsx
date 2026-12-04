"use client";

import { useMemo, useState } from "react";
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { AlertTriangle, GripVertical, Plus, RotateCcw, Sparkles, Trash2, Users } from "lucide-react";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { matrixWidth, simulate, structureOf, type SimMember } from "../engine/evaluate";
import { TYPE_LABEL } from "../engine/params";
import type { Plan, Side, SimNode } from "../engine/types";
import { Num } from "./ParamEditor";

// Interactive sample team: drag members into slots, set their volumes, and watch every payout recompute with the real engine.
type SNode = SimNode & { name: string; placed: boolean };
const NAMES = ["You", "Asha", "Ravi", "Meera", "Karan", "Divya", "Imran", "Sneha", "Vikram", "Pooja", "Arjun", "Nisha", "Rohit", "Kavya", "Sameer", "Tara", "Dev", "Isha", "Neel", "Zoya"];
const SLOTS: Record<string, { key: Side; label: string }[]> = { binary: [{ key: "L", label: "Left" }, { key: "R", label: "Right" }], trinary: [{ key: "L", label: "Left" }, { key: "M", label: "Middle" }, { key: "R", label: "Right" }] };
const inr = (n: number) => formatINR(n).replace(/\.00$/, "");

function sample(plan: Plan): SNode[] {
  const st = structureOf(plan);
  const pv = Math.max(1000, plan.rules.activePV * 2);
  const out: SNode[] = [{ id: 1, parentId: null, sponsorId: null, side: null, seq: 0, pv: plan.rules.activePV, repv: 0, name: "You", placed: true }];
  const fixed = SLOTS[st];
  const width = st === "matrix" ? matrixWidth(plan) : st === "tree" || st === "line" ? 3 : 0;
  const want = fixed ? 14 : 12;
  const queue = [1];
  while (out.length < want && queue.length) {
    const par = queue.shift()!;
    const slots = fixed ? fixed.map((s) => s.key as Side | null) : Array.from({ length: Math.min(width, par === 1 ? 3 : 2) }, () => null as Side | null);
    for (const side of slots) {
      if (out.length >= want) break;
      const id = out.length + 1;
      out.push({ id, parentId: par, sponsorId: par, side, seq: id - 1, pv, repv: Math.round(pv / 2), name: NAMES[id - 1] ?? `M${id}`, placed: true });
      queue.push(id);
    }
  }
  return out;
}

function Chip({ n, r, dragging, children, onRemove, onPatch, all }: { n: SNode; r?: SimMember; dragging?: boolean; children?: React.ReactNode; onRemove?: () => void; onPatch: (p: Partial<SNode>) => void; all: SNode[] }) {
  const drag = useDraggable({ id: `m:${n.id}`, disabled: n.id === 1 });
  return (
    <div ref={drag.setNodeRef} className={cn("w-[188px] shrink-0 rounded-2xl border bg-white p-2.5 text-left shadow-card", drag.isDragging || dragging ? "opacity-40" : "border-line", r && r.total > 0 && "border-ok/50")}>
      <div className="flex items-center gap-1.5">
        {n.id !== 1 && (
          <button type="button" aria-label={`Drag ${n.name}`} {...drag.listeners} {...drag.attributes} className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-mist active:cursor-grabbing">
            <GripVertical className="size-4" />
          </button>
        )}
        <span className="truncate text-[13.5px] font-bold">{n.name}</span>
        {r && r.rankNo > 0 && <span className="rounded-full bg-gold/20 px-1.5 text-[10px] font-bold text-ink">R{r.rankNo}</span>}
        {onRemove && n.id !== 1 && (
          <button type="button" aria-label={`Remove ${n.name}`} onClick={onRemove} className="ml-auto grid size-7 place-items-center rounded-full text-muted hover:text-sale">
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <label className="text-[10.5px] text-muted">
          Joining PV
          <Num value={n.pv} min={0} step={100} onChange={(v) => onPatch({ pv: v })} className="[&_input]:h-8 [&_input]:px-2 [&_input]:text-[12.5px]" />
        </label>
        <label className="text-[10.5px] text-muted">
          Repeat PV
          <Num value={n.repv ?? 0} min={0} step={100} onChange={(v) => onPatch({ repv: v })} className="[&_input]:h-8 [&_input]:px-2 [&_input]:text-[12.5px]" />
        </label>
      </div>
      {n.id !== 1 && n.placed && (
        <select aria-label="Recruited by" value={n.sponsorId ?? ""} onChange={(e) => onPatch({ sponsorId: Number(e.target.value) })} className="mt-1.5 h-8 w-full rounded-lg border border-line bg-white px-1.5 text-[11.5px] text-muted">
          {all.filter((x) => x.id !== n.id && x.placed).map((x) => (
            <option key={x.id} value={x.id}>
              Recruited by {x.name}
            </option>
          ))}
        </select>
      )}
      {r && (
        <div className="mt-1.5 rounded-lg bg-mist px-2 py-1.5 text-[11.5px] leading-snug">
          <div className="flex items-baseline justify-between">
            <span className="text-muted">Earns</span>
            <b className={cn("text-[14px]", r.total > 0 ? "text-ok" : "text-faint")}>{inr(r.total)}</b>
          </div>
          {(r.tL > 0 || r.tR > 0 || r.tM > 0) && (
            <div className="text-muted">
              L {r.tL.toLocaleString("en-IN")} · {r.tM > 0 ? `M ${r.tM.toLocaleString("en-IN")} · ` : ""}R {r.tR.toLocaleString("en-IN")}
              {(r.L > 0 || r.R > 0 || r.M > 0) && <span> · carry {[r.L && `L ${r.L}`, r.M && `M ${r.M}`, r.R && `R ${r.R}`].filter(Boolean).join(" ")}</span>}
              {r.flushed > 0 && <span className="text-sale"> · flushed {r.flushed}</span>}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

function Slot({ id, label }: { id: string; label: string }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={cn("grid h-[74px] w-[188px] shrink-0 place-items-center rounded-2xl border-2 border-dashed text-[12px] font-semibold transition", isOver ? "border-brand bg-brand/10 text-brand" : "border-line text-faint")}>
      Drop here{label ? ` · ${label}` : ""}
    </div>
  );
}

export function Simulator({ plan }: { plan: Plan }) {
  const st = structureOf(plan);
  const [nodes, setNodes] = useState<SNode[]>(() => sample(plan));
  const [active, setActive] = useState<number | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }));
  const placed = useMemo(() => nodes.filter((n) => n.placed), [nodes]);
  const res = useMemo(() => simulate(plan, placed), [plan, placed]);
  const tray = nodes.filter((n) => !n.placed);
  const fixed = SLOTS[st];
  const width = st === "matrix" ? matrixWidth(plan) : 99;
  const patch = (id: number, p: Partial<SNode>) => setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, ...p } : n)));
  const kids = (id: number) => placed.filter((n) => n.parentId === id).sort((a, b) => a.seq - b.seq);
  const subtree = (id: number): number[] => [id, ...kids(id).flatMap((k) => subtree(k.id))];
  const remove = (id: number) => {
    const gone = new Set(subtree(id));
    setNodes((ns) => ns.filter((n) => !gone.has(n.id)).map((n) => (n.sponsorId != null && gone.has(n.sponsorId) ? { ...n, sponsorId: n.parentId } : n)));
  };
  const add = () => {
    const id = Math.max(...nodes.map((n) => n.id)) + 1;
    setNodes((ns) => [...ns, { id, parentId: null, sponsorId: null, side: null, seq: 0, pv: Math.max(1000, plan.rules.activePV * 2), repv: 0, name: NAMES[id - 1] ?? `M${id}`, placed: false }]);
  };

  const onEnd = (e: DragEndEvent) => {
    setActive(null);
    const mid = Number(String(e.active.id).slice(2));
    const over = e.over ? String(e.over.id) : "";
    if (!over.startsWith("s:")) return;
    const [, p, s] = over.split(":");
    const parent = Number(p);
    if (subtree(mid).includes(parent)) return; // can't move a member under their own team
    const side = s === "n" ? null : (s as Side);
    const seq = Math.max(0, ...nodes.map((n) => n.seq)) + 1;
    setNodes((ns) => ns.map((n) => (n.id === mid ? { ...n, parentId: parent, sponsorId: n.placed && n.sponsorId != null && !subtree(mid).includes(n.sponsorId) ? n.sponsorId : parent, side, seq, placed: true } : n)));
  };

  const renderNode = (n: SNode): React.ReactNode => {
    const c = kids(n.id);
    const slotDefs = fixed ? fixed.map((f) => ({ key: f.key, label: f.label, child: c.find((k) => k.side === f.key) })) : [...c.map((child) => ({ key: null as Side | null, label: "", child })), ...(c.length < width ? [{ key: null as Side | null, label: "", child: undefined }] : [])];
    return (
      <div className="flex flex-col items-center">
        <Chip n={n} r={res.members[n.id]} onPatch={(p) => patch(n.id, p)} onRemove={() => remove(n.id)} all={nodes} />
        {(slotDefs.length > 0) && (
          <div className="relative mt-3 flex items-start gap-3 border-t border-line pt-3">
            {slotDefs.map((s, i) => (
              <div key={`${s.key}-${s.child?.id ?? `e${i}`}`} className="flex flex-col items-center">
                {fixed && <span className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted">{s.label}</span>}
                {s.child ? renderNode(s.child) : <Slot id={`s:${n.id}:${s.key ?? "n"}`} label="" />}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const comps = plan.components.filter((c) => c.type !== "rank_cap");
  const byComp = comps.map((c) => ({ c, total: res.payouts.filter((p) => p.component === c.id).reduce((t, p) => t + p.amount, 0) }));
  const topEarners = Object.values(res.members).filter((m) => m.total > 0).sort((a, b) => b.total - a.total).slice(0, 5);
  const pctClamp = Math.min(100, res.pct);
  const danger = res.pct > 60;

  return (
    <DndContext id="mlmbiz-sim" sensors={sensors} onDragStart={(e) => setActive(Number(String(e.active.id).slice(2)))} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={add} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-[14px] font-semibold text-white hover:bg-brand-600">
              <Plus className="size-4" /> Add a member
            </button>
            <button type="button" onClick={() => setNodes(sample(plan))} className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-5 text-[14px] font-semibold hover:border-ink">
              <Sparkles className="size-4" /> Fill a sample team
            </button>
            <button type="button" onClick={() => setNodes([{ ...sample(plan)[0]! }])} className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-5 text-[14px] font-semibold hover:border-ink">
              <RotateCcw className="size-4" /> Start empty
            </button>
            <p className="w-full text-[12.5px] text-muted sm:ml-auto sm:w-auto">Drag the grip to move someone. Change volumes to see every payout update.</p>
          </div>
          {tray.length > 0 && (
            <div className="mb-3 rounded-2xl border border-brand/30 bg-brand/5 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-brand">
                <Users className="size-4" /> Waiting to be placed — drag into a slot
              </p>
              <div className="flex flex-wrap gap-3">
                {tray.map((n) => (
                  <Chip key={n.id} n={n} onPatch={(p) => patch(n.id, p)} onRemove={() => remove(n.id)} all={nodes} />
                ))}
              </div>
            </div>
          )}
          <div className="overflow-x-auto rounded-2xl border border-line bg-white p-4 pb-6">
            <div className="mx-auto w-max min-w-full">
              <div className="flex justify-center">{renderNode(nodes.find((n) => n.id === 1)!)}</div>
            </div>
          </div>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <div className={cn("rounded-2xl border p-4", danger ? "border-sale/40 bg-sale/5" : "border-line bg-white")}>
            <p className="eyebrow text-muted">This sample cycle</p>
            <dl className="mt-2 space-y-1 text-[13.5px]">
              <div className="flex justify-between"><dt className="text-muted">Members</dt><dd className="font-semibold">{placed.length}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Sales (PV)</dt><dd className="font-semibold">{inr(res.sales)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Total payout</dt><dd className="font-bold">{inr(res.totalPaid)}</dd></div>
              {res.flushedPV > 0 && <div className="flex justify-between"><dt className="text-muted">Flushed volume</dt><dd className="font-semibold">{res.flushedPV.toLocaleString("en-IN")} PV</dd></div>}
            </dl>
            <div className="mt-3">
              <div className="flex items-baseline justify-between">
                <span className="text-[12.5px] text-muted">Payout as % of sales</span>
                <b className={cn("font-display text-2xl", danger ? "text-sale" : "text-ink")}>{res.pct}%</b>
              </div>
              <div className="relative mt-1.5 h-2.5 overflow-hidden rounded-full bg-mist">
                <div className={cn("h-full rounded-full transition-all", danger ? "bg-sale" : res.pct > 40 ? "bg-gold" : "bg-ok")} style={{ width: `${pctClamp}%` }} />
                <span className="absolute inset-y-0 w-px bg-ink/40" style={{ left: "60%" }} aria-hidden />
              </div>
              <p className="mt-1 text-[11.5px] text-muted">The line marks 60% — the most most businesses can sustain.</p>
            </div>
            {res.warnings.map((w) => (
              <p key={w} className="mt-3 flex gap-2 text-[12.5px] font-medium text-sale">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}
              </p>
            ))}
            {!res.warnings.length && res.sales > 0 && <p className="mt-3 text-[12.5px] text-ok">Looks sustainable at this volume.</p>}
          </div>
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="eyebrow text-muted">Where it goes</p>
            <ul className="mt-2 space-y-1.5 text-[13px]">
              {byComp.map(({ c, total }) => (
                <li key={c.id} className="flex justify-between gap-2">
                  <span className="truncate text-muted">{c.type === "extra" ? String(c.params.name ?? "Custom bonus") : TYPE_LABEL[c.type]}</span>
                  <b>{inr(total)}</b>
                </li>
              ))}
            </ul>
            {topEarners.length > 0 && (
              <>
                <p className="eyebrow mt-4 text-muted">Top earners</p>
                <ul className="mt-2 space-y-1 text-[13px]">
                  {topEarners.map((m) => (
                    <li key={m.id} className="flex justify-between"><span>{m.name}</span><b className="text-ok">{inr(m.total)}</b></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </aside>
      </div>
      <DragOverlay>{active ? <div className="w-[160px] rounded-2xl border border-brand bg-white px-3 py-2 text-[13px] font-bold shadow-lift">{nodes.find((n) => n.id === active)?.name}</div> : null}</DragOverlay>
    </DndContext>
  );
}

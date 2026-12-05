"use client";

// Genealogy (family-tree) view: every node shows who, what they bought, what they earn and their saved (carry) points.
// Blue = left, orange = right. Handles 100+ nodes: subtrees collapse, the tree zooms to fit and drags to pan.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Maximize2, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SimMember } from "../engine/evaluate";
import type { SimNode } from "../engine/types";
import { useT } from "../i18n";
import { inr } from "./model";

export type GNode = SimNode & { name: string; label?: string; price?: number };
const SIDE = {
  L: { bg: "from-sky-400 to-sky-600", ring: "border-sky-400", chip: "bg-sky-100 text-sky-800", word: "Left" },
  R: { bg: "from-orange-400 to-orange-600", ring: "border-orange-400", chip: "bg-orange-100 text-orange-800", word: "Right" },
  M: { bg: "from-violet-400 to-violet-600", ring: "border-violet-400", chip: "bg-violet-100 text-violet-800", word: "Middle" },
  N: { bg: "from-emerald-400 to-emerald-600", ring: "border-emerald-400", chip: "bg-emerald-100 text-emerald-800", word: "" },
  T: { bg: "from-brand to-brand-700", ring: "border-brand", chip: "bg-brand/10 text-brand", word: "You" },
} as const;

export function Legend() {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-2xl bg-mist px-3.5 py-2 text-[12.5px] font-semibold text-muted">
      <span className="flex items-center gap-1.5"><i className="size-3 rounded-full bg-sky-500" /> {t("leg.left")}</span>
      <span className="flex items-center gap-1.5"><i className="size-3 rounded-full bg-orange-500" /> {t("leg.right")}</span>
      <span className="flex items-center gap-1.5"><i className="size-3 rounded-full bg-emerald-500" /> {t("leg.level")}</span>
      <span className="flex items-center gap-1.5"><span aria-hidden>🪙</span> {t("leg.earn")}</span>
      <span className="flex items-center gap-1.5"><i className="h-2 w-5 rounded-full bg-sky-500" /> {t("leg.arrived")}</span>
      <span className="flex items-center gap-1.5"><i className="h-2 w-5 rounded-full bg-amber-300" /> {t("leg.carry")}</span>
    </div>
  );
}

function Card({ n, m, sel, fresh, onSelect, showCycles }: { n: GNode; m?: SimMember; sel: boolean; fresh: boolean; onSelect?: (id: number) => void; showCycles?: boolean }) {
  const s = SIDE[n.id === 1 || n.parentId == null ? "T" : n.side ?? "N"];
  const earn = m?.total ?? 0;
  const lr = m && (m.tL > 0 || m.tR > 0 || m.tM > 0);
  const mx = m ? Math.max(m.tL, m.tR, m.tM, 1) : 1;
  const bars = m ? ([["L", m.tL, m.L, "bg-sky-500"], ["M", m.tM, m.M, "bg-violet-500"], ["R", m.tR, m.R, "bg-orange-500"]] as const).filter(([, t]) => t > 0) : [];
  return (
    <button
      type="button"
      data-node={n.id}
      onClick={() => onSelect?.(n.id)}
      className={cn("w-[136px] shrink-0 overflow-hidden rounded-2xl border-2 bg-white text-left shadow-card transition", s.ring, sel && "ring-4 ring-brand/40", fresh && "mlb-pop")}
    >
      <span className={cn("flex items-center gap-1 bg-gradient-to-r px-2 py-1 text-white", s.bg)}>
        <b className="min-w-0 flex-1 truncate text-[13.5px]">{n.name}</b>
        {m && m.rankNo > 0 && <span className="rounded-full bg-white/90 px-1.5 text-[9.5px] font-extrabold text-ink">R{m.rankNo}</span>}
      </span>
      <span className="block px-2 pt-1 text-[11px] leading-tight text-muted">
        {n.label ? <><b className="text-ink">{n.label}</b>{n.price != null && n.price > 0 && <> · {inr(n.price)}</>}</> : n.pv > 0 ? <>{n.pv.toLocaleString("en-IN")} pts</> : <>no purchase</>}
      </span>
      <span className="block p-2 pt-1">
        <span className={cn("flex items-center justify-between rounded-xl px-1.5 py-0.5", earn > 0 ? "bg-amber-100" : "bg-mist")}>
          <span className={cn("text-[11px]", earn > 0 && "mlb-coin inline-block")}>🪙</span>
          <b className={cn("font-display text-[14px]", earn > 0 ? "text-emerald-700" : "text-faint")}>{inr(earn)}</b>
        </span>
        {lr && (
          <span className="mt-1 block space-y-0.5">
            {bars.map(([k, t, c, col]) => (
              <span key={k} className="flex items-center gap-1 text-[9.5px] font-bold text-muted">
                <span className="w-2">{k}</span>
                <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span className={cn("absolute inset-y-0 left-0 rounded-full", col)} style={{ width: `${(t / mx) * 100}%` }} />
                  {c > 0 && <span className="absolute inset-y-0 right-0 rounded-full bg-amber-300" style={{ width: `${(c / mx) * 100}%` }} />}
                </span>
              </span>
            ))}
          </span>
        )}
        {showCycles && m && m.cycles > 0 && <span className="mt-1 block text-[10px] font-bold text-muted">{m.cycles} cycle{m.cycles > 1 ? "s" : ""} done</span>}
        {m && !m.active && n.pv > 0 && <span className="mt-1 block text-[10px] font-bold text-sale">not active</span>}
      </span>
    </button>
  );
}

export function Genealogy({ nodes, members, selected, onSelect, fresh, showCycles }: { nodes: GNode[]; members: Record<number, SimMember>; selected?: number | null; onSelect?: (id: number) => void; fresh?: number | null; showCycles?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [zoom, setZoom] = useState<number | null>(null); // null = fit
  const seeded = useRef(false);
  const kids = useMemo(() => {
    const k = new Map<number, GNode[]>();
    for (const n of nodes) if (n.parentId != null) k.set(n.parentId, [...(k.get(n.parentId) ?? []), n]);
    for (const a of k.values()) a.sort((x, y) => x.seq - y.seq);
    return k;
  }, [nodes]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const count = (id: number): number => (kids.get(id) ?? []).reduce((t, c) => t + 1 + count(c.id), 0);

  // big trees start collapsed below depth 3; a freshly added member always opens its ancestors
  useEffect(() => {
    if (seeded.current || nodes.length <= 40) return;
    seeded.current = true;
    const s = new Set<number>();
    const walk = (id: number, d: number) => { if (d >= 3 && kids.get(id)?.length) s.add(id); (kids.get(id) ?? []).forEach((c) => walk(c.id, d + 1)); };
    const root = nodes.find((n) => n.parentId == null);
    if (root) walk(root.id, 0);
    setCollapsed(s);
  }, [nodes, kids]);
  useEffect(() => {
    if (fresh == null) return;
    setCollapsed((c) => {
      const n = new Set(c);
      for (let cur = byId.get(fresh)?.parentId; cur != null; cur = byId.get(cur)?.parentId) n.delete(cur);
      return n.size === c.size ? c : n;
    });
  }, [fresh, byId]);

  const shape = nodes.map((n) => n.id).join(",") + "|" + [...collapsed].join(",");
  useLayoutEffect(() => {
    const b = box.current, i = inner.current;
    if (!b || !i) return;
    i.style.zoom = "1";
    const fit = Math.max(0.28, Math.min(1, (b.clientWidth - 24) / Math.max(1, i.scrollWidth)));
    i.style.zoom = String(zoom ?? fit);
    b.scrollLeft = Math.max(0, (b.scrollWidth - b.clientWidth) / 2);
  }, [shape, zoom]);

  // drag to pan
  const pan = useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  const toggle = (id: number) => setCollapsed((c) => { const n = new Set(c); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const render = (n: GNode): React.ReactNode => {
    const c = kids.get(n.id) ?? [];
    const shut = collapsed.has(n.id);
    return (
      <div className="flex flex-col items-center">
        <Card n={n} m={members[n.id]} sel={selected === n.id} fresh={fresh === n.id} onSelect={onSelect} showCycles={showCycles} />
        {c.length > 0 && (
          <button type="button" onClick={() => toggle(n.id)} className="mt-1 inline-flex h-7 items-center gap-0.5 rounded-full bg-mist px-2 text-[11px] font-bold text-muted hover:bg-line">
            {shut ? <ChevronRight className="size-3" /> : <ChevronDown className="size-3" />}
            {shut ? `+${count(n.id)} hidden` : "hide"}
          </button>
        )}
        {c.length > 0 && !shut && (
          <div className="mt-1.5 flex items-start gap-2 border-t-4 border-slate-200 pt-2">
            {c.map((k) => (
              <div key={k.id} className="flex flex-col items-center">
                {k.side && <span className={cn("mb-1 rounded-full px-2 py-px text-[10px] font-extrabold uppercase tracking-wide", SIDE[k.side].chip)}>{SIDE[k.side].word}</span>}
                {render(k)}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };
  const root = nodes.find((n) => n.parentId == null) ?? nodes[0];
  if (!root) return null;
  return (
    <div className="relative rounded-3xl border-2 border-line bg-gradient-to-b from-sky-50/70 to-white">
      <div className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-full bg-white/90 p-1 shadow-card">
        <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.28, (z ?? Number(inner.current?.style.zoom) ?? 1) - 0.15))} className="grid size-8 place-items-center rounded-full hover:bg-mist"><Minus className="size-4" /></button>
        <button type="button" aria-label="Fit tree" onClick={() => setZoom(null)} className="grid size-8 place-items-center rounded-full hover:bg-mist"><Maximize2 className="size-4" /></button>
        <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.4, (z ?? Number(inner.current?.style.zoom) ?? 1) + 0.15))} className="grid size-8 place-items-center rounded-full hover:bg-mist"><Plus className="size-4" /></button>
      </div>
      <div
        ref={box}
        className="max-h-[70vh] min-h-[220px] cursor-grab touch-pan-x touch-pan-y overflow-auto p-3 pb-5 pt-10 active:cursor-grabbing"
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) return; pan.current = { x: e.clientX, y: e.clientY, l: e.currentTarget.scrollLeft, t: e.currentTarget.scrollTop }; }}
        onPointerMove={(e) => { const p = pan.current; if (p && e.buttons) { e.currentTarget.scrollLeft = p.l - (e.clientX - p.x); e.currentTarget.scrollTop = p.t - (e.clientY - p.y); } }}
        onPointerUp={() => (pan.current = null)}
      >
        <div ref={inner} className="mx-auto w-max min-w-full"><div className="flex justify-center">{render(root)}</div></div>
      </div>
    </div>
  );
}

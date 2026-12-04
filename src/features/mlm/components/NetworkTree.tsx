"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Copy, Crosshair, MapPin, Minus, Plus, UserPlus, X } from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";
import { stateName } from "../states";
import type { TreeNode } from "../queries";

/*
 * The "upside-down pyramid": the member sits at the BOTTOM and every level of their team grows UPWARD and wider.
 * Level k has 2^k slots. Empty slots show as glowing "open" seats you can invite into.
 */
type Slot = { key: string; level: number; index: number; node: TreeNode | null; parent: TreeNode | null; side: "L" | "R" | null };

const COL = 96; // px per slot on the widest (top) level
const ROW = 118;

export function NetworkTree({ tree, levels, viewerCode, inviteBase, isViewerRoot }: { tree: TreeNode; levels: number; viewerCode: string; inviteBase: string; isViewerRoot: boolean }) {
  const slots = useMemo(() => {
    const out: Slot[] = [];
    const walk = (node: TreeNode | null, parent: TreeNode | null, side: "L" | "R" | null, level: number, index: number) => {
      if (level > levels) return;
      out.push({ key: `${level}-${index}`, level, index, node, parent, side });
      if (!node) return; // open seat: don't draw seats above an empty one
      walk(node.left, node, "L", level + 1, index * 2);
      walk(node.right, node, "R", level + 1, index * 2 + 1);
    };
    walk(tree, null, null, 0, 0);
    return out;
  }, [tree, levels]);

  const width = Math.max(720, 2 ** levels * COL);
  const height = (levels + 1) * ROW + 40;
  const pos = (level: number, index: number) => ({ x: (width * (index + 0.5)) / 2 ** level, y: height - 60 - level * ROW });

  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [picked, setPicked] = useState<Slot | null>(null);
  const [copied, setCopied] = useState(false);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);

  const zoom = (f: number) => setView((v) => ({ ...v, k: Math.min(3, Math.max(0.35, v.k * f)) }));
  const invite = (s: Slot) => `${inviteBase}&sponsor=${encodeURIComponent(s.parent?.code ?? viewerCode)}&position=${s.side === "R" ? "right" : "left"}`;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#0b1430] via-[#070d1d] to-[#050913]">
      <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
        <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><span className="size-2 rounded-full bg-glow" /> Left leg</span>
        <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><span className="size-2 rounded-full bg-[#a78bfa]" /> Right leg</span>
        <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur"><span className="size-2 rounded-full border border-dashed border-white/60" /> Open seat</span>
      </div>
      <div className="absolute right-4 top-4 z-10 flex gap-1.5">
        {[
          { i: Plus, f: () => zoom(1.25), l: "Zoom in" },
          { i: Minus, f: () => zoom(0.8), l: "Zoom out" },
          { i: Crosshair, f: () => setView({ k: 1, x: 0, y: 0 }), l: "Reset view" },
        ].map(({ i: I, f, l }) => (
          <button key={l} onClick={f} aria-label={l} className="grid size-9 place-items-center rounded-full bg-white/10 backdrop-blur transition hover:bg-white hover:text-ink">
            <I className="size-4" />
          </button>
        ))}
      </div>

      <div
        className="h-[560px] cursor-grab touch-none active:cursor-grabbing sm:h-[640px]"
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.08 : 0.92)}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) setView((v) => ({ ...v, x: d.vx + (e.clientX - d.x), y: d.vy + (e.clientY - d.y) }));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" preserveAspectRatio="xMidYMax meet">
          <defs>
            <radialGradient id="mlm-node" cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#3b82ff" />
              <stop offset="100%" stopColor="#0b2a7a" />
            </radialGradient>
            <filter id="mlm-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g transform={`translate(${view.x} ${view.y}) translate(${width / 2} ${height}) scale(${view.k}) translate(${-width / 2} ${-height})`}>
            {/* level guides */}
            {Array.from({ length: levels + 1 }, (_, l) => (
              <g key={l}>
                <line x1={0} x2={width} y1={pos(l, 0).y} y2={pos(l, 0).y} stroke="rgba(255,255,255,0.05)" strokeDasharray="4 8" />
                <text x={14} y={pos(l, 0).y - 8} fill="rgba(255,255,255,0.35)" fontSize={11} fontFamily="ui-monospace, monospace">
                  {l === 0 ? "YOU" : `LEVEL ${l} · ${2 ** l} SEATS`}
                </text>
              </g>
            ))}
            {/* connectors: each seat links DOWN to its parent */}
            {slots
              .filter((s) => s.level > 0)
              .map((s) => {
                const a = pos(s.level, s.index);
                const b = pos(s.level - 1, Math.floor(s.index / 2));
                const color = s.side === "L" ? "#22d3ee" : "#a78bfa";
                return (
                  <motion.path
                    key={`p-${s.key}`}
                    d={`M ${b.x} ${b.y - 26} C ${b.x} ${(a.y + b.y) / 2}, ${a.x} ${(a.y + b.y) / 2}, ${a.x} ${a.y + 26}`}
                    fill="none"
                    stroke={color}
                    strokeOpacity={s.node ? 0.65 : 0.22}
                    strokeWidth={s.node ? 2 : 1.5}
                    strokeDasharray={s.node ? undefined : "5 6"}
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.7, delay: 0.15 * s.level }}
                  />
                );
              })}
            {slots.map((s) => {
              const p = pos(s.level, s.index);
              const legColor = s.level === 0 ? "#ffffff" : s.side === "L" ? "#22d3ee" : "#a78bfa";
              return (
                <motion.g
                  key={s.key}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 + 0.15 * s.level, type: "spring", stiffness: 160, damping: 18 }}
                  style={{ cursor: "pointer" }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setPicked(s)}
                >
                  {s.node ? (
                    <>
                      <circle cx={p.x} cy={p.y} r={s.level === 0 ? 34 : 26} fill="url(#mlm-node)" stroke={legColor} strokeWidth={2.5} filter="url(#mlm-glow)" />
                      <text x={p.x} y={p.y + 5} textAnchor="middle" fill="#fff" fontSize={s.level === 0 ? 16 : 13} fontWeight={800}>
                        {initials(s.node.name)}
                      </text>
                      <text x={p.x} y={p.y + (s.level === 0 ? 52 : 42)} textAnchor="middle" fill="rgba(255,255,255,0.85)" fontSize={11} fontWeight={600}>
                        {s.node.name.split(" ")[0]}
                      </text>
                      <text x={p.x} y={p.y + (s.level === 0 ? 65 : 55)} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize={9.5} fontFamily="ui-monospace, monospace">
                        {s.node.teamL}·{s.node.teamR}
                      </text>
                    </>
                  ) : (
                    <>
                      <motion.circle cx={p.x} cy={p.y} r={20} fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.45)" strokeDasharray="4 4" animate={{ r: [19, 22, 19] }} transition={{ duration: 2.4, repeat: Infinity }} />
                      <text x={p.x} y={p.y + 5} textAnchor="middle" fill="rgba(255,255,255,0.6)" fontSize={16} fontWeight={700}>
                        +
                      </text>
                    </>
                  )}
                </motion.g>
              );
            })}
          </g>
        </svg>
      </div>

      <AnimatePresence>
        {picked && (
          <motion.aside
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-white/15 bg-[#0b1226]/95 p-4 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-4 sm:w-80"
          >
            <button onClick={() => setPicked(null)} className="absolute right-3 top-3 grid size-8 place-items-center rounded-full hover:bg-white/10" aria-label="Close">
              <X className="size-4" />
            </button>
            {picked.node ? (
              <>
                <p className="font-mono text-[11px] text-glow">{picked.node.code}</p>
                <p className="mt-0.5 font-display text-xl font-bold">{picked.node.name}</p>
                <p className="mt-1 flex items-center gap-1 text-[12.5px] text-white/60">
                  <MapPin className="size-3.5" /> {[picked.node.city, stateName(picked.node.state)].filter(Boolean).join(", ")} · joined {formatDate(picked.node.joinedAt)}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Left team", String(picked.node.teamL)],
                    ["Right team", String(picked.node.teamR)],
                    ["Matched", formatINR(picked.node.matched)],
                  ].map(([l, v]) => (
                    <div key={l} className="rounded-xl bg-white/5 p-2">
                      <p className="text-[10px] uppercase tracking-wider text-white/45">{l}</p>
                      <p className="mt-0.5 font-display text-[15px] font-bold">{v}</p>
                    </div>
                  ))}
                </div>
                {picked.level > 0 && (
                  <Link href={`/network/tree?root=${picked.node.id}`} className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-full bg-white text-[13px] font-bold text-ink transition hover:bg-glow">
                    Open {picked.node.name.split(" ")[0]}&apos;s network
                  </Link>
                )}
                {picked.level === 0 && !isViewerRoot && (
                  <Link href="/network/tree" className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-full bg-white/10 text-[13px] font-bold">
                    Back to my network
                  </Link>
                )}
              </>
            ) : (
              <>
                <p className="flex items-center gap-2 font-display text-lg font-bold">
                  <UserPlus className="size-5 text-glow" /> Open seat
                </p>
                <p className="mt-1 text-[13px] text-white/65">
                  {picked.side === "L" ? "Left" : "Right"} of {picked.parent?.name}. Share this link — whoever joins with it lands right here.
                </p>
                <button
                  onClick={() => {
                    void navigator.clipboard?.writeText(invite(picked));
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-brand to-glow text-[13px] font-bold"
                >
                  <Copy className="size-4" /> {copied ? "Link copied" : "Copy invite link for this seat"}
                </button>
              </>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

"use client";

// Inline SVG art for the builder: business-model illustrations, animated structure diagrams and the coin-flow story.
import { useId } from "react";
import type { ComponentType } from "../engine/types";
import type { ModelKind, Story } from "./model";
import { inr } from "./model";

const C = { T: "#1463ff", L: "#0ea5e9", R: "#f97316", M: "#8b5cf6", G: "#12b76a", K: "#ffb020", D: "#cbd5e1" } as const;
type K = keyof typeof C;
type N = [number, number, K];
type Spec = { n: N[]; e: [number, number][]; coins: [number, number][]; big?: number[] };

const SPEC: Partial<Record<ComponentType, Spec>> = {
  binary: { n: [[60, 12, "T"], [30, 42, "L"], [90, 42, "R"], [15, 72, "L"], [45, 72, "L"], [75, 72, "R"], [105, 72, "R"]], e: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]], coins: [[1, 0], [2, 0], [3, 1], [6, 2]] },
  trinary: { n: [[60, 12, "T"], [20, 42, "L"], [60, 42, "M"], [100, 42, "R"], [10, 72, "L"], [30, 72, "L"], [50, 72, "M"], [70, 72, "M"], [90, 72, "R"], [110, 72, "R"]], e: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [2, 7], [3, 8], [3, 9]], coins: [[1, 0], [2, 0], [3, 0]] },
  unilevel: { n: [[60, 12, "T"], [20, 38, "G"], [60, 38, "G"], [100, 38, "G"], [10, 68, "D"], [30, 68, "D"], [50, 68, "D"], [70, 68, "D"], [90, 68, "D"], [110, 68, "D"]], e: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [2, 7], [3, 8], [3, 9]], coins: [[1, 0], [2, 0], [3, 0], [5, 1], [8, 3]] },
  repurchase: { n: [[60, 12, "T"], [30, 40, "G"], [90, 40, "G"], [15, 70, "G"], [45, 70, "G"], [75, 70, "G"], [105, 70, "G"]], e: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]], coins: [[3, 1], [1, 0], [6, 2], [2, 0], [4, 1]] },
  matrix: { n: [[60, 12, "T"], [20, 40, "K"], [60, 40, "K"], [100, 40, "K"], [8, 70, "D"], [20, 70, "D"], [32, 70, "D"], [48, 70, "D"], [60, 70, "D"], [72, 70, "D"], [88, 70, "D"], [100, 70, "D"], [112, 70, "D"]], e: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [1, 6], [2, 7], [2, 8], [2, 9], [3, 10], [3, 11], [3, 12]], coins: [[1, 0], [2, 0], [3, 0], [8, 2]] },
  direct: { n: [[60, 14, "T"], [30, 52, "G"], [90, 52, "G"], [60, 76, "D"]], e: [[0, 1], [0, 2], [1, 3]], coins: [[1, 0], [2, 0]] },
  matching: { n: [[60, 12, "T"], [30, 42, "M"], [90, 42, "M"], [15, 72, "G"], [45, 72, "G"], [75, 72, "G"], [105, 72, "G"]], e: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]], coins: [[3, 1], [4, 1], [1, 0], [2, 0]] },
  generation: { n: [[60, 12, "T"], [30, 42, "M"], [90, 42, "M"], [15, 72, "G"], [45, 72, "G"], [75, 72, "G"], [105, 72, "G"]], e: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]], coins: [[1, 0], [2, 0]], big: [1, 2] },
  passup: { n: [[60, 12, "T"], [60, 42, "M"], [60, 72, "G"]], e: [[0, 1], [1, 2]], coins: [[2, 1], [1, 0]] },
  monoline: { n: [[14, 42, "T"], [38, 42, "G"], [62, 42, "G"], [86, 42, "D"], [110, 42, "D"]], e: [[0, 1], [1, 2], [2, 3], [3, 4]], coins: [[4, 3], [3, 2], [2, 1], [1, 0]] },
  board: { n: [[60, 12, "K"], [40, 40, "D"], [80, 40, "D"], [30, 70, "G"], [50, 70, "G"], [70, 70, "G"], [90, 70, "G"]], e: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]], coins: [[3, 1], [6, 2], [1, 0]] },
  spill: { n: [[60, 12, "T"], [30, 42, "L"], [90, 42, "R"], [15, 72, "K"], [45, 72, "K"], [75, 72, "K"], [105, 72, "K"]], e: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]], coins: [[3, 0], [4, 0], [5, 0], [6, 0]] },
  retail: { n: [[60, 14, "T"], [30, 52, "G"], [90, 52, "G"], [15, 78, "D"], [45, 78, "D"], [105, 78, "D"]], e: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5]], coins: [[3, 1], [4, 1], [5, 2], [1, 0]] },
  slab: { n: [[20, 70, "D"], [50, 52, "G"], [80, 34, "M"], [105, 16, "K"]], e: [[0, 1], [1, 2], [2, 3]], coins: [[0, 3], [1, 3], [2, 3]] },
  stairstep: { n: [[20, 70, "D"], [45, 52, "G"], [70, 34, "M"], [95, 16, "K"]], e: [[0, 1], [1, 2], [2, 3]], coins: [[0, 1], [1, 2], [2, 3]] },
  pool: { n: [[60, 14, "K"], [20, 68, "M"], [60, 68, "M"], [100, 68, "M"]], e: [[0, 1], [0, 2], [0, 3]], coins: [[0, 1], [0, 2], [0, 3]], big: [0] },
};
const FALLBACK: Spec = SPEC.binary!;

export function StructureDiagram({ type, className }: { type: ComponentType; className?: string }) {
  const id = useId().replace(/:/g, "");
  const s = SPEC[type] ?? FALLBACK;
  return (
    <svg viewBox="0 0 120 86" className={className} role="img" aria-label={`${type} diagram`}>
      {s.e.map(([a, b], i) => (
        <line key={i} x1={s.n[a]![0]} y1={s.n[a]![1]} x2={s.n[b]![0]} y2={s.n[b]![1]} stroke="#94a3b8" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" />
      ))}
      {s.n.map(([x, y, k], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={s.big?.includes(i) ? 10 : 7.5} fill={C[k]} stroke="#fff" strokeWidth="2" />
          {type === "stairstep" && <rect x={x - 11} y={y + 9} width="22" height={86 - y - 9} rx="2" fill={C[k]} opacity=".18" />}
        </g>
      ))}
      {s.coins.map(([a, b], i) => {
        const p = `M${s.n[a]![0]} ${s.n[a]![1]} L${s.n[b]![0]} ${s.n[b]![1]}`;
        return (
          <circle key={i} r="3.2" fill="#ffb020" stroke="#b45309" strokeWidth=".8">
            <animateMotion dur="2.4s" begin={`${(i * 0.5).toFixed(1)}s`} repeatCount="indefinite" path={p} keyPoints="0;1" keyTimes="0;1" calcMode="linear" />
            <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.8;1" dur="2.4s" begin={`${(i * 0.5).toFixed(1)}s`} repeatCount="indefinite" />
          </circle>
        );
      })}
      <title id={id}>{type}</title>
    </svg>
  );
}

export function ModelArt({ kind, className }: { kind: ModelKind; className?: string }) {
  const g = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 160 110" className={className} role="img" aria-hidden>
      <defs>
        <linearGradient id={`${g}a`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#38bdf8" /><stop offset="1" stopColor="#1463ff" /></linearGradient>
        <linearGradient id={`${g}b`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#c4b5fd" /><stop offset="1" stopColor="#7c5cff" /></linearGradient>
        <linearGradient id={`${g}c`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#6ee7b7" /><stop offset="1" stopColor="#059669" /></linearGradient>
        <linearGradient id={`${g}d`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#fdba74" /><stop offset="1" stopColor="#ea580c" /></linearGradient>
        <linearGradient id={`${g}e`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#fda4af" /><stop offset="1" stopColor="#e11d48" /></linearGradient>
      </defs>
      {kind === "pack" && (
        <g className="mlb-float">
          <rect x="38" y="42" width="84" height="58" rx="8" fill={`url(#${g}a)`} />
          <rect x="30" y="30" width="100" height="20" rx="6" fill="#0b4fe0" />
          <rect x="74" y="30" width="12" height="70" fill="#ffb020" />
          <path d="M80 30 C60 6 40 20 64 30 M80 30 C100 6 120 20 96 30" fill="none" stroke="#ffb020" strokeWidth="6" strokeLinecap="round" />
          <circle cx="132" cy="28" r="17" fill="#ffb020" stroke="#fff" strokeWidth="3" /><text x="132" y="34" textAnchor="middle" fontSize="18" fontWeight="800" fill="#7c2d12">₹</text>
        </g>
      )}
      {kind === "subscription" && (
        <g className="mlb-float">
          <rect x="30" y="24" width="100" height="76" rx="12" fill="#fff" stroke={`url(#${g}b)`} strokeWidth="5" />
          <rect x="30" y="24" width="100" height="22" rx="12" fill={`url(#${g}b)`} />
          <circle cx="55" cy="22" r="5" fill="#4c1d95" /><circle cx="105" cy="22" r="5" fill="#4c1d95" />
          <path d="M104 74a24 24 0 1 1-8-18" fill="none" stroke="#7c5cff" strokeWidth="7" strokeLinecap="round" /><path d="M98 48l2 14 13-5z" fill="#7c5cff" />
          <text x="80" y="82" textAnchor="middle" fontSize="20" fontWeight="800" fill="#4c1d95">₹</text>
        </g>
      )}
      {kind === "products" && (
        <g className="mlb-float">
          <path d="M42 44h76l8 56H34z" fill={`url(#${g}c)`} />
          <path d="M60 44c0-26 40-26 40 0" fill="none" stroke="#047857" strokeWidth="6" strokeLinecap="round" />
          <circle cx="68" cy="68" r="8" fill="#fff" opacity=".85" /><circle cx="94" cy="74" r="6" fill="#fff" opacity=".6" />
          <path d="M132 18l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#ffb020" /><path d="M24 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#34d399" />
        </g>
      )}
      {kind === "free" && (
        <g className="mlb-float">
          <path d="M26 40h108v12a10 10 0 0 0 0 20v12H26V72a10 10 0 0 0 0-20z" fill={`url(#${g}d)`} />
          <path d="M104 40v44" stroke="#fff" strokeOpacity=".6" strokeWidth="2" strokeDasharray="4 4" />
          <text x="62" y="73" textAnchor="middle" fontSize="26" fontWeight="900" fill="#fff" letterSpacing="1">FREE</text>
          <path d="M122 62c-6-6-14 2-8 8l8 7 8-7c6-6-2-14-8-8z" fill="#fff" opacity=".9" transform="translate(-4 -6) scale(.75)" />
        </g>
      )}
      {kind === "mix" && (
        <g className="mlb-float">
          <circle cx="58" cy="54" r="30" fill={`url(#${g}a)`} opacity=".92" />
          <circle cx="102" cy="54" r="30" fill={`url(#${g}e)`} opacity=".85" />
          <circle cx="80" cy="82" r="26" fill={`url(#${g}c)`} opacity=".85" />
          <text x="80" y="60" textAnchor="middle" fontSize="22" fontWeight="900" fill="#fff">+</text>
        </g>
      )}
    </svg>
  );
}

/** Coin-flow story: the chain from the buyer up to the top, coins fly to everyone who earns. */
export function CoinTree({ story }: { story: Story }) {
  const ch = story.chain;
  const rows = ch.length;
  const H = Math.max(120, rows * 62 + 20);
  const x0 = 70;
  const y = (i: number) => 32 + i * 62;
  const earn = new Map<number, number>();
  for (const f of story.flows) earn.set(f.to, (earn.get(f.to) ?? 0) + f.amount);
  const offChain = story.flows.filter((f) => !f.onChain);
  const bi = rows - 1;
  return (
    <svg viewBox={`0 0 360 ${H}`} className="w-full max-w-[420px]" role="img" aria-label="How the money flows up the team">
      {ch.map((c, i) => (i ? <line key={`l${c.id}`} x1={x0} y1={y(i - 1)} x2={x0} y2={y(i)} stroke="#94a3b8" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" /> : null))}
      {ch.map((c, i) => {
        const col = c.side === "L" ? C.L : c.side === "R" ? C.R : c.side === "M" ? C.M : C.T;
        const amt = earn.get(c.id);
        return (
          <g key={c.id} className="mlb-pop" style={{ animationDelay: `${i * 90}ms` }}>
            <circle cx={x0} cy={y(i)} r="22" fill={col} stroke="#fff" strokeWidth="3" />
            <text x={x0} y={y(i) + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff">{c.name.slice(0, 5)}</text>
            {c.side && <text x={x0 - 30} y={y(i) + 4} textAnchor="end" fontSize="11" fontWeight="700" fill={col}>{c.side === "L" ? "left" : c.side === "R" ? "right" : "mid"}</text>}
            {i === bi && <text x={x0 + 32} y={y(i) + 4} fontSize="12" fontWeight="700" fill="#0f172a">joins</text>}
            {amt ? (
              <g>
                <rect x={x0 + 32} y={y(i) - 14} width="96" height="28" rx="14" fill="#12b76a" />
                <text x={x0 + 80} y={y(i) + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff">+ {inr(amt)}</text>
              </g>
            ) : i !== bi ? <text x={x0 + 32} y={y(i) + 4} fontSize="11" fill="#8e96a8">no income</text> : null}
          </g>
        );
      })}
      {story.flows.filter((f) => f.onChain).map((f, k) => {
        const ti = ch.findIndex((c) => c.id === f.to);
        const p = `M${x0} ${y(bi)} L${x0} ${y(ti)}`;
        return (
          <circle key={k} r="6" fill="#ffb020" stroke="#b45309" strokeWidth="1.5">
            <animateMotion dur="2.2s" begin={`${(k * 0.35).toFixed(2)}s`} repeatCount="indefinite" path={p} />
            <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.85;1" dur="2.2s" begin={`${(k * 0.35).toFixed(2)}s`} repeatCount="indefinite" />
          </circle>
        );
      })}
      {offChain.slice(0, 3).map((f, k) => (
        <g key={`o${k}`}>
          <rect x="200" y={y(bi) - 24 - k * 34} width="150" height="28" rx="14" fill="#12b76a" opacity=".92" />
          <text x="275" y={y(bi) - 5 - k * 34} textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">{f.name} + {inr(f.amount)}</text>
          <circle r="5" fill="#ffb020" stroke="#b45309"><animateMotion dur="2.4s" repeatCount="indefinite" path={`M${x0} ${y(bi)} L200 ${y(bi) - 10 - k * 34}`} /></circle>
        </g>
      ))}
    </svg>
  );
}

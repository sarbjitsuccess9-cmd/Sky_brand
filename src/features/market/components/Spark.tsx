import { DAY, type Pt } from "../shared";

/** Tiny server-rendered area sparkline (the compact card). Decorative: the numbers beside it carry the meaning. */
export function Spark({ points, days = 7, tone = "light", className = "h-14 w-full" }: { points: Pt[]; days?: number; tone?: "light" | "dark"; className?: string }) {
  const last = points[points.length - 1];
  if (!last) return null;
  const vis = points.filter((p) => p.t >= last.t - days * DAY);
  if (vis.length < 2) return null;
  const W = 240, H = 56, pad = 3;
  const lo = Math.min(...vis.map((p) => p.v)), hi = Math.max(...vis.map((p) => p.v));
  const span = Math.max(1e-6, hi - lo);
  const stride = Math.max(1, Math.ceil(vis.length / 120));
  const pts = vis.filter((_, i) => i % stride === 0 || i === vis.length - 1);
  const t0 = pts[0]!.t, t1 = pts[pts.length - 1]!.t;
  const X = (t: number) => pad + ((t - t0) / Math.max(1, t1 - t0)) * (W - pad * 2);
  const Y = (v: number) => H - pad - ((v - lo) / span) * (H - pad * 2);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
  const col = tone === "dark" ? "#22d3ee" : "#1463ff";
  const id = `mk-sp-${tone}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} preserveAspectRatio="none" aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={col} stopOpacity={tone === "dark" ? 0.35 : 0.22} /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${X(t1).toFixed(1)},${H} L${X(t0).toFixed(1)},${H} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={col} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

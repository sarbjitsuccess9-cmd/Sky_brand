import { cn } from "@/lib/utils";

/** Tiny inline trend line (server-safe SVG). Colour follows `text-*` on the wrapper via currentColor. */
export function Sparkline({ values, className, label = "Trend" }: { values: number[]; className?: string; label?: string }) {
  const W = 120;
  const H = 36;
  const pad = 2;
  if (values.length < 2 || values.every((v) => v === 0))
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className={cn("h-9 w-full text-faint/50", className)} role="img" aria-label={`${label}: no activity`} preserveAspectRatio="none">
        <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 4" strokeLinecap="round" />
      </svg>
    );
  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const x = (i: number) => pad + (i / (values.length - 1)) * (W - pad * 2);
  const y = (v: number) => H - pad - ((v - min) / span) * (H - pad * 2);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(values.length - 1).toFixed(1)},${H - pad} L${x(0).toFixed(1)},${H - pad} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn("h-9 w-full text-brand", className)} role="img" aria-label={`${label}: ${values.length} points, latest ${values[values.length - 1]}`} preserveAspectRatio="none">
      <path d={area} fill="currentColor" opacity="0.12" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

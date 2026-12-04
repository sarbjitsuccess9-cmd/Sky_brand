import { cn } from "@/lib/utils";

/** Tiny daily bar chart (server-safe SVG). `values` oldest → newest. */
export function MiniChart({ values, labels, className, height = 56 }: { values: number[]; labels?: string[]; className?: string; height?: number }) {
  const max = Math.max(1, ...values);
  const w = 100 / Math.max(1, values.length);
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className={cn("w-full", className)} style={{ height }} role="img" aria-label="Daily trend">
      {values.map((v, i) => {
        const h = Math.max(1.5, (v / max) * (height - 4));
        return (
          <rect key={i} x={i * w + w * 0.15} y={height - h} width={w * 0.7} height={h} rx={0.8} fill="currentColor" opacity={i === values.length - 1 ? 1 : 0.55}>
            <title>{`${labels?.[i] ?? ""} ${v.toLocaleString("en-IN")}`}</title>
          </rect>
        );
      })}
    </svg>
  );
}

import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Read-only stars with fractional fill (4.3 fills 4 stars and 30% of the 5th). */
export function Stars({ value, size = 16, className }: { value: number; size?: number; className?: string }) {
  const pct = Math.max(0, Math.min(5, value)) * 20;
  const row = (cls: string) => (
    <span className="flex">
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} style={{ width: size, height: size }} className={cn("shrink-0", cls)} aria-hidden />
      ))}
    </span>
  );
  return (
    <span role="img" aria-label={`${value.toFixed(1)} out of 5 stars`} className={cn("relative inline-block", className)}>
      {row("text-line fill-line")}
      <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${pct}%` }}>
        {row("text-gold fill-gold")}
      </span>
    </span>
  );
}

/** Small inline "★ 4.6 (128)" for cards and directories. */
export function RatingChip({ avg, count, className }: { avg: number; count: number; className?: string }) {
  if (!count) return <span className={cn("text-[12px] text-faint", className)}>No reviews yet</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[12px] text-muted", className)}>
      <Star className="size-3.5 fill-gold text-gold" aria-hidden />
      <b className="text-ink">{avg.toFixed(1)}</b>({count.toLocaleString("en-IN")})
    </span>
  );
}

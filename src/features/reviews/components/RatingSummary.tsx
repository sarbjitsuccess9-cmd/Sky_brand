import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { getSummary } from "../summary";
import type { Summary, TargetRef } from "../types";
import { Stars } from "./Stars";

/** Bars + average for one target. Pass `summary` when you already have it, or `target` to fetch it. */
export async function RatingSummary({ target, summary, title = "What customers say", className }: { target?: TargetRef; summary?: Summary | null; title?: string; className?: string }) {
  const s = summary !== undefined ? summary : target ? await getSummary(target.type, target.id, target.role) : null;
  if (!s || !s.count) {
    return (
      <div className={cn("rounded-2xl border border-dashed border-line p-5 text-center", className)}>
        <p className="text-[14px] font-semibold">No reviews yet</p>
        <p className="mt-1 text-[13px] text-muted">Be the first — verified customers can rate their experience.</p>
      </div>
    );
  }
  const max = Math.max(1, ...s.dist);
  return (
    <section aria-label={title} className={cn("grid gap-5 rounded-2xl border border-line bg-white p-5 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8", className)}>
      <div className="text-center sm:text-left">
        <p className="font-display text-5xl font-extrabold leading-none tracking-[-0.04em]">{s.avg.toFixed(1)}</p>
        <Stars value={s.avg} size={18} className="mt-2" />
        <p className="mt-1 text-[12.5px] text-muted">{s.count.toLocaleString("en-IN")} verified {s.count === 1 ? "review" : "reviews"}</p>
        {s.count >= 3 && s.avg >= 4 && (
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-ok/10 px-2.5 py-1 text-[11px] font-bold text-ok">
            <BadgeCheck className="size-3.5" /> Rated by customers
          </span>
        )}
      </div>
      <ul className="space-y-1.5">
        {[5, 4, 3, 2, 1].map((n) => (
          <li key={n} className="flex items-center gap-2 text-[12.5px]">
            <span className="w-8 shrink-0 text-muted">{n} ★</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-mist">
              <span className="block h-full rounded-full bg-gold transition-[width] duration-700" style={{ width: `${(s.dist[n - 1]! / max) * 100}%` }} />
            </span>
            <span className="w-8 shrink-0 text-right tabular-nums text-muted">{s.dist[n - 1]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Compact "Rated by customers" badge for a card or storefront header (renders nothing without enough reviews). */
export function RatedBadge({ summary, className }: { summary: Summary | null | undefined; className?: string }) {
  if (!summary || summary.count < 3 || summary.avg < 4) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-ok/10 px-2.5 py-1 text-[11px] font-bold text-ok", className)}>
      <BadgeCheck className="size-3.5" /> Rated by customers
    </span>
  );
}

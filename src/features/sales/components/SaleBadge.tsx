import { BadgePercent } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { SaleBadgeInfo } from "../queries";

/** Small pill for a product tile: "Sale live · ₹…" or "In upcoming sale · 18 Dec". Server-safe. */
export function SaleBadge({ info, className = "" }: { info: SaleBadgeInfo | undefined; className?: string }) {
  if (!info) return null;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-gold/20 px-2.5 py-1 text-[11px] font-bold text-ink ${className}`}>
      <BadgePercent className="size-3.5" /> {info.live ? "In live sale" : `In upcoming sale · ${formatDate(info.startsAt, { day: "numeric", month: "short" })}`}
    </span>
  );
}

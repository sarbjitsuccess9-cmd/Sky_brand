import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { formatCompact } from "@/lib/format";
import { cn } from "@/lib/utils";
import { can } from "../../access";
import { kpis, type Kpi } from "../../dashboard";
import { Sparkline } from "../Sparkline";

function Delta({ k }: { k: Kpi }) {
  if (k.deltaPct === null) return null;
  const up = k.deltaPct > 0;
  const flat = k.deltaPct === 0;
  const good = flat ? null : k.good === "down" ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold", good === null ? "bg-mist text-muted" : good ? "bg-ok/10 text-ok" : "bg-sale/10 text-sale")} title="Last 30 days compared with the 30 days before">
      <Icon className="size-3" />
      {Math.abs(k.deltaPct)}%
    </span>
  );
}

/** The headline numbers, each with a 30-day sparkline and a trend badge against the 30 days before. Tiles the staff member cannot view are left out. */
export async function KpiStrip() {
  const all = await kpis();
  const perms = await Promise.all(all.map((k) => can(k.module, "view")));
  const shown = all.filter((_, i) => perms[i]);
  if (!shown.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {shown.map((k) => (
        <Link key={k.id} href={k.href} className="group relative block min-w-0 overflow-hidden rounded-2xl border border-line bg-white p-4 transition hover:border-ink/15 hover:shadow-card">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 text-[12px] font-medium leading-tight text-muted">{k.label}</p>
            <Delta k={k} />
          </div>
          <p className="mt-2 font-display text-[24px] font-bold leading-none tracking-tight tabular-nums text-ink sm:text-[26px]">
            {k.kind === "inr" ? `₹${formatCompact(k.value)}` : k.value.toLocaleString("en-IN")}
          </p>
          <div className={cn("mt-2", k.tone === "ok" ? "text-ok" : k.tone === "warn" ? "text-warn" : k.tone === "sale" ? "text-sale" : "text-brand")}>
            {k.series ? <Sparkline values={k.series.slice(-30)} label={k.label} /> : <div className="h-9" aria-hidden />}
          </div>
          <p className="mt-1 truncate text-[11.5px] text-muted" title={k.hint}>{k.hint}</p>
        </Link>
      ))}
    </div>
  );
}

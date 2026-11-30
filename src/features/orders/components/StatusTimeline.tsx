import { Check, Home, Package, PackageCheck, ShoppingBag, Truck, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { ORDER_STATUS } from "../status";

type Log = { status: string; notes: string | null; date_created: string };

const STEPS = [
  { s: 0, label: "Order placed", icon: ShoppingBag },
  { s: 1, label: "Confirmed", icon: Check },
  { s: 2, label: "Packed", icon: Package },
  { s: 3, label: "Shipped", icon: Truck },
  { s: 4, label: "Delivered", icon: Home },
];

/** order_status_log.status may hold a code ("3") or a label ("shipped") depending on who wrote it. */
function logCode(v: string): number {
  const n = Number.parseInt(v, 10);
  if (Number.isFinite(n)) return n;
  const hit = Object.entries(ORDER_STATUS).find(([, x]) => x.label.toLowerCase() === v.trim().toLowerCase());
  return hit ? Number(hit[0]) : -1;
}

export function StatusTimeline({ status, placedAt, log = [], dark }: { status: number; placedAt: string; log?: Log[]; dark?: boolean }) {
  const when = (s: number) => {
    const hit = [...log].reverse().find((l) => logCode(l.status) === s);
    if (hit) return hit.date_created;
    return s === 0 ? placedAt : null;
  };
  if (status === 5 || status === 6) {
    const at = when(status);
    return (
      <div className={cn("flex items-start gap-3 rounded-2xl p-4", dark ? "bg-white/5" : "bg-sale/5")}>
        <XCircle className="mt-0.5 size-5 text-sale" />
        <div>
          <p className="font-semibold">{status === 5 ? "This order was cancelled" : "This order was returned"}</p>
          <p className={cn("text-[13px]", dark ? "text-white/60" : "text-muted")}>
            {at ? formatDate(at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""} · Any payment made is refunded to the original method within 5–7 working days.
          </p>
        </div>
      </div>
    );
  }
  return (
    <ol className="relative grid grid-cols-5 gap-1">
      <span className={cn("absolute left-[10%] right-[10%] top-5 h-0.5", dark ? "bg-white/10" : "bg-line")} aria-hidden />
      <span
        className="absolute left-[10%] top-5 h-0.5 bg-gradient-to-r from-brand to-glow transition-all duration-700"
        style={{ width: `${(Math.min(status, 4) / 4) * 80}%` }}
        aria-hidden
      />
      {STEPS.map(({ s, label, icon: Icon }) => {
        const done = status >= s;
        const current = status === s;
        const at = when(s);
        return (
          <li key={s} className="relative flex flex-col items-center text-center">
            <span
              className={cn(
                "relative z-10 grid size-10 place-items-center rounded-full ring-4 transition",
                done ? "bg-brand text-white" : dark ? "bg-night-3 text-white/40" : "bg-mist text-faint",
                dark ? "ring-night-2" : "ring-white",
                current && "animate-pulse-ring",
              )}
            >
              {s === 4 && done ? <PackageCheck className="size-5" /> : <Icon className="size-[18px]" />}
            </span>
            <span className={cn("mt-2 text-[12px] font-semibold leading-tight sm:text-[13px]", !done && (dark ? "text-white/40" : "text-faint"))}>{label}</span>
            {at && done && <span className={cn("mt-0.5 hidden text-[11px] sm:block", dark ? "text-white/50" : "text-muted")}>{formatDate(at, { day: "numeric", month: "short" })}</span>}
          </li>
        );
      })}
    </ol>
  );
}

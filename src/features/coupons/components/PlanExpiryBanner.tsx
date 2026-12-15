import Link from "next/link";
import { AlertTriangle, CalendarClock, Hourglass } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getPlanState } from "../expiry";

/**
 * "Your plan is ending / has ended" strip with a renew button. Mounted in the Engine, Seller Hub and network shells.
 * Only Business Engine accounts have a timed plan today, so for any other role this renders nothing (and runs no query).
 */
export async function PlanExpiryBanner({ role, id, className }: { role: string; id: number; className?: string }) {
  if (role !== "entrepreneur") return null;
  if (!(await flag("plan_expiry_banner", true))) return null;
  const st = await getPlanState(id);
  if (!st || st.phase === "ok" || st.daysLeft === null) return null;

  const free = st.kind === "trial" || st.kind === "free";
  const granted = st.kind === "grant";
  const noun = st.kind === "trial" ? "free trial" : free ? "free months" : granted ? `${st.planName} access` : `${st.planName} plan`;
  const when = st.endDate ? formatDate(st.endDate) : "";
  const href = `/engine/billing/renew${st.renewable ? `?plan=${st.renewPlanId}` : ""}`;

  let tone: "warn" | "sale" = "warn";
  let Icon = CalendarClock;
  let title = "";
  let body = "";
  if (st.phase === "expiring") {
    const d = st.daysLeft;
    title = d <= 0 ? `Your ${noun} ends today` : d === 1 ? `Your ${noun} ends tomorrow` : `Your ${noun} ends in ${d} days`;
    body = free ? `Pay before ${when} to keep going without a gap — the days you have left carry over.` : `Renew before ${when} and your days carry over. Nothing is lost.`;
  } else if (st.phase === "grace") {
    tone = "sale";
    Icon = Hourglass;
    title = `Your ${noun} ended on ${when}`;
    body = `Everything still works for ${st.graceLeft} more day${st.graceLeft === 1 ? "" : "s"}. Renew now so nothing switches off.`;
  } else {
    tone = "sale";
    Icon = AlertTriangle;
    title = `Your ${st.renewPlanId[0]!.toUpperCase()}${st.renewPlanId.slice(1)} plan has ended`;
    body = `You're on ${st.planName} for now. Renew to switch your tools back on — your data is safe.`;
  }

  return (
    <div role="status" className={cn("mb-4 flex flex-wrap items-center gap-3 rounded-2xl border p-3.5 sm:p-4", tone === "warn" ? "border-warn/30 bg-warn/10" : "border-sale/30 bg-sale/10", className)} data-plan-banner={st.phase}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tone === "warn" ? "bg-warn/20 text-warn" : "bg-sale/15 text-sale")}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-[14.5px] font-semibold text-ink">{title}</p>
        <p className="text-[12.5px] text-muted">{body}</p>
      </div>
      <Link href={st.renewable ? href : "/engine/billing"} className={cn("inline-flex h-10 shrink-0 items-center rounded-full px-5 text-[13px] font-semibold text-white transition active:scale-[0.97]", tone === "warn" ? "bg-ink hover:bg-brand" : "bg-sale hover:bg-ink")}>
        {st.renewable ? "Renew now" : "Talk to us"}
      </Link>
    </div>
  );
}

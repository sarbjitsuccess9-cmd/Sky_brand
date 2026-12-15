import Link from "next/link";
import { AlertTriangle, CalendarClock, Hourglass } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { flag } from "@/features/admin/flags";
import { PageHeader, Panel, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { CouponTabs } from "@/features/coupons/admin/CouponTabs";
import { ExpiryRowActions, ExpirySettingsForm, RunNowForm } from "@/features/coupons/admin/Forms";
import { expiryList, pendingDowngrades, salePlans } from "@/features/coupons/admin/queries";
import { expirySettings } from "@/features/coupons/expiry";
import { getSetting } from "@/lib/settings";

export const metadata = { title: "Plan expiry" };

function List({ rows, canEdit, empty }: { rows: Awaited<ReturnType<typeof expiryList>>; canEdit: boolean; empty: string }) {
  return (
    <Table head={<><th className={th}>Business</th><th className={th}>Plan</th><th className={th}>Ends</th><th className={th}>Override</th></>}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td className={td}><Link href={`/admin/entrepreneurs/${r.id}`} className="font-semibold text-brand hover:underline">{r.name}</Link><p className="text-[12px] text-muted">{r.email}</p></td>
          <td className={td}><span className="capitalize">{r.lapsed ? `${r.plan} (was ${r.prev_plan ?? "?"})` : r.plan}</span></td>
          <td className={td}>{r.ends ?? "—"} <span className="text-[12px] text-muted">{r.days_left === null ? "" : r.days_left >= 0 ? `(${r.days_left}d left)` : `(${-r.days_left}d ago)`}</span></td>
          <td className={td}>{canEdit && <ExpiryRowActions id={r.id} lapsed={!!r.lapsed} prevPlan={r.prev_plan} />}</td>
        </tr>
      ))}
      {rows.length === 0 && <tr><td className={`${td} text-muted`} colSpan={4}>{empty}</td></tr>}
    </Table>
  );
}

export default async function ExpiryPage() {
  await requirePermission("plans", "view");
  const s = await expirySettings();
  const [soon, grace, lapsed, pending, plans, canEdit, auto, rate] = await Promise.all([
    expiryList("soon", s.grace, 14), expiryList("grace", s.grace), expiryList("lapsed", s.grace), pendingDowngrades(s.grace, s.downgradeTo), salePlans(), can("plans", "edit"), flag("plan_auto_downgrade", true), getSetting("coupon_rate_limit", "12"),
  ]);
  const plansAll = [...plans, ...(plans.some((p) => p.plan_id === s.downgradeTo) ? [] : [{ plan_id: s.downgradeTo, plan_name: s.downgradeTo[0]!.toUpperCase() + s.downgradeTo.slice(1) }])];
  return (
    <div>
      <PageHeader title="Plan expiry" description="Plans that are ending, in their grace days, or already downgraded — with an override for each. Reminders (3 days, 1 day, ended) go out from the notification sweep with a link to the renewal page." actions={canEdit ? <RunNowForm /> : undefined} />
      <CouponTabs active="expiry" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ending in 14 days" value={soon.length} icon={<CalendarClock className="size-4" />} tone="warn" />
        <StatCard label="In grace" value={grace.length} hint={`${s.grace} grace day${s.grace === 1 ? "" : "s"}`} icon={<Hourglass className="size-4" />} tone="sale" />
        <StatCard label="Downgraded" value={lapsed.length} icon={<AlertTriangle className="size-4" />} tone="dark" />
        <StatCard label="Next job run would downgrade" value={pending} hint={auto ? "auto-downgrade is on" : "auto-downgrade switch is OFF (Feature switches)"} tone={auto ? "brand" : "warn"} />
      </div>
      <Panel title="Settings" className="mb-5">
        {canEdit ? <ExpirySettingsForm grace={s.grace} banner={s.bannerDays} to={s.downgradeTo} rate={Number(rate) || 12} plans={plansAll} /> : <p className="text-[13px] text-muted">Grace {s.grace} days · downgrade to {s.downgradeTo}.</p>}
        <p className="mt-2 text-[12px] text-muted">Turn the whole downgrade step on or off in <Link href="/admin/flags" className="font-semibold text-brand">Feature switches</Link> (<code>plan_auto_downgrade</code>). Negotiated plans (Empire, "let's talk") are never downgraded by the job.</p>
      </Panel>
      <h2 className="mb-2 text-sm font-semibold">Ending soon</h2>
      <List rows={soon} canEdit={canEdit} empty="Nothing ends in the next 14 days." />
      <h2 className="mb-2 mt-6 text-sm font-semibold">Ended — in grace</h2>
      <List rows={grace} canEdit={canEdit} empty="Nobody is in their grace days." />
      <h2 className="mb-2 mt-6 text-sm font-semibold">Downgraded (waiting for a renewal)</h2>
      <List rows={lapsed} canEdit={canEdit} empty="Nobody has been downgraded." />
      <p className="mt-3 text-[12px] text-faint"><Badge tone="muted">Tip</Badge> "Restore" switches the old plan back on for N days without a payment; a normal renewal restores it automatically.</p>
    </div>
  );
}

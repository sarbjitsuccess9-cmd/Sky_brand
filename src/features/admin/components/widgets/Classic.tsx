import Link from "next/link";
import { ArrowUpRight, Briefcase, FileCheck2, MessageSquare, Package, ShoppingCart, Store, TimerReset, UserPlus } from "lucide-react";
import { ordersByDay, orderStatusCounts, recentActivity, signupsByWeek, topStores } from "../../queries";
import { recentStaffActions } from "../../dashboard";
import { ORDER_STATUS } from "@/features/orders/status";
import { formatINR, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Panel, Thumb } from "../AdminUI";
import { AreaBarChart, StackedBars } from "../Charts";

const ACT_ICON = { order: ShoppingCart, signup: UserPlus, document: FileCheck2, message: MessageSquare, lead: Briefcase } as const;
const ACT_TONE = { order: "bg-brand-50 text-brand", signup: "bg-ok/10 text-ok", document: "bg-warn/10 text-warn", message: "bg-violet/10 text-violet", lead: "bg-glow/15 text-cyan-700" } as const;

export async function OrdersTrend() {
  const days = await ordersByDay(30);
  return (
    <Panel title="Orders & GMV — last 30 days" action={<Link href="/admin/orders" className="text-[12px] font-semibold text-brand">All orders →</Link>} className="h-full">
      <AreaBarChart
        points={days.map((d) => ({ label: new Date(`${d.d}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), line: d.gmv, bar: d.orders }))}
        lineLabel="GMV"
        barLabel="Orders"
      />
    </Panel>
  );
}

export async function Signups() {
  const weeks = await signupsByWeek(12);
  return (
    <Panel title="Sign-ups per week" action={<span className="text-[12px] text-muted">last 12 weeks</span>} className="h-full">
      <StackedBars points={weeks.map((w) => ({ label: w.label, a: w.entrepreneurs, b: w.customers }))} aLabel="Entrepreneurs" bLabel="Shoppers" />
    </Panel>
  );
}

export async function Pipeline() {
  const statusCounts = await orderStatusCounts();
  const total = Object.values(statusCounts).reduce((a, b) => a + b, 0) || 1;
  return (
    <Panel title="Order pipeline · all time" action={<Link href="/admin/orders" className="text-[12px] font-semibold text-brand">Manage →</Link>} className="h-full">
      <ul className="space-y-2.5">
        {Object.entries(ORDER_STATUS).map(([code, st]) => {
          const n = statusCounts[code] ?? 0;
          const pct = Math.round((n / total) * 100);
          const bar = { warn: "bg-warn", brand: "bg-brand", ok: "bg-ok", sale: "bg-sale", muted: "bg-faint" }[st.tone];
          return (
            <li key={code}>
              <Link href={`/admin/orders?status=${code}`} className="group grid grid-cols-[88px_1fr_44px] items-center gap-3 text-[13px]">
                <span className="font-medium text-ink group-hover:text-brand">{st.label}</span>
                <span className="h-2 overflow-hidden rounded-full bg-mist"><span className={cn("block h-full rounded-full", bar)} style={{ width: `${Math.max(pct, n ? 3 : 0)}%` }} /></span>
                <span className="text-right font-mono text-[12px] tabular-nums text-muted">{n}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export async function Activity() {
  const activity = await recentActivity(10);
  return (
    <Panel title="Recent activity" bodyClass="p-0" className="h-full">
      <ul className="divide-y divide-line">
        {activity.map((a, i) => {
          const Icon = ACT_ICON[a.kind] ?? Store;
          return (
            <li key={`${a.kind}-${i}`}>
              <Link href={a.href} className="group flex items-center gap-3 px-4 py-2.5 transition hover:bg-mist/60">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl", ACT_TONE[a.kind])}><Icon className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{a.title}</p>
                  <p className="truncate text-[12px] text-muted">{a.detail}</p>
                </div>
                <span className="shrink-0 text-[11px] text-faint">{timeAgo(a.at)}</span>
                <ArrowUpRight className="size-3.5 shrink-0 text-faint opacity-0 transition group-hover:opacity-100" />
              </Link>
            </li>
          );
        })}
        {activity.length === 0 && <li className="p-4 text-sm text-muted">Nothing has happened yet.</li>}
      </ul>
    </Panel>
  );
}

export async function TopStores() {
  const stores = await topStores(5);
  return (
    <Panel title="Top storefronts · 30 days" action={<Link href="/admin/entrepreneurs" className="text-[12px] font-semibold text-brand">All →</Link>} bodyClass="p-0" className="h-full">
      {stores.length === 0 ? (
        <p className="p-4 text-sm text-muted">No storefront sales in the last 30 days yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {stores.map((st, i) => (
            <li key={st.id}>
              <Link href={`/admin/entrepreneurs/${st.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-mist/60">
                <span className="w-4 text-center font-mono text-[12px] text-faint">{i + 1}</span>
                <Thumb src={st.profile_image} className="size-9 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{st.business_name}</p>
                  <p className="text-[12px] text-muted">{st.orders} orders</p>
                </div>
                <span className="font-display text-[15px] font-bold tabular-nums">{formatINR(st.revenue)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export async function StaffActivity() {
  const rows = await recentStaffActions(8);
  return (
    <Panel title="What staff changed lately" action={<Link href="/admin/audit" className="text-[12px] font-semibold text-brand">Audit log →</Link>} bodyClass="p-0" className="h-full">
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-muted">No admin changes recorded yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-mist font-mono text-[10px] font-bold uppercase text-muted">{(r.staff_name ?? "?").slice(0, 2)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{r.detail || r.action}</p>
                <p className="truncate text-[12px] text-muted">{r.staff_name ?? "System"} · {r.action}</p>
              </div>
              <span className="shrink-0 text-[11px] text-faint">{timeAgo(r.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const LINKS = [
  { href: "/admin/banners", label: "Home banners", icon: Package, note: "Hero, spotlight & adverts", module: "products" },
  { href: "/admin/plans", label: "Plans & free trial", icon: TimerReset, note: "Pricing and trial length", module: "plans" },
  { href: "/admin/business-types", label: "Business types", icon: Store, note: "What the wizard offers", module: "settings" },
  { href: "/admin/tutorials", label: "Tutorials", icon: FileCheck2, note: "Learning centre content", module: "tutorials" },
];
export { LINKS as QUICK_LINKS };

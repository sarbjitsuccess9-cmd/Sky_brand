import Link from "next/link";
import {
  ArrowUpRight,
  Briefcase,
  CalendarClock,
  FileCheck2,
  IndianRupee,
  MessageSquare,
  Package,
  ShoppingCart,
  Store,
  TimerReset,
  UserPlus,
  Users,
} from "lucide-react";
import { orderStatusCounts, overviewStats, ordersByDay, recentActivity, signupsByWeek, topStores } from "@/features/admin/queries";
import { ORDER_STATUS } from "@/features/orders/status";
import { PageHeader, Panel, StatCard, Thumb } from "@/features/admin/components/AdminUI";
import { AreaBarChart, StackedBars } from "@/features/admin/components/Charts";
import { formatCompact, formatINR, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Overview" };

const ACT_ICON = { order: ShoppingCart, signup: UserPlus, document: FileCheck2, message: MessageSquare, lead: Briefcase } as const;
const ACT_TONE = { order: "bg-brand-50 text-brand", signup: "bg-ok/10 text-ok", document: "bg-warn/10 text-warn", message: "bg-violet/10 text-violet", lead: "bg-glow/15 text-cyan-700" } as const;

export default async function AdminOverview() {
  const [s, days, weeks, activity, stores, statusCounts] = await Promise.all([
    overviewStats(),
    ordersByDay(30),
    signupsByWeek(12),
    recentActivity(11),
    topStores(5),
    orderStatusCounts(),
  ]);
  const totalOrders = Object.values(statusCounts).reduce((a, b) => a + b, 0) || 1;
  const growth = s.gmv_prev_30 > 0 ? Math.round(((s.gmv_30 - s.gmv_prev_30) / s.gmv_prev_30) * 100) : null;
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div>
      <PageHeader
        eyebrow={today}
        title="Platform overview"
        description="Marketplace and Business Engine at a glance — last 30 days unless noted."
        actions={
          <>
            <Link href="/admin/documents" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">
              Review documents {s.docs_pending > 0 && <span className="rounded-full bg-warn px-1.5 text-[11px] text-white">{s.docs_pending}</span>}
            </Link>
            <Link href="/admin/products" className="inline-flex h-10 items-center rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600">
              Add a product
            </Link>
          </>
        }
      />

      {/* Action-needed strip */}
      {(s.docs_pending > 0 || s.messages_unread > 0 || s.meetings_requested > 0 || s.leads_open > 0 || s.orders_pending > 0) && (
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { n: s.orders_pending, label: "orders waiting", href: "/admin/orders?status=0", icon: ShoppingCart },
            { n: s.docs_pending, label: "documents to review", href: "/admin/documents?status=pending", icon: FileCheck2 },
            { n: s.messages_unread, label: "unread messages", href: "/admin/messages", icon: MessageSquare },
            { n: s.meetings_requested, label: "meetings to confirm", href: "/admin/meetings?status=requested", icon: CalendarClock },
            { n: s.leads_open, label: "new leads", href: "/admin/leads?status=new", icon: Briefcase },
          ].map(({ n, label, href, icon: Icon }) => (
            <Link
              key={label}
              href={href}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-[13px] transition",
                n > 0 ? "border-warn/30 bg-warn/5 text-ink hover:border-warn" : "border-line bg-white text-muted",
              )}
            >
              <Icon className={cn("size-4", n > 0 ? "text-warn" : "text-faint")} />
              <span className="font-display text-lg font-bold tabular-nums">{n}</span>
              <span className="truncate">{label}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="GMV · 30 days"
          value={`₹${formatCompact(s.gmv_30)}`}
          hint={
            growth === null ? (
              `All time ₹${formatCompact(s.gmv_all)}`
            ) : (
              <span className={growth >= 0 ? "text-ok" : "text-sale"}>
                {growth >= 0 ? "▲" : "▼"} {Math.abs(growth)}% vs previous 30 days
              </span>
            )
          }
          icon={<IndianRupee className="size-4" />}
          href="/admin/orders"
        />
        <StatCard label="Orders" value={s.orders_30} hint={`${s.orders_today} today · AOV ${formatINR(s.aov_30)}`} icon={<ShoppingCart className="size-4" />} href="/admin/orders" />
        <StatCard
          label="Entrepreneurs"
          value={s.entrepreneurs}
          hint={`+${s.entrepreneurs_30} this month · ${s.storefronts_live} live stores`}
          icon={<Users className="size-4" />}
          tone="ok"
          href="/admin/entrepreneurs"
        />
        <StatCard
          label="Trials ending ≤ 14 days"
          value={s.trials_expiring}
          hint={`${s.trials_active} active free trials`}
          icon={<TimerReset className="size-4" />}
          tone={s.trials_expiring > 0 ? "warn" : "brand"}
          href="/admin/entrepreneurs?trial=expiring"
        />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Orders & GMV — last 30 days" action={<Link href="/admin/orders" className="text-[12px] font-semibold text-brand">All orders →</Link>}>
          <AreaBarChart
            points={days.map((d) => ({ label: new Date(`${d.d}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), line: d.gmv, bar: d.orders }))}
            lineLabel="GMV"
            barLabel="Orders"
          />
        </Panel>
        <Panel title="Sign-ups per week" action={<span className="text-[12px] text-muted">last 12 weeks</span>}>
          <StackedBars points={weeks.map((w) => ({ label: w.label, a: w.entrepreneurs, b: w.customers }))} aLabel="Entrepreneurs" bLabel="Shoppers" />
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
            <div>
              <p className="font-display text-lg font-bold">{s.customers}</p>
              <p className="text-[11px] text-muted">Shoppers</p>
            </div>
            <div>
              <p className="font-display text-lg font-bold">{s.products_live}</p>
              <p className="text-[11px] text-muted">Live products</p>
            </div>
            <div>
              <p className="font-display text-lg font-bold">{s.storefronts_live}</p>
              <p className="text-[11px] text-muted">Storefronts</p>
            </div>
          </div>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1fr_1.4fr]">
        <div className="flex min-w-0 flex-col gap-3">
        <Panel title="Top storefronts · 30 days" action={<Link href="/admin/entrepreneurs" className="text-[12px] font-semibold text-brand">All →</Link>} bodyClass="p-0">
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

        <Panel title="Order pipeline · all time" action={<Link href="/admin/orders" className="text-[12px] font-semibold text-brand">Manage →</Link>}>
          <ul className="space-y-2.5">
            {Object.entries(ORDER_STATUS).map(([code, st]) => {
              const n = statusCounts[code] ?? 0;
              const pct = Math.round((n / totalOrders) * 100);
              const bar = { warn: "bg-warn", brand: "bg-brand", ok: "bg-ok", sale: "bg-sale", muted: "bg-faint" }[st.tone];
              return (
                <li key={code}>
                  <Link href={`/admin/orders?status=${code}`} className="group grid grid-cols-[88px_1fr_44px] items-center gap-3 text-[13px]">
                    <span className="font-medium text-ink group-hover:text-brand">{st.label}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-mist">
                      <span className={cn("block h-full rounded-full", bar)} style={{ width: `${Math.max(pct, n ? 3 : 0)}%` }} />
                    </span>
                    <span className="text-right font-mono text-[12px] tabular-nums text-muted">{n}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>
        </div>

        <Panel title="Recent activity" bodyClass="p-0">
          <ul className="divide-y divide-line">
            {activity.map((a, i) => {
              const Icon = ACT_ICON[a.kind] ?? Store;
              return (
                <li key={`${a.kind}-${i}`}>
                  <Link href={a.href} className="group flex items-center gap-3 px-4 py-2.5 transition hover:bg-mist/60">
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl", ACT_TONE[a.kind])}>
                      <Icon className="size-4" />
                    </span>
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
          </ul>
        </Panel>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { href: "/admin/banners", label: "Home banners", icon: Package, note: "Hero, spotlight & adverts" },
          { href: "/admin/plans", label: "Plans & free trial", icon: TimerReset, note: "Pricing and trial length" },
          { href: "/admin/business-types", label: "Business types", icon: Store, note: "What the wizard offers" },
          { href: "/admin/tutorials", label: "Tutorials", icon: FileCheck2, note: "Learning centre content" },
        ].map(({ href, label, icon: Icon, note }) => (
          <Link key={href} href={href} className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 transition hover:border-ink/15 hover:shadow-card">
            <span className="grid size-9 place-items-center rounded-xl bg-mist text-ink transition group-hover:bg-ink group-hover:text-white">
              <Icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold">{label}</span>
              <span className="block truncate text-[12px] text-muted">{note}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

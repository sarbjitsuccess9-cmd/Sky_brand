import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Eye,
  FileCheck2,
  IndianRupee,
  MessageCircle,
  Package,
  Paintbrush,
  PlusCircle,
  ShoppingBag,
  Users,
} from "lucide-react";
import { getEngine, unreadTeamMessages } from "@/features/engine/shared/context";
import { OrderStatusBadge, Panel, ProgressBar, QuickLink, StatCard } from "@/features/engine/shared/ui";
import { AreaChart } from "@/features/engine/shared/Charts";
import { listMyOrders, periodTotals, repeatCustomers, revenueSeries, topProducts } from "@/features/engine/orders/queries";
import { nextMeeting, setupCounts } from "@/features/engine/dashboard/queries";
import { listStorefronts } from "@/features/catalog/queries";
import { parseSettings } from "@/features/storefront/types";
import { isOnTrial, planDaysLeft } from "@/features/accounts/entrepreneurs";
import { EmptyState, Img } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { formatCompact, formatDate, formatINR, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

function pct(cur: number, prev: number): number | null {
  if (!prev) return cur ? 100 : null;
  return ((cur - prev) / prev) * 100;
}

export default async function EngineDashboard() {
  const { me, site } = await getEngine();
  const [series, totals, counts, orders, meeting, unread, feed, top, repeat] = await Promise.all([
    revenueSeries(me.id, 30),
    periodTotals(me.id, 30),
    setupCounts(me.id),
    listMyOrders(me.id, { limit: 6 }),
    nextMeeting(me.id),
    unreadTeamMessages(me.id),
    listStorefronts(7),
    topProducts(me.id, 30, 3),
    repeatCustomers(me.id),
  ]);
  const best = series.reduce((a, b) => (b.value > a.value ? b : a), series[0] ?? { date: "", value: 0, orders: 0 });
  const toPack = orders.filter((o) => o.status <= 2).length;
  const aov = totals.orders ? totals.rev / totals.orders : 0;
  const prevAov = totals.prevOrders ? totals.prevRev / totals.prevOrders : 0;
  const last14 = series.slice(-14);
  const days = planDaysLeft(me);
  const trial = isOnTrial(me);
  const hour = new Date(Date.now() + 5.5 * 3600_000).getUTCHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const storeUrl = site ? `/store/${site.subdomain}` : null;

  const steps = [
    { label: "Register your brand", done: Boolean(me.business_name && me.profile_image), href: "/engine/brand", hint: me.business_name ? "Logo & profile" : "Add your brand name" },
    { label: "Add products", done: counts.live_products > 0, href: "/engine/products/new", hint: `${counts.products} listed` },
    { label: "Design your site", done: Boolean(site?.is_published), href: "/engine/storefront", hint: site ? (site.is_published ? "Published" : "Draft") : "Not created" },
    { label: "Connect vendors", done: counts.suppliers > 0, href: "/engine/suppliers", hint: `${counts.suppliers} suppliers` },
    { label: "Go live", done: Boolean(site?.is_published) && counts.live_products > 0 && counts.docs_done > 0, href: "/engine/documents", hint: `${counts.docs_done} documents approved` },
    { label: "First orders", done: counts.orders > 0, href: "/engine/orders", hint: `${counts.orders} orders so far` },
  ];
  const doneSteps = steps.filter((s) => s.done).length;
  const others = feed.filter((f) => f.user_id !== me.id).slice(0, 6);

  return (
    <div className="space-y-5">
      {/* Hero */}
      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8">
          <Img src="/media/banners/banner-workspace-glow.jpg" alt="" className="absolute inset-0 size-full opacity-35" loading="eager" />
          <div className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-night/30" />
          <div className="absolute -right-24 -top-24 size-72 rounded-full bg-brand/40 blur-[90px]" />
          <div className="relative">
            <p className="eyebrow text-glow">{me.business_name || "Your business"} · Business Engine</p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {greet}, {me.name.split(" ")[0]}.
            </h1>
            <p className="mt-2 max-w-xl text-[15px] text-white/70">
              {toPack > 0 ? (
                <>
                  <span className="font-semibold text-white">{toPack} order{toPack > 1 ? "s" : ""}</span> waiting to be packed
                </>
              ) : (
                "No orders waiting — a good moment to add a product or plan a campaign"
              )}
              {unread > 0 && (
                <>
                  {" "}· <span className="font-semibold text-white">{unread} new message{unread > 1 ? "s" : ""}</span> from your Sky team
                </>
              )}
              {counts.docs_pending > 0 && <> · {counts.docs_pending} document{counts.docs_pending > 1 ? "s" : ""} in review</>}.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <ButtonLink href="/engine/products/new" size="md" arrow>
                Add a product
              </ButtonLink>
              {storeUrl && (
                <a href={storeUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/10">
                  View storefront <ArrowRight className="size-4" />
                </a>
              )}
            </div>
          </div>
        </div>

        <Link href="/engine/billing" className="group flex flex-col justify-between rounded-3xl border border-line bg-white p-6 transition hover:shadow-card">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow text-brand">{trial ? "Free trial" : "Your plan"}</p>
              <p className="mt-1 font-display text-2xl font-bold capitalize">{me.subscription_plan}</p>
              <p className="text-[13px] text-muted">
                {days === null ? "No end date" : days >= 0 ? `${days} days left · renews ${formatDate(me.subscription_end_date)}` : `Ended ${formatDate(me.subscription_end_date)}`}
              </p>
            </div>
            <span className="grid size-11 place-items-center rounded-2xl bg-brand-50 text-brand transition group-hover:bg-brand group-hover:text-white">
              <IndianRupee className="size-5" />
            </span>
          </div>
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between text-[12px] text-muted">
              <span>Setup {doneSteps}/6 complete</span>
              <span className="font-semibold text-ink">{Math.round((doneSteps / 6) * 100)}%</span>
            </div>
            <ProgressBar value={(doneSteps / 6) * 100} />
            {trial && days !== null && days >= 0 && (
              <p className="mt-3 rounded-xl bg-mist px-3 py-2 text-[12.5px] text-muted">
                Every feature is unlocked during your trial. You only pay when you choose a plan.
              </p>
            )}
          </div>
        </Link>
      </section>

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Revenue · 30d" value={formatINR(totals.rev)} delta={pct(totals.rev, totals.prevRev)} hint="vs prev." spark={last14.map((d) => d.value)} icon={<IndianRupee className="size-4" />} />
        <StatCard label="Orders · 30d" value={String(totals.orders)} delta={pct(totals.orders, totals.prevOrders)} hint="vs prev." spark={last14.map((d) => d.orders)} icon={<ShoppingBag className="size-4" />} />
        <StatCard label="Avg. order" value={formatINR(aov)} delta={pct(aov, prevAov)} hint="vs prev." icon={<Package className="size-4" />} sparkColor="#12b76a" />
        <StatCard label="Product views" value={formatCompact(counts.views)} hint={`${counts.live_products} live products`} icon={<Eye className="size-4" />} />
      </section>

      {/* Chart + pipeline */}
      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <Panel title="Revenue — last 30 days" description="Your products only. Cancelled and returned orders are excluded." action={<Link href="/engine/orders" className="text-[13px] font-semibold text-brand">Orders →</Link>}>
          {totals.rev + totals.prevRev > 0 ? <AreaChart data={series} /> : <EmptyState title="No sales yet" body="Share your storefront link and your first order will show up here." />}
          <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-mist p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">Best day</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums">{best.value ? formatINR(best.value) : "—"}</p>
              <p className="text-[12px] text-muted">{best.value ? formatDate(best.date, { weekday: "short", day: "numeric", month: "short" }) : "No sales yet"}</p>
            </div>
            <div className="rounded-2xl bg-mist p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">Repeat customers</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums">
                {repeat.repeat} <span className="text-[13px] font-medium text-muted">of {repeat.customers}</span>
              </p>
              <p className="text-[12px] text-muted">{repeat.customers ? `${Math.round((repeat.repeat / repeat.customers) * 100)}% came back` : "Build loyalty with offers"}</p>
            </div>
            <div className="rounded-2xl bg-mist p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">Top products · 30d</p>
              <ul className="mt-1.5 space-y-1.5">
                {top.length ? (
                  top.map((t) => (
                    <li key={t.product_id} className="flex items-center gap-2 text-[12.5px]">
                      <Img src={t.image_path ?? ""} alt="" className="size-6 rounded-md bg-white" />
                      <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                      <span className="tabular-nums text-muted">{formatCompact(t.revenue)}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-[12px] text-muted">No sales in the last 30 days</li>
                )}
              </ul>
            </div>
          </div>
        </Panel>

        <Panel title="Your launch pipeline" description="Six steps from idea to orders.">
          <ol className="space-y-1">
            {steps.map((s, i) => (
              <li key={s.label}>
                <Link href={s.href} className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-mist">
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[12px] font-bold", s.done ? "bg-ok/10 text-ok" : "bg-mist text-faint")}>
                    {s.done ? <CheckCircle2 className="size-5" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-[14px] font-semibold", s.done && "text-muted line-through decoration-ok/40")}>{s.label}</span>
                    <span className="text-[12px] text-faint">{s.hint}</span>
                  </span>
                  {!s.done && <Circle className="size-4 text-line transition group-hover:text-brand" />}
                </Link>
              </li>
            ))}
          </ol>
        </Panel>
      </section>

      {/* Orders + side */}
      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <Panel title="Recent orders" action={<Link href="/engine/orders" className="text-[13px] font-semibold text-brand">View all →</Link>} bodyClass="p-0">
          {orders.length ? (
            <ul className="divide-y divide-line">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/engine/orders/${o.code}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-mist/60">
                    <Img src={o.image ?? ""} alt="" className="size-11 shrink-0 rounded-xl bg-mist" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold">{o.first_item}{o.my_items > 1 ? ` +${o.my_items - 1}` : ""}</p>
                      <p className="truncate text-[12px] text-muted">
                        {o.code} · {o.customer_name} · {timeAgo(o.date_created)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[14px] font-semibold tabular-nums">{formatINR(o.my_total)}</p>
                      <OrderStatusBadge status={o.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState icon={<ShoppingBag className="size-5" />} title="Your first order is close" body="Orders from your storefront and the Sky marketplace land here." />
            </div>
          )}
        </Panel>

        <div className="space-y-5">
          <Panel title="Next meeting" action={<Link href="/engine/team" className="text-[13px] font-semibold text-brand">Team →</Link>}>
            {meeting ? (
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-white">
                  <CalendarClock className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{meeting.topic}</p>
                  <p className="text-[13px] text-muted">
                    {formatDate(meeting.scheduled_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {meeting.mode}
                    {meeting.advisor ? ` with ${meeting.advisor}` : ""}
                  </p>
                  <p className="mt-1 text-[12px] capitalize text-faint">{meeting.status}</p>
                </div>
              </div>
            ) : (
              <div className="text-[14px] text-muted">
                Nothing booked. <Link href="/engine/team" className="font-semibold text-brand">Book a free call with your advisor</Link>.
              </div>
            )}
          </Panel>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <QuickLink href="/engine/products/new" icon={<PlusCircle className="size-5" />} title="New product" body="Photo, price, publish." />
            <QuickLink href="/engine/storefront" icon={<Paintbrush className="size-5" />} title="Edit storefront" body="Theme, sections, text." />
            <QuickLink href="/engine/documents" icon={<FileCheck2 className="size-5" />} title="File a document" body="GST, Udyam, trademark." />
            <QuickLink href="/engine/team" icon={<MessageCircle className="size-5" />} title="Ask the team" body="Text or book a call." />
          </div>
        </div>
      </section>

      {/* Feed */}
      {others.length > 0 && (
        <Panel title="Businesses like yours" description="Live Sky storefronts — see what other founders are building." action={<Link href="/engine/learn" className="text-[13px] font-semibold text-brand">Learn →</Link>}>
          <div className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1">
            {others.map((f) => {
              const s = parseSettings(f.settings);
              return (
                <a key={f.user_id} href={`/store/${f.subdomain}`} target="_blank" rel="noreferrer" className="group relative w-64 shrink-0 snap-start overflow-hidden rounded-2xl bg-night text-white">
                  <Img src={s.heroImage} alt="" className="h-36 w-full opacity-80 transition duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-center gap-2.5 p-3">
                    <Img src={f.profile_image ?? ""} alt="" className="size-9 rounded-xl bg-white/10" />
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold">{f.business_name}</p>
                      <p className="truncate text-[11px] text-white/60">
                        {f.business_city} · {f.product_count} products · <Users className="inline size-3" /> {f.order_count} orders
                      </p>
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}

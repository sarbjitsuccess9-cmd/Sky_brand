import Link from "next/link";
import { AdSlot } from "@/features/ads/components/AdSlot";
import {
  ArrowRight,
  BadgeCheck,
  Boxes,
  CalendarClock,
  Camera,
  Check,
  ExternalLink,
  Eye,
  FileCheck2,
  IndianRupee,
  Lightbulb,
  Lock,
  MessageCircle,
  PackageCheck,
  Paintbrush,
  PartyPopper,
  PlusCircle,
  Rocket,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  Users,
} from "lucide-react";
import { getEngine, unreadTeamMessages } from "@/features/engine/shared/context";
import { OrderStatusBadge, Panel } from "@/features/engine/shared/ui";
import { ArrowLink, HeroShell, Journey, KpiCard, ProgressRing, type JourneyStep } from "@/features/engine/shared/ui-visual";
import { AreaChart } from "@/features/engine/shared/Charts";
import { listMyOrders, periodTotals, repeatCustomers, revenueSeries, topProducts } from "@/features/engine/orders/queries";
import { nextMeeting, setupCounts } from "@/features/engine/dashboard/queries";
import { listStorefronts } from "@/features/catalog/queries";
import { parseSettings } from "@/features/storefront/types";
import { isOnTrial, planDaysLeft } from "@/features/accounts/entrepreneurs";
import { PLAN_LABEL, planAtLeast, type PlanTier } from "@/features/home/planRank";
import { EmptyState, Img } from "@/components/ui/Bits";
import { BecomeInfluencerBanner } from "@/features/influencers/components/BecomeInfluencerBanner";
import { MarketCard } from "@/features/market/components/MarketCard";
import { Reveal } from "@/components/motion/Motion";
import { formatCompact, formatDate, formatINR, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

function pct(cur: number, prev: number): number | null {
  if (!prev) return cur ? 100 : null;
  return ((cur - prev) / prev) * 100;
}

const UNLOCKS: { label: string; min: PlanTier }[] = [
  { label: "Marketplaces & ads tracker", min: "spark" },
  { label: "Invoices & bill generator", min: "ignite" },
  { label: "Supply-chain pipelines", min: "ascend" },
  { label: "Lead generator & MLM builder", min: "summit" },
  { label: "Store-ready Android + iOS apps", min: "titan" },
];

const TIPS = [
  { icon: Camera, title: "Photos sell", body: "Products with 4+ bright photos get roughly twice the orders. Shoot near a window, in daylight." },
  { icon: Share2, title: "Share your store tonight", body: "Post your storefront link on WhatsApp status and in your Instagram bio — most first orders come from people you know." },
  { icon: Lightbulb, title: "Price with margin in mind", body: "Add your cost price in Pricing so you always see what you actually keep from each sale." },
  { icon: BadgeCheck, title: "Trust badges help", body: "A verified GST number and Udyam certificate make marketplaces and buyers say yes faster." },
  { icon: Rocket, title: "Start small with ads", body: "₹500 on a single reel teaches you more than a big budget on a guess." },
  { icon: PackageCheck, title: "Pack within a day", body: "Orders shipped inside 24 hours earn better reviews, which earn more orders." },
];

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
  const last14 = series.slice(-14);
  const days = planDaysLeft(me);
  const trial = isOnTrial(me);
  const hour = new Date(Date.now() + 5.5 * 3600_000).getUTCHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const storeUrl = site ? `/store/${site.subdomain}` : null;
  const first = me.name.split(" ")[0];

  const steps: (JourneyStep & { title: string; body: string; cta: string })[] = [
    {
      key: "setup", label: "Setup", hint: me.business_name ? "Brand ready" : "Name your brand", done: Boolean(me.business_name && me.profile_image), href: "/engine/brand", icon: <Store className="size-5" />,
      title: "Finish your brand profile", body: "Add your logo and a one-line story so customers trust you from the first click.", cta: "Open brand profile",
    },
    {
      key: "docs", label: "Papers", hint: `${counts.docs_done} verified`, done: counts.docs_done > 0, href: "/engine/documents", icon: <FileCheck2 className="size-5" />,
      title: "Start your GST and Udyam papers", body: "An advisor files them with you in 3–10 working days. It unlocks marketplaces and funding.", cta: "Open documents",
    },
    {
      key: "product", label: "Product", hint: `${counts.live_products} live`, done: counts.live_products > 0, href: "/engine/products/new", icon: <Boxes className="size-5" />,
      title: "Add your first product", body: "A photo, a price and a line about it — you can publish in under five minutes.", cta: "Add a product",
    },
    {
      key: "order", label: "Order", hint: `${counts.orders} so far`, done: counts.orders > 0, href: storeUrl ?? "/engine/storefront", icon: <ShoppingBag className="size-5" />,
      title: "Win your first order", body: "Share your store link with ten people you know. First orders almost always start there.", cta: "Open my store",
    },
    {
      key: "growth", label: "Growth", hint: counts.marketplaces || counts.campaigns ? "Growing" : "Go wider", done: counts.marketplaces > 0 || counts.campaigns > 0, href: "/engine/growth", icon: <TrendingUp className="size-5" />,
      title: "Take your brand beyond your store", body: "Connect a marketplace or run a ₹500 ad and meet new customers.", cta: "Open growth hub",
    },
  ];
  const doneSteps = steps.filter((s) => s.done).length;
  const progress = Math.round((doneSteps / steps.length) * 100);
  const next = steps.find((s) => !s.done);

  const tasks: { title: string; sub: string; href: string; tone: "sale" | "gold" | "brand" | "ok"; icon: React.ReactNode }[] = [];
  if (toPack > 0) tasks.push({ title: `Pack ${toPack} order${toPack > 1 ? "s" : ""}`, sub: "Customers are waiting — ship within a day", href: "/engine/orders", tone: "sale", icon: <PackageCheck className="size-5" /> });
  if (unread > 0) tasks.push({ title: `Read ${unread} new message${unread > 1 ? "s" : ""}`, sub: "From your Sky team", href: "/engine/team", tone: "brand", icon: <MessageCircle className="size-5" /> });
  if (counts.low_stock > 0) tasks.push({ title: `Restock ${counts.low_stock} product${counts.low_stock > 1 ? "s" : ""}`, sub: "5 or fewer pieces left", href: "/engine/products", tone: "gold", icon: <Boxes className="size-5" /> });
  if (counts.live_products === 0) tasks.push({ title: "Add your first product", sub: "Photo, price, publish", href: "/engine/products/new", tone: "brand", icon: <PlusCircle className="size-5" /> });
  if (!site?.is_published) tasks.push({ title: "Publish your storefront", sub: site ? "It is still a draft" : "Pick a design and go live", href: "/engine/storefront", tone: "gold", icon: <Paintbrush className="size-5" /> });
  if (counts.docs_pending > 0) tasks.push({ title: `${counts.docs_pending} document${counts.docs_pending > 1 ? "s" : ""} in review`, sub: "Check if your advisor needs anything", href: "/engine/documents", tone: "ok", icon: <FileCheck2 className="size-5" /> });
  tasks.push({ title: "Share your store on WhatsApp status", sub: "Takes one minute, brings the warmest customers", href: storeUrl ?? "/engine/storefront", tone: "ok", icon: <Share2 className="size-5" /> });
  tasks.push({ title: "Park a new idea", sub: "Capture it before it slips away", href: "/engine/ideas", tone: "brand", icon: <Lightbulb className="size-5" /> });
  const today = tasks.slice(0, 5);
  const toneCls = { sale: "bg-sale/10 text-sale", gold: "bg-gold/20 text-amber-700", brand: "bg-brand-50 text-brand", ok: "bg-ok/10 text-ok" } as const;

  const others = feed.filter((f) => f.user_id !== me.id).slice(0, 6);
  const settings = site ? parseSettings(site.settings) : null;
  const doy = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86_400_000);
  const tips = [0, 1, 2].map((i) => TIPS[(doy + i) % TIPS.length]!);

  return (
    <div className="space-y-5">
      <AdSlot slot="panel_engine" />
      {/* Journey hero */}
      <Reveal y={10}>
        <HeroShell image="/media/banners/banner-workspace-glow.jpg">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1">
              <p className="eyebrow text-glow">{me.business_name || "Your business"} · Business Engine</p>
              <h1 className="mt-2 font-display text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">
                {greet}, {first}. {next ? <span className="font-serif font-normal italic text-glow">Let&apos;s keep going.</span> : <span className="font-serif font-normal italic text-glow">You&apos;re flying.</span>}
              </h1>
              {next ? (
                <div className="mt-4 max-w-xl rounded-3xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-glow"><Sparkles className="size-3.5" /> Your next best step</p>
                  <p className="mt-1 font-display text-lg font-bold">{next.title}</p>
                  <p className="mt-0.5 text-[13.5px] text-white/70">{next.body}</p>
                  <Link href={next.href} className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-ink transition active:scale-95">
                    {next.cta} <ArrowRight className="size-4" />
                  </Link>
                </div>
              ) : (
                <p className="mt-3 max-w-xl text-[15px] text-white/70">Every step of your journey is done. Keep the momentum — launch a campaign or add another product this week.</p>
              )}
            </div>
            <div className="flex items-center gap-4 self-start rounded-3xl bg-white/[.07] p-4 ring-1 ring-white/10 lg:self-center">
              <ProgressRing value={progress} size={104} stroke={10} from="#24b2ff" to="#0a6ad8" track="rgba(255,255,255,.15)">
                <div>
                  <p className="font-display text-2xl font-extrabold leading-none">{progress}%</p>
                  <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/50">launched</p>
                </div>
              </ProgressRing>
              <div className="text-[13px]">
                <p className="font-display text-base font-bold">{doneSteps} of {steps.length} steps</p>
                <p className="max-w-[150px] text-white/60">{doneSteps === steps.length ? "Journey complete" : "from idea to growth"}</p>
                {storeUrl && (
                  <a href={storeUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-[44px] items-center gap-1 text-[13px] font-semibold text-glow">
                    View storefront <ExternalLink className="size-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
          <div className="mt-6 border-t border-white/10 pt-5">
            <Journey steps={steps} dark />
          </div>
        </HeroShell>
      </Reveal>

      <MarketCard panel="engine" />

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Revenue · 30 days" value={Math.round(totals.rev)} prefix="₹" delta={pct(totals.rev, totals.prevRev)} hint="vs prior" spark={last14.map((d) => d.value)} icon={<IndianRupee className="size-4.5" />} color="#0a6ad8" href="/engine/orders" />
        <KpiCard label="Orders · 30 days" value={totals.orders} delta={pct(totals.orders, totals.prevOrders)} hint={aov ? `avg ${formatINR(aov)}` : "vs previous 30"} spark={last14.map((d) => d.orders)} icon={<ShoppingBag className="size-4.5" />} color="#12b76a" href="/engine/orders" delay={0.05} />
        <KpiCard label="Store visitors" value={counts.views} hint={`${counts.live_products} live products`} spark={last14.map((d) => d.orders + 1)} icon={<Eye className="size-4.5" />} color="#8b5cf6" href="/engine/products" delay={0.1} />
        <KpiCard label="Low stock" value={counts.low_stock} hint={counts.low_stock ? "products almost out" : "all stocked up"} icon={<Boxes className="size-4.5" />} color={counts.low_stock ? "#f59e0b" : "#12b76a"} href="/engine/products" alert={counts.low_stock > 0} delay={0.15} />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <div className="space-y-5">
          {/* Today */}
          <Panel title="What to do today" description="Small moves that keep your business growing." bodyClass="p-2 sm:p-3">
            <ul>
              {today.map((t) => (
                <li key={t.title}>
                  <Link href={t.href} className="group flex min-h-[56px] items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-mist active:bg-mist">
                    <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", toneCls[t.tone])}>{t.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-semibold">{t.title}</span>
                      <span className="block truncate text-[12.5px] text-muted">{t.sub}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          {/* Revenue */}
          <Panel title="Revenue — last 30 days" description="Your products only. Cancelled and returned orders are excluded." action={<ArrowLink href="/engine/orders">Orders</ArrowLink>}>
            {totals.rev + totals.prevRev > 0 ? <AreaChart data={series} /> : <EmptyState icon={<TrendingUp className="size-5" />} title="No sales yet" body="Share your storefront link and your first order will show up here." />}
            <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-gradient-to-br from-brand-50 to-white p-4 ring-1 ring-brand/10">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">Best day</p>
                <p className="mt-1 font-display text-lg font-bold tabular-nums">{best.value ? formatINR(best.value) : "—"}</p>
                <p className="text-[12px] text-muted">{best.value ? formatDate(best.date, { weekday: "short", day: "numeric", month: "short" }) : "No sales yet"}</p>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-ok/10 to-white p-4 ring-1 ring-ok/10">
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
        </div>

        <div className="space-y-5">
          {/* Store preview */}
          <section className="overflow-hidden rounded-3xl border border-line bg-white">
            <div className="flex items-center gap-1.5 border-b border-line bg-mist px-4 py-2.5">
              <span className="size-2.5 rounded-full bg-sale/70" />
              <span className="size-2.5 rounded-full bg-gold" />
              <span className="size-2.5 rounded-full bg-ok" />
              <span className="ml-2 min-w-0 flex-1 truncate rounded-full bg-white px-3 py-1 text-[11.5px] text-muted ring-1 ring-line">{site ? `skybrand.in/store/${site.subdomain}` : "your-brand.skybrand.in"}</span>
            </div>
            <div className="relative h-44 bg-night">
              <Img src={settings?.heroImage ?? "/media/hero/hero-shopping.jpg"} alt="" className="size-full opacity-80" />
              <div className="absolute inset-0 bg-gradient-to-t from-night via-night/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 p-4 text-white">
                <Img src={me.profile_image ?? ""} alt="" className="size-11 rounded-2xl bg-white/20" />
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold">{me.business_name || "Your brand"}</p>
                  <p className="text-[12px] text-white/70">{counts.live_products} live product{counts.live_products === 1 ? "" : "s"}</p>
                </div>
                <span className={cn("ml-auto rounded-full px-2.5 py-1 text-[11px] font-bold", site?.is_published ? "bg-ok text-white" : "bg-gold text-ink")}>{site ? (site.is_published ? "Live" : "Draft") : "Not created"}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 p-3">
              {storeUrl ? (
                <a href={storeUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-ink text-[13.5px] font-semibold text-white active:scale-95">
                  Open store <ExternalLink className="size-3.5" />
                </a>
              ) : (
                <Link href="/engine/storefront" className="inline-flex h-11 items-center justify-center rounded-full bg-brand text-[13.5px] font-semibold text-white">Create store</Link>
              )}
              <Link href="/engine/storefront" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-line text-[13.5px] font-semibold active:scale-95">
                <Paintbrush className="size-3.5" /> Edit design
              </Link>
            </div>
          </section>

          {/* Plan */}
          <section className="rounded-3xl border border-line bg-white p-5">
            <div className="flex items-center gap-4">
              <ProgressRing value={days === null ? 100 : Math.max(4, Math.min(100, (Math.max(days, 0) / 60) * 100))} size={72} stroke={8} from="#f59e0b" to="#0a6ad8">
                <span className="font-display text-lg font-extrabold leading-none">{days === null ? "∞" : Math.max(days, 0)}</span>
              </ProgressRing>
              <div className="min-w-0 flex-1">
                <p className="eyebrow text-brand">{trial ? "Free trial" : "Your plan"}</p>
                <p className="font-display text-xl font-bold capitalize">{me.subscription_plan}</p>
                <p className="text-[12.5px] text-muted">{days === null ? "No end date" : days >= 0 ? `${days} days left · ends ${formatDate(me.subscription_end_date)}` : `Ended ${formatDate(me.subscription_end_date)}`}</p>
              </div>
            </div>
            <ul className="mt-4 space-y-1.5">
              {UNLOCKS.map((u) => {
                const on = planAtLeast(me.subscription_plan, u.min);
                return (
                  <li key={u.label} className={cn("flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px]", on ? "bg-ok/5" : "bg-mist")}>
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", on ? "bg-ok text-white" : "bg-white text-faint ring-1 ring-line")}>{on ? <Check className="size-3" /> : <Lock className="size-2.5" />}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{u.label}</span>
                    {!on && <span className="text-[11px] font-semibold text-faint">from {PLAN_LABEL[u.min]}</span>}
                  </li>
                );
              })}
            </ul>
            <Link href="/engine/billing" className="mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-brand to-[#004099] text-[14px] font-semibold text-white shadow-glow active:scale-95">
              {trial ? "Choose a plan" : "Manage plan"} <ArrowRight className="size-4" />
            </Link>
          </section>
        </div>
      </section>

      {/* Orders + quick actions */}
      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <Panel title="Recent orders" action={<ArrowLink href="/engine/orders">View all</ArrowLink>} bodyClass="p-0">
          {orders.length ? (
            <ul className="divide-y divide-line">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/engine/orders/${o.code}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 transition hover:bg-mist/60 sm:px-5">
                    <Img src={o.image ?? ""} alt="" className="size-12 shrink-0 rounded-2xl bg-mist" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold">{o.first_item}{o.my_items > 1 ? ` +${o.my_items - 1}` : ""}</p>
                      <p className="truncate text-[12px] text-muted">{o.code} · {o.customer_name} · {timeAgo(o.date_created)}</p>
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
          <div className="grid grid-cols-2 gap-3">
            {[
              { href: "/engine/products/new", icon: PlusCircle, t: "New product", c: "from-brand to-glow" },
              { href: "/engine/storefront", icon: Paintbrush, t: "Edit store", c: "from-violet to-brand" },
              { href: "/engine/documents", icon: FileCheck2, t: "File a document", c: "from-ok to-emerald-300" },
              { href: "/engine/growth", icon: Rocket, t: "Grow", c: "from-gold to-sale" },
            ].map((q) => (
              <Link key={q.t} href={q.href} className="group relative flex min-h-[92px] flex-col justify-between overflow-hidden rounded-3xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-card active:scale-[.98]">
                <span className={cn("grid size-10 place-items-center rounded-2xl bg-gradient-to-br text-white", q.c)}><q.icon className="size-5" /></span>
                <span className="mt-3 text-[14px] font-bold">{q.t}</span>
              </Link>
            ))}
          </div>
          <Panel title="Next meeting" action={<ArrowLink href="/engine/team">Team</ArrowLink>}>
            {meeting ? (
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-white"><CalendarClock className="size-5" /></span>
                <div className="min-w-0">
                  <p className="font-semibold">{meeting.topic}</p>
                  <p className="text-[13px] text-muted">
                    {formatDate(meeting.scheduled_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {meeting.mode}
                    {meeting.advisor ? ` with ${meeting.advisor}` : ""}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[14px] text-muted">
                Nothing booked. <Link href="/engine/team" className="font-semibold text-brand">Book a free call with your advisor</Link>.
              </p>
            )}
          </Panel>
        </div>
      </section>

      {/* Tips */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <PartyPopper className="size-4 text-brand" />
          <h2 className="font-display text-[16px] font-bold tracking-tight">Tips to grow this week</h2>
        </div>
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
          {tips.map((t, i) => (
            <Reveal key={t.title} delay={i * 0.06} y={12} className="w-[78vw] max-w-[340px] shrink-0 snap-start sm:w-auto sm:max-w-none">
              <div className={cn("h-full rounded-3xl p-5 text-white", ["bg-gradient-to-br from-brand to-[#004099]", "bg-gradient-to-br from-violet to-brand", "bg-gradient-to-br from-night-2 to-night-3"][i])}>
                <t.icon className="size-6 text-glow" />
                <p className="mt-3 font-display text-base font-bold">{t.title}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-white/75">{t.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Feed */}
      {others.length > 0 && (
        <Panel title="Businesses like yours" description="Live Sky storefronts — see what other founders are building." action={<ArrowLink href="/engine/learn">Learn</ArrowLink>}>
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
      <BecomeInfluencerBanner variant="panel" href="/engine/influencers" />
    </div>
  );
}

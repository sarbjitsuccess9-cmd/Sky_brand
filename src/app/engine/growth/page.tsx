import Link from "next/link";
import { ArrowRight, CalendarDays, Check, Landmark, Lock, Magnet, Megaphone, Percent, Plug, Truck, Zap } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { Panel } from "@/features/engine/shared/ui";
import { Funnel, GrowthIllustration, HeroShell, HeroStat, ProgressRing } from "@/features/engine/shared/ui-visual";
import { listCampaigns, listFundingApps, listFundingOptions } from "@/features/engine/growth/queries";
import { setupCounts } from "@/features/engine/dashboard/queries";
import { repeatCustomers } from "@/features/engine/orders/queries";
import { listPlatforms } from "@/features/leadgen/queries";
import { loadMember } from "@/features/leadgen/member";
import { PlatformGrid } from "@/features/leadgen/components/PlatformsClient";
import { setCampaignStatusAction } from "@/features/engine/growth/actions";
import { ApplyFundingButton, NewCampaignButton } from "@/features/engine/growth/GrowthUI";
import { PLAN_LABEL, planAtLeast, type PlanTier } from "@/features/home/planRank";
import { isOnTrial } from "@/features/accounts/entrepreneurs";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { Reveal } from "@/components/motion/Motion";
import { formatCompact, formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Growth" };

const CAMP_TONE = { active: "ok", draft: "muted", paused: "warn", completed: "brand", cancelled: "sale" } as const;
const FUND_TONE = { pending: "warn", approved: "ok", disbursed: "ok", rejected: "sale" } as const;
const AD_BG: Record<string, string> = {
  instagram: "from-[#833ab4] via-[#fd1d1d] to-[#fcb045]",
  facebook: "from-[#1877f2] to-[#42a5f5]",
  google: "from-[#4285f4] via-[#34a853] to-[#fbbc05]",
  amazon: "from-[#232f3e] to-[#ff9900]",
  flipkart: "from-[#2874f0] to-[#ffe500]",
  meesho: "from-[#570a57] to-[#f43397]",
};

export default async function GrowthPage() {
  const { me, site } = await getEngine();
  const member = (await loadMember("entrepreneur", me.id))!;
  const [markets, campaigns, options, apps, counts, repeat] = await Promise.all([
    listPlatforms(member),
    listCampaigns(me.id),
    listFundingOptions(),
    listFundingApps(me.id),
    setupCounts(me.id),
    repeatCustomers(me.id),
  ]);
  const connected = markets.filter((m) => m.status === "connected").length;
  const activeBudget = campaigns.filter((c) => c.status === "active").reduce((n, c) => n + Number(c.budget), 0);
  const trial = isOnTrial(me);
  const storeUrl = site ? `/store/${site.subdomain}` : "/engine/storefront";

  const features: { href: string; icon: typeof Magnet; title: string; body: string; min: PlanTier; grad: string; note?: string }[] = [
    { href: "/engine/leadgen", icon: Magnet, title: "Lead generator", body: "Google, SEO, YouTube, Instagram and Facebook with our agents.", min: "summit", grad: "from-brand to-glow", note: "Free for your first month" },
    { href: "#campaigns", icon: Megaphone, title: "Ads & campaigns", body: "Plan, launch and pause ads from one place. Track your history free.", min: "spark", grad: "from-violet to-brand" },
    { href: "/engine/funding", icon: Landmark, title: "Funding & loans", body: "Schemes and bank loans matched to your business.", min: "spark", grad: "from-ok to-emerald-300" },
    { href: "/engine/sales", icon: CalendarDays, title: "Upcoming sales", body: "Festive and platform sale dates, so you stock up in time.", min: "spark", grad: "from-gold to-sale" },
    { href: "/engine/supply", icon: Truck, title: "Supply network", body: "Suppliers, pipelines and automation from factory to doorstep.", min: "ascend", grad: "from-night-2 to-brand" },
  ];

  const plan = [
    { day: "Mon", title: connected ? "Check your marketplace listings" : "Connect your first marketplace", href: "#platforms", done: connected > 0 },
    { day: "Tue", title: "Launch a ₹500 test campaign", href: "#campaigns", done: campaigns.some((c) => c.status === "active" || c.status === "completed") },
    { day: "Wed", title: "Start your Udyam papers for cheaper loans", href: "/engine/documents", done: counts.docs_done > 0 },
    { day: "Thu", title: "Share your store with 10 people", href: storeUrl, done: counts.orders > 0 },
    { day: "Fri", title: "Look at funding that fits you", href: "#funding", done: apps.length > 0 },
  ];
  const planDone = plan.filter((p) => p.done).length;

  return (
    <div className="space-y-6">
      <Reveal y={10}>
        <HeroShell glow="bg-violet/40">
          <div className="grid items-center gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="eyebrow text-glow">Grow</p>
              <h1 className="mt-2 font-display text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">
                Sell more, <span className="font-serif font-normal italic text-glow">everywhere</span>
              </h1>
              <p className="mt-2 max-w-lg text-[14.5px] text-white/70">Put your catalogue on every marketplace, run ads without an agency, and get funding when you are ready to scale.</p>
              <div className="mt-5 grid grid-cols-3 gap-2 sm:max-w-md">
                <HeroStat value={connected} label={`of ${markets.length} platforms`} />
                <HeroStat value={activeBudget} prefix="₹" label="live ad budget" />
                <HeroStat value={apps.length} label="funding asks" />
              </div>
            </div>
            <GrowthIllustration className="hidden h-48 w-full lg:block" />
          </div>
        </HeroShell>
      </Reveal>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        <Panel title="Your growth funnel" description="From a visitor looking at a product to a customer who comes back.">
          <Funnel
            stages={[
              { label: "Product views", value: counts.views, hint: "people saw your products", color: "#1463ff" },
              { label: "Orders", value: counts.orders, hint: "of viewers bought", color: "#8b5cf6" },
              { label: "Repeat buyers", value: repeat.repeat, hint: "of buyers came back", color: "#12b76a" },
            ]}
          />
          <p className="mt-4 rounded-2xl bg-mist p-3 text-[12.5px] text-muted">
            {counts.orders === 0 ? "No orders yet. More places to be seen means more chances. Connect a platform or start a small ad below." : repeat.repeat === 0 ? "Your buyers have not come back yet. A thank-you offer on their next order can change that." : "Nice. Returning buyers are the cheapest growth you will ever get."}
          </p>
        </Panel>

        <Panel title="Grow this week" description="Five small moves, one a day." action={<ProgressRing value={(planDone / plan.length) * 100} size={52} stroke={6} from="#12b76a" to="#6ee7b7"><span className="text-[12px] font-extrabold">{planDone}/{plan.length}</span></ProgressRing>} bodyClass="p-2 sm:p-3">
          <ul>
            {plan.map((p) => (
              <li key={p.day}>
                <Link href={p.href} className="flex min-h-[56px] items-center gap-3 rounded-2xl px-2.5 py-2 transition hover:bg-mist active:bg-mist">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl text-[11px] font-bold", p.done ? "bg-ok text-white" : "bg-brand-50 text-brand")}>{p.done ? <Check className="size-5" /> : p.day}</span>
                  <span className={cn("min-w-0 flex-1 text-[14px] font-semibold leading-snug", p.done && "text-muted line-through decoration-ok/40")}>{p.title}</span>
                  {!p.done && <ArrowRight className="size-4 shrink-0 text-faint" />}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* Feature cards */}
      <section>
        <h2 className="font-display text-[18px] font-bold tracking-tight">Growth tools</h2>
        <p className="mb-3 text-[13px] text-muted">{trial ? "Your free trial unlocks a lot. Here is everything you can use." : "Everything you can use on your plan, and what is next."}</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {features.map((f, i) => {
            const on = planAtLeast(me.subscription_plan, f.min);
            return (
              <Reveal key={f.title} delay={i * 0.04} y={12}>
                <Link href={f.href} className="group relative flex h-full min-h-[132px] flex-col gap-3 overflow-hidden rounded-3xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-card active:scale-[.98]">
                  <div className="flex items-start justify-between gap-2">
                    <span className={cn("grid size-12 place-items-center rounded-2xl bg-gradient-to-br text-white", f.grad)}><f.icon className="size-6" /></span>
                    {on ? (
                      <Badge tone="ok"><Check className="size-3" /> Included</Badge>
                    ) : (
                      <Badge tone="muted"><Lock className="size-3" /> From {PLAN_LABEL[f.min]}</Badge>
                    )}
                  </div>
                  <div>
                    <p className="flex items-center gap-1.5 text-[15.5px] font-bold">{f.title} <ArrowRight className="size-4 text-faint transition group-hover:translate-x-1 group-hover:text-brand" /></p>
                    <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{f.body}</p>
                    {f.note && !on && <p className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-bold text-brand"><Zap className="size-3" /> {f.note}</p>}
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      <div id="platforms" className="scroll-mt-20">
        <Panel
          title="Marketplaces & platforms"
          description="Connect your store links. No store on a platform yet? A representative opens one with you."
          action={<ProgressRing value={markets.length ? (connected / markets.length) * 100 : 0} size={52} stroke={6}><span className="text-[11px] font-extrabold">{connected}/{markets.length}</span></ProgressRing>}
        >
          <PlatformGrid platforms={markets} skin="engine" phone={member.phone ?? ""} />
        </Panel>
      </div>

      <div id="campaigns" className="scroll-mt-20">
        <Panel title="Ad campaigns" description="Plan, launch and pause ads from one place." action={<NewCampaignButton />}>
          {campaigns.length === 0 ? (
            <EmptyState icon={<Megaphone className="size-5" />} title="No campaigns yet" body="Start with ₹500 on Instagram reels. Your advisor can help you pick the audience." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {campaigns.map((c) => (
                <article key={c.id} className="overflow-hidden rounded-3xl border border-line">
                  <div className={cn("flex items-center justify-between bg-gradient-to-r px-4 py-3 text-white", AD_BG[c.platform ?? ""] ?? "from-ink to-night-3")}>
                    <span className="text-[13px] font-bold capitalize">{c.platform}</span>
                    <Badge tone={CAMP_TONE[c.status]} className="bg-white/90">{c.status}</Badge>
                  </div>
                  <div className="space-y-1 p-4">
                    <p className="font-display text-[16px] font-bold leading-snug">{c.name}</p>
                    <p className="text-[12px] capitalize text-faint">{c.type}</p>
                    <div className="flex items-end justify-between pt-2">
                      <div>
                        <p className="font-display text-2xl font-extrabold tabular-nums">₹{formatCompact(c.budget)}</p>
                        <p className="text-[11.5px] text-muted">{formatDate(c.start_date, { day: "numeric", month: "short" })} → {c.end_date ? formatDate(c.end_date, { day: "numeric", month: "short" }) : "ongoing"}</p>
                      </div>
                      {(c.status === "active" || c.status === "paused" || c.status === "draft") && (
                        <form action={setCampaignStatusAction} className="flex gap-1.5">
                          <input type="hidden" name="id" value={c.id} />
                          <button name="status" value={c.status === "active" ? "paused" : "active"} className="h-11 rounded-full bg-ink px-4 text-[13px] font-semibold text-white transition hover:bg-brand active:scale-95">
                            {c.status === "active" ? "Pause" : c.status === "paused" ? "Resume" : "Launch"}
                          </button>
                          {c.status !== "draft" && (
                            <button name="status" value="completed" className="h-11 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-mist">End</button>
                          )}
                        </form>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div id="funding" className="grid scroll-mt-20 gap-5 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        <Panel title="Funding desk" description="Government schemes and bank loans for small businesses." bodyClass="p-3 sm:p-4">
          <ul className="grid gap-3 sm:grid-cols-2">
            {options.map((f) => (
              <li key={f.id} className="flex flex-col gap-3 rounded-3xl border border-line p-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-ok/15 to-brand/15 text-brand"><Landmark className="size-5" /></span>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug">{f.plan_name}</p>
                    <p className="truncate text-[12px] text-muted">{f.bank_name}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
                  <span className="rounded-full bg-mist px-2.5 py-1">₹{formatCompact(f.min_amount)}–₹{formatCompact(f.max_amount)}</span>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-ok/10 px-2.5 py-1 text-ok"><Percent className="size-3" />{Number(f.interest_rate) ? `${f.interest_rate}%` : "subsidy"}</span>
                  <span className="rounded-full bg-mist px-2.5 py-1">{f.tenure_months} mo</span>
                </div>
                <div className="mt-auto"><ApplyFundingButton f={f} /></div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Your applications">
          {apps.length === 0 ? (
            <div className="flex items-start gap-3 text-[14px] text-muted">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gold/20 text-amber-700"><Plug className="size-5" /></span>
              <p>No applications yet. MUDRA Shishu is the fastest place to start: collateral-free up to ₹50,000.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {apps.map((a) => (
                <li key={a.id} className="rounded-2xl border border-line p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">{a.plan_name}</p>
                    <Badge tone={FUND_TONE[a.status]}>{a.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">{formatINR(a.amount)} · {a.tenure} months · applied {formatDate(a.applied_at)}</p>
                  {a.notes && <p className="mt-1 text-[12.5px] text-ink/80">{a.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

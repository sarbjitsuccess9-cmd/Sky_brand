import Link from "next/link";
import { ArrowRight, BadgeCheck, Boxes, BriefcaseBusiness, Compass, GraduationCap, Lightbulb, Megaphone, ShoppingBag, Sparkles, Store, Truck, Users, Wrench } from "lucide-react";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import type { ProductCardData } from "@/features/catalog/queries";
import { TypeCard } from "@/features/business/components/TypeCard";
import type { BusinessTypeCard } from "@/features/business/queries";
import { Kicker } from "@/components/ui/Editorial";
import { Img } from "@/components/ui/Bits";
import { formatInvestment } from "@/features/business/format";
import type { Idea } from "../queries";
import { INTENTS, type IntentId } from "../types";
import { SERVICE_GROUPS } from "../services";
import { cn } from "@/lib/utils";

/* The "For you" band under the home hero. Server-rendered ONCE for everybody: every intent's panel is in the HTML, and the CSS in
   config.ts (html[data-intent="…"] [data-for="…"]) shows only the one that matches this browser. Hidden panels cost no layout and
   their images are lazy, so nothing extra downloads. The neutral chooser shows until we know what the visitor is here for. */

type Link2 = { href: string; title: string; body: string; icon: React.ComponentType<{ className?: string }> };

const PANELS: Record<IntentId, { kicker: string; title: string; accent: string; lede: string; cta: { href: string; label: string }; alt?: { href: string; label: string }; tiles: Link2[] }> = {
  buyer: {
    kicker: "Made for shoppers",
    title: "Good prices,",
    accent: "honest sellers.",
    lede: "Today's deals, trending picks and verified sellers — with delivery you can track from checkout to doorstep.",
    cta: { href: "/shop/deals", label: "See today's deals" },
    alt: { href: "/track", label: "Track an order" },
    tiles: [
      { href: "/shop/deals", title: "Today's deals", body: "Price drops, updated through the day.", icon: ShoppingBag },
      { href: "/shop?sort=rating", title: "Best rated", body: "Ranked by real buyer reviews.", icon: BadgeCheck },
      { href: "/stores", title: "Browse storefronts", body: "Shop straight from a founder's store.", icon: Store },
      { href: "/sales", title: "Upcoming sales", body: "Plan your purchase around the next one.", icon: Sparkles },
    ],
  },
  b2b: {
    kicker: "Wholesale & B2B",
    title: "Buy in bulk,",
    accent: "from sellers you can verify.",
    lede: "Tiered pricing, clear minimum order quantities and suppliers with a track record. Need something specific? Send a bulk enquiry and sellers respond.",
    cta: { href: "/shop?b2b=1", label: "Browse bulk products" },
    alt: { href: "/enquire", label: "Send a bulk enquiry" },
    tiles: [
      { href: "/shop?b2b=1", title: "Wholesale catalogue", body: "MOQ pricing, tiered by quantity.", icon: Boxes },
      { href: "/enquire", title: "Bulk enquiry (RFQ)", body: "Describe what you need, get offers.", icon: Megaphone },
      { href: "/stores", title: "Verified suppliers", body: "Storefronts with their own track record.", icon: BadgeCheck },
      { href: "/warehousing", title: "Warehousing & dispatch", body: "Store and ship from partner warehouses.", icon: Truck },
    ],
  },
  seller: {
    kicker: "Seller Hub",
    title: "Put your products",
    accent: "in front of buyers.",
    lede: "Open a seller account, list products for retail or bulk, and manage orders, payouts and promotion from one dashboard.",
    cta: { href: "/signup?as=retailer", label: "Open a seller account" },
    alt: { href: "/signup?as=vendor", label: "Sell in bulk (B2B)" },
    tiles: [
      { href: "/signup?as=retailer", title: "Sell retail", body: "Reach shoppers across India.", icon: Store },
      { href: "/signup?as=vendor", title: "Sell in bulk", body: "List wholesale packs with an MOQ.", icon: Boxes },
      { href: "/advertise", title: "Promote your listings", body: "Sky Ads, highlights and ranking.", icon: Megaphone },
      { href: "/you#plans", title: "Plans & tools", body: "Books, invoices and your own store.", icon: Sparkles },
    ],
  },
  start: {
    kicker: "Start a business",
    title: "Start your business",
    accent: "this week.",
    lede: "Pick an idea that fits your money and skills, learn it, hire an expert for the hard parts and open your store with the Business Engine.",
    cta: { href: "/business", label: "Explore business ideas" },
    alt: { href: "/start", label: "Open my store" },
    tiles: [
      { href: "/ideas", title: "Ideas", body: "Browse by budget, skill and city size.", icon: Lightbulb },
      { href: "/learn", title: "Courses", body: "Learn the business before you spend.", icon: GraduationCap },
      { href: "/services", title: "Services", body: "Registration, branding, books, funding.", icon: Wrench },
      { href: "/you#plans", title: "Plans", body: "From a first store to a full back office.", icon: Sparkles },
    ],
  },
  learn: {
    kicker: "Sky Academy",
    title: "Learn it properly,",
    accent: "then do it.",
    lede: "Degrees, courses and live webinars with certificates you can verify — free and paid, at your own pace.",
    cta: { href: "/learn", label: "See degrees & courses" },
    alt: { href: "/webinars", label: "Upcoming webinars" },
    tiles: [
      { href: "/learn", title: "Degrees & courses", body: "Structured learning paths.", icon: GraduationCap },
      { href: "/webinars", title: "Webinars", body: "Live, by state, city and country.", icon: Users },
      { href: "/experts", title: "1:1 with an expert", body: "Ask someone who has done it.", icon: BriefcaseBusiness },
      { href: "/help/tutorials", title: "Free tutorials", body: "Short guides for every panel.", icon: Compass },
    ],
  },
  services: {
    kicker: "Done-for-you",
    title: "Hand it to people",
    accent: "who do it daily.",
    lede: "Licences, GST, trademarks, websites, marketing and funding — pick a service, talk to the expert, track the work.",
    cta: { href: "/services", label: "Browse all services" },
    alt: { href: "/experts", label: "Find an expert" },
    tiles: SERVICE_GROUPS.slice(0, 4).map((g) => ({ href: `/services#${g.id}`, title: `${g.title} ${g.accent}`, body: g.items.map((i) => i.title).slice(0, 2).join(" · "), icon: Wrench })),
  },
  ideas: {
    kicker: "Ideas",
    title: "Not sure what to start?",
    accent: "Start here.",
    lede: "Every idea shows the money, the paperwork and the first steps — so you can compare before you commit.",
    cta: { href: "/ideas", label: "Browse ideas" },
    alt: { href: "/business", label: "Full directory" },
    tiles: [
      { href: "/ideas#small", title: "Under ₹2 lakh", body: "Start lean, learn fast.", icon: Lightbulb },
      { href: "/ideas#online", title: "Work from anywhere", body: "Online-first businesses.", icon: Compass },
      { href: "/ideas#local", title: "Serve your neighbourhood", body: "On-ground, steady demand.", icon: Store },
      { href: "/start", title: "I have my own idea", body: "Open a store for it today.", icon: Sparkles },
    ],
  },
  creator: {
    kicker: "Creators",
    title: "Earn by recommending",
    accent: "what you believe in.",
    lede: "Join the creator marketplace: pick brands, share your link and get paid for real sales.",
    cta: { href: "/influencers", label: "Explore creator programme" },
    alt: { href: "/influencers/guidelines", label: "Read the guidelines" },
    tiles: [
      { href: "/influencers", title: "Creator marketplace", body: "Brands looking for you.", icon: Users },
      { href: "/influencers/apply", title: "Apply as a creator", body: "Takes a few minutes.", icon: BadgeCheck },
      { href: "/learn/affiliate-income", title: "Affiliate income", body: "How earnings work.", icon: GraduationCap },
      { href: "/advertise", title: "Run campaigns", body: "Are you a brand? Hire creators.", icon: Megaphone },
    ],
  },
};

function Panel({ id, ideas, fresh, bulk }: { id: IntentId; ideas: BusinessTypeCard[]; fresh: Idea[]; bulk: ProductCardData[] }) {
  const p = PANELS[id];
  const rich = id === "start" || id === "ideas" ? "ideas" : id === "b2b" ? "bulk" : null;
  return (
    <div data-for={id} className="rounded-[28px] bg-night p-6 text-white sm:p-10 lg:p-12">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <div className="flex flex-col">
          <Kicker dark>{p.kicker}</Kicker>
          <h2 className="mag-title mt-4 text-white">
            {p.title} <span className="mag-accent-grad">{p.accent}</span>
          </h2>
          <p className="mag-lede mt-4 max-w-md text-white/70">{p.lede}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href={p.cta.href} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink transition hover:bg-glow">
              {p.cta.label} <ArrowRight className="size-4" />
            </Link>
            {p.alt && (
              <Link href={p.alt.href} className="inline-flex h-12 items-center rounded-full border border-white/25 px-6 text-[15px] font-semibold transition hover:border-white">
                {p.alt.label}
              </Link>
            )}
          </div>
          <button type="button" data-clear-intent className="mt-auto pt-8 text-left text-[12px] text-white/50 underline-offset-4 hover:text-white hover:underline">
            Not what you came for? Show me everything
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {p.tiles.map((t) => {
            const I = t.icon;
            return (
              <Link key={t.title} href={t.href} className="ix-chip group flex flex-col rounded-2xl border border-white/10 bg-white/[0.06] p-4 hover:border-white/30 hover:bg-white/10 sm:p-5">
                <span className="grid size-10 place-items-center rounded-xl bg-white/10 text-glow"><I className="size-5" /></span>
                <span className="mt-4 font-display text-[16px] font-bold leading-tight">{t.title}</span>
                <span className="mt-1 text-[12.5px] leading-snug text-white/60">{t.body}</span>
              </Link>
            );
          })}
        </div>
      </div>
      {rich === "ideas" && fresh.length > 0 && (
        <div className="mt-8 grid grid-cols-2 gap-3 border-t border-white/10 pt-8 lg:grid-cols-4">
          {fresh.map((i) => (
            <Link key={i.slug} href={`/ideas/${i.slug}`} className="ix-chip group flex flex-col overflow-hidden rounded-2xl bg-white text-ink">
              <span className="relative block aspect-[16/10] overflow-hidden bg-mist"><Img src={i.image} alt="" className="size-full transition duration-700 group-hover:scale-105" /></span>
              <span className="flex flex-1 flex-col p-3.5">
                <span className="font-display text-[15px] font-bold leading-tight">{i.title}</span>
                <span className="mt-auto pt-2 text-[12px] font-semibold text-brand">{formatInvestment(i.investment_min, i.investment_max)}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
      {rich === "ideas" && fresh.length === 0 && ideas.length > 0 && (
        <div className="mt-8 grid grid-cols-2 gap-3 border-t border-white/10 pt-8 lg:grid-cols-4">
          {ideas.map((t) => (
            <TypeCard key={t.slug} t={t} dense className="border-white/10 text-ink" />
          ))}
        </div>
      )}
      {rich === "bulk" && bulk.length > 0 && (
        <div className="mt-8 grid grid-cols-2 gap-3 border-t border-white/10 pt-8 lg:grid-cols-5">
          {bulk.slice(0, 5).map((p2, i) => (
            <div key={p2.id} className={cn(i > 3 && "max-lg:hidden")}>
              <ProductCard p={p2} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ForYou({ ideas, fresh = [], bulk }: { ideas: BusinessTypeCard[]; fresh?: Idea[]; bulk: ProductCardData[] }) {
  return (
    <div className="wrap">
      {/* Neutral: shown until an intent is known */}
      <div data-for="none" className="rounded-[28px] border border-line bg-mist/60 p-6 sm:p-9">
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <Kicker>Start here</Kicker>
            <h2 className="mag-title mt-3">
              What brings you <span className="mag-accent">to Sky?</span>
            </h2>
            <p className="mt-3 max-w-md text-[15px] text-muted">Pick one and we&apos;ll put what matters first. You can change it any time.</p>
          </div>
          <ul className="flex flex-wrap gap-2.5">
            {INTENTS.map((i) => (
              <li key={i.id}>
                <Link href={i.href} data-set-intent={i.id} title={i.line} className="ix-chip inline-flex h-11 items-center rounded-full border border-line bg-white px-5 text-[14px] font-semibold text-ink shadow-card hover:border-brand hover:text-brand">
                  {i.chip}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {(Object.keys(PANELS) as IntentId[]).map((id) => (
        <Panel key={id} id={id} ideas={ideas} fresh={fresh} bulk={bulk} />
      ))}
    </div>
  );
}

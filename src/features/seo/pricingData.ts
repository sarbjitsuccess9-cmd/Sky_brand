import "server-only";
import { listEnginePlans, type Plan } from "@/features/home/plans";
import { PLAN_LABEL, planRank, type PlanTier } from "@/features/home/planRank";
import { CYCLES, PLAN_GST, cyclePrice } from "@/features/engine/billing/plan";
import { freeTrialMonths, getSetting } from "@/lib/settings";
import { formatINR } from "@/lib/format";

// Everything /pricing shows besides the plan rows themselves. Prices, names, taglines, free months and the comparison matrix are read
// from subscription_plans + sky_plan_details (Admin → Plans) — nothing priced is written here.

/** Features that the code gates by plan (planAtLeast). Keep in step with src/app/engine/billing/page.tsx UNLOCKS and the
 *  *_MIN_PLAN constants named in each note. Only features that are gated live here; everything else is in the plan's own feature list. */
export const GATED: { label: string; min: PlanTier; note: string }[] = [
  { label: "Marketplace listing, ads tracker, funding desk, upcoming-sales calendar", min: "spark", note: "Open on every plan." },
  { label: "Invoices and bill generator", min: "ignite", note: "GST-ready invoices, reports and recurring bills (INVOICING_MIN_PLAN)." },
  { label: "Supply-chain pipeline builder", min: "ascend", note: "Custom supplier-to-customer chains and automation; supplier sourcing help is free from this plan." },
  { label: "Lead generator, unlimited", min: "summit", note: "Free for your first month on any plan; unlimited from Summit, or buy leads by impressions." },
  { label: "Network (MLM) business builder", min: "summit", note: "Design and run your own network plan." },
  { label: "Your own payment gateway", min: "summit", note: "Razorpay, Cashfree or Paytm connected to your store so customer payments reach you directly (OWN_GATEWAY_MIN_PLAN)." },
  { label: "Android and iOS apps for your brand", min: "titan", note: "A web app (PWA) is on lower plans." },
];

/** Who each plan is for — plain guidance, no prices. */
export const SUITS: Record<string, string> = {
  spark: "A first online presence: a brand website, a marketplace listing, the back office and one filed document, without paying for tools you will not use yet.",
  ignite: "Founders ready for first orders: more paperwork handled, invoices, marketplace sync and an installable web app for the store.",
  ascend: "A growing seller who wants a named manager, ad credits and a supply chain set up properly.",
  summit: "A team running it like a company: unlimited lead generation, your own payment gateway, a network builder and customer care for your own business.",
  titan: "Multi-city scale: your own Android and iOS apps, a dedicated care desk and a specialist team behind you.",
  empire: "Groups, franchises and exporters that need a custom setup — priced after a conversation, not from a list.",
};

export type PricingModel = {
  plans: Plan[];
  trialMonths: number;
  trialPlan: string;
  gst: number;
  /** monthly price excl. GST of the cheapest paid plan */
  from: number | null;
  yearly: { months: number; freeMonths: number };
  halfYearly: { months: number; freeMonths: number };
  perMonthYearly: (p: Plan) => number;
  faqs: { q: string; a: string }[];
};

export async function loadPricing(): Promise<PricingModel> {
  const [plans, trialMonths, trialPlan] = await Promise.all([listEnginePlans(), freeTrialMonths(), getSetting("trial_plan", "ignite")]);
  // Only the six tiered plans are for sale; legacy ids kept in the table (starter, growth, …) have no tier.
  const tiered = plans.filter((p) => (["spark", "ignite", "ascend", "summit", "titan", "empire"] as string[]).includes(p.plan_id)).sort((a, b) => planRank(a.plan_id) - planRank(b.plan_id));
  const list = tiered.length ? tiered : plans;
  const paid = list.filter((p) => !p.contact_only && p.plan_price > 0);
  const from = paid.length ? Math.min(...paid.map((p) => p.plan_price)) : null;
  const cheapest = paid.find((p) => p.plan_price === from);
  const freeOnes = list.filter((p) => p.free_months > 0).map((p) => `${p.plan_name} (${p.free_months} ${p.free_months === 1 ? "month" : "months"})`);
  const y = CYCLES.yearly, h = CYCLES.halfyearly;
  const faqs: { q: string; a: string }[] = [
    { q: "How much does Sky Brand cost?", a: from && cheapest ? `Business Engine plans start at ${formatINR(from)} per month (${cheapest.plan_name}) plus ${PLAN_GST}% GST, and go up in steps as you unlock more tools. The top plan is quoted after a conversation. Every price on this page is read live from our plan list, so it matches what you see at checkout.` : "Business Engine plans are listed on this page with their monthly price. The top plan is quoted after a conversation." },
    { q: "Is GST included in the plan price?", a: `No. The price shown is per month before GST. GST at ${PLAN_GST}% is added at checkout and you receive a GST invoice.` },
    { q: "Are there free months?", a: freeOnes.length ? `Some plans include free months for first-time use: ${freeOnes.join(", ")}. Free months can be claimed once per plan on an account. ${trialMonths ? `New businesses also start with a ${trialMonths}-month trial of the ${trialPlan.charAt(0).toUpperCase()}${trialPlan.slice(1)} plan.` : ""}`.trim() : "Free months, where they apply, are shown on the plan card." },
    { q: "Can I pay for several months at once?", a: `Yes. Besides monthly billing you can pay for 6 months and get ${h.freeMonths} month free, or for 12 months and get ${y.freeMonths} months free. The effective monthly price for the yearly option is shown on each plan card.` },
    { q: "How do I pay?", a: "Online through Razorpay checkout — UPI, cards and net banking — with a GST invoice. If you prefer, our team can help you complete payment on a call." },
    { q: "What is the difference between a plan and a marketplace listing fee?", a: "A plan pays for the tools you use to run your business: your own storefront, the back office, invoices, documents help, lead tools and more. Selling on the Sky Brand marketplace is one part of that. Check how any other platform charges before you compare — models differ and change." },
    { q: "Does a higher plan guarantee more sales or a better position in search?", a: "No. A plan gives you tools and services. Sales depend on your products, prices and effort; we do not promise orders, rankings or revenue. Paid promotion on the marketplace is clearly marked as promotion." },
    { q: "What is Empire?", a: "Empire is for groups, franchises and exporters that need a custom website, apps, integrations and a specialist team. It has no list price; talk to us and we will scope it with you." },
    { q: "Which plan should I start with?", a: "Start with the lightest plan that covers your next three months: if you only need a store and a marketplace listing, begin small; if you want invoicing and more documents filed, look at the next step. You can pick a different plan later in Business Engine → Plan & billing." },
  ];
  return { plans: list, trialMonths, trialPlan, gst: PLAN_GST, from, yearly: { months: y.months, freeMonths: y.freeMonths }, halfYearly: { months: h.months, freeMonths: h.freeMonths }, perMonthYearly: (p) => cyclePrice(p.plan_price, "yearly").perMonth, faqs };
}

export const tierLabel = (id: string) => PLAN_LABEL[id as PlanTier] ?? id;

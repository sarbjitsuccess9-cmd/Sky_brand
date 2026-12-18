import Link from "next/link";
import { Check, Minus, Sparkles } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, faqLd } from "@/features/seo/jsonld";
import { pricingCatalogLd } from "@/features/seo/pricingLd";
import { GATED, SUITS, loadPricing, tierLabel } from "@/features/seo/pricingData";
import { FaqList, PageHero } from "@/features/seo/components/Parts";
import { PLAN_ROWS } from "@/features/home/planRows";
import { PLAN_LABEL, planRank, type PlanTier } from "@/features/home/planRank";
import { ButtonLink } from "@/components/ui/Button";
import { absUrl } from "@/features/seo/site";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = buildMetadata({
  title: "Sky Brand plans and pricing for sellers and founders",
  description: "Every Business Engine plan from Spark to Empire: monthly price in INR, what each plan unlocks, a side-by-side comparison, free months and answers to common questions.",
  path: "/pricing",
  kicker: "Pricing",
});

function Cell({ v }: { v: string | boolean | undefined }) {
  if (v === true) return <><Check className="size-4 text-ok" aria-hidden /><span className="sr-only">Included</span></>;
  if (v === false || v === undefined || v === "—" || v === "-") return <><Minus className="size-4 text-faint" aria-hidden /><span className="sr-only">Not included</span></>;
  return <>{String(v)}</>;
}

export default async function PricingPage() {
  const m = await loadPricing();
  const { plans } = m;
  const rows = PLAN_ROWS.filter((r) => plans.some((p) => p.matrix[r.key] !== undefined));
  const faqs = m.faqs;
  const hot = plans.find((p) => p.is_featured)?.plan_id;
  return (
    <>
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "Pricing", path: "/pricing" }]),
        pricingCatalogLd(plans),
        { "@context": "https://schema.org", "@type": "WebPage", "@id": `${absUrl("/pricing")}#webpage`, name: "Sky Brand plans and pricing", url: absUrl("/pricing"), inLanguage: "en-IN", isPartOf: { "@id": `${absUrl("/")}#website` }, mainEntity: { "@id": `${absUrl("/pricing")}#plans` } },
        faqLd(faqs),
      ].filter(Boolean) as Record<string, unknown>[]} />
      <PageHero
        eyebrow="Pricing"
        title="Plans that grow with"
        accent="your business."
        intro={`${m.from ? `Business Engine plans start at ${formatINR(m.from)} a month.` : "Pick the Business Engine plan that fits."} Prices are per month in rupees before ${m.gst}% GST, read live from our plan list. The amount at checkout is final.`}
        crumbs={[{ name: "Home", href: "/" }, { name: "Pricing" }]}
      />

      <div className="wrap py-10 sm:py-14">
        {/* Plan cards */}
        <section aria-labelledby="plans-h">
          <h2 id="plans-h" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Choose a plan</h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">Each plan includes everything in the one before it. {m.trialMonths ? `New businesses start with a ${m.trialMonths}-month trial of ${tierLabel(m.trialPlan)}. ` : ""}Pay monthly, or pay for {m.halfYearly.months} months and get {m.halfYearly.freeMonths} free, or {m.yearly.months} months and get {m.yearly.freeMonths} free.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((p) => {
              const featured = p.plan_id === hot;
              return (
                <article key={p.plan_id} id={p.plan_id} className={cn("flex scroll-mt-28 flex-col rounded-3xl border bg-white p-6", featured ? "border-brand shadow-lift ring-2 ring-brand/20" : "border-line shadow-card")}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-2xl font-extrabold tracking-tight">{p.plan_name}</h3>
                    {p.free_months > 0 ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand"><Sparkles className="size-3" aria-hidden /> {p.free_months} {p.free_months === 1 ? "month" : "months"} free</span> : p.badge ? <span className="shrink-0 rounded-full bg-mist px-2.5 py-1 text-[11px] font-bold text-muted">{p.badge}</span> : null}
                  </div>
                  <p className="mt-2 text-[14px] leading-snug text-muted">{p.tagline}</p>
                  <div className="mt-4">
                    {p.contact_only || p.plan_price <= 0 ? (
                      <p className="font-display text-3xl font-extrabold tracking-tight">Let&apos;s talk</p>
                    ) : (
                      <>
                        <p className="font-display text-3xl font-extrabold tabular-nums tracking-tight">{formatINR(p.plan_price)}<span className="ml-1 text-base font-medium text-muted">/ month</span></p>
                        <p className="mt-0.5 text-[12.5px] text-muted">+ {m.gst}% GST · {formatINR(m.perMonthYearly(p))}/month on the {m.yearly.months}-month option</p>
                      </>
                    )}
                  </div>
                  {SUITS[p.plan_id] && <p className="mt-3 rounded-xl bg-mist p-3 text-[13px] leading-relaxed text-ink/80"><b>Suits:</b> {SUITS[p.plan_id]}</p>}
                  <ul className="mt-4 flex-1 space-y-2">
                    {p.features.map((f) => <li key={f} className="flex gap-2 text-[13.5px]"><Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden /><span>{f}</span></li>)}
                  </ul>
                  <ButtonLink href={p.contact_only || p.plan_price <= 0 ? "/partner" : `/start?plan=${p.plan_id}`} className="mt-6 w-full justify-center">
                    {p.contact_only || p.plan_price <= 0 ? "Talk to us" : p.free_months ? `Start ${p.plan_name} — ${p.free_months} ${p.free_months === 1 ? "month" : "months"} free` : `Choose ${p.plan_name}`}
                  </ButtonLink>
                </article>
              );
            })}
          </div>
        </section>

        {/* Comparison table */}
        <section className="mt-14" aria-labelledby="compare-h">
          <h2 id="compare-h" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Compare every plan side by side</h2>
          <div className="relative mt-5 overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-[820px] text-left text-[13.5px]">
              <caption className="sr-only">Comparison of Sky Brand Business Engine plans</caption>
              <thead>
                <tr className="border-b border-line bg-mist/60">
                  <th scope="col" className="sticky left-0 bg-mist p-3 text-[12px] font-semibold uppercase tracking-wide text-muted">What you get</th>
                  {plans.map((p) => <th scope="col" key={p.plan_id} className={cn("p-3 font-display text-[15px] font-bold", p.plan_id === hot && "text-brand")}>{p.plan_name}</th>)}
                </tr>
                <tr className="border-b border-line">
                  <th scope="row" className="sticky left-0 bg-white p-3 font-medium">Price per month</th>
                  {plans.map((p) => <td key={p.plan_id} className="p-3 font-semibold tabular-nums">{p.contact_only || p.plan_price <= 0 ? "On request" : `${formatINR(p.plan_price)} + GST`}</td>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-b border-line/70 last:border-0">
                    <th scope="row" className="sticky left-0 bg-white p-3 font-medium">{r.label}</th>
                    {plans.map((p) => <td key={p.plan_id} className="p-3"><Cell v={p.matrix[r.key]} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* What unlocks where */}
        <section className="mt-14" aria-labelledby="unlock-h">
          <h2 id="unlock-h" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">What each step unlocks</h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">These Business Engine tools switch on at a particular plan. Everything on a lower plan stays included.</p>
          <ul className="mt-5 grid gap-3 md:grid-cols-2">
            {[...GATED].sort((a, b) => planRank(a.min) - planRank(b.min)).map((g) => (
              <li key={g.label} className="rounded-2xl border border-line bg-white p-4">
                <p className="eyebrow text-brand">{g.min === "spark" ? "Every plan" : `From ${PLAN_LABEL[g.min as PlanTier]}`}</p>
                <p className="mt-1 font-semibold">{g.label}</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{g.note}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Honest guidance */}
        <section className="mt-14 grid gap-6 rounded-3xl bg-mist p-6 sm:p-8 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">How to pick without overpaying</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ink/85 marker:text-brand">
              <li>Start with what you need for the next three months, not the next three years.</li>
              <li>If you issue invoices to businesses, check the plan that includes the invoice generator.</li>
              <li>If you need suppliers and a custom chain, look at the plan with the pipeline builder.</li>
              <li>Selling nationally with a team? Look at the plans with your own payment gateway and the lead generator.</li>
              <li>Unsure? <Link href="/enquire" className="font-semibold text-brand hover:underline">Ask us</Link> — we will tell you if a smaller plan is enough.</li>
            </ul>
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">Compare before you decide</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink/85">Sky Brand is a platform where you own a storefront and run the business, not only a place to be listed. Read how that differs from directories and marketplaces, and when another platform may suit you better.</p>
            <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
              <Link href="/why-sky-brand" className="text-brand hover:underline">Why Sky Brand →</Link>
              <Link href="/compare" className="text-brand hover:underline">All comparisons →</Link>
              <Link href="/insights" className="text-brand hover:underline">Business insights →</Link>
            </div>
          </div>
        </section>

        <FaqList heading="Pricing questions" items={faqs.map((f) => ({ q: f.q, a: <p>{f.a}</p> }))} />
        <p className="mt-8 max-w-3xl text-[12px] leading-relaxed text-muted">Prices are in Indian rupees per month, exclusive of GST, and can be changed by Sky Brand; the amount at checkout is final. A plan gives you tools and services — it does not guarantee orders, rankings or revenue.</p>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 1800s and right away when staff edit it
// (revalidatePath in src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 1800;

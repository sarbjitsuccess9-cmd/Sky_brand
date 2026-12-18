import { absUrl } from "./site";

// Structured data for the plan prices. Pure: pass the plans from `listEnginePlans()` (src/features/home/plans.ts) — prices are never
// typed here, so a change in Admin → Plans reaches the JSON-LD with the next ISR refresh.
//
//   const plans = await listEnginePlans();
//   <JsonLd data={planOffersLd(plans)} />                          // Offer list (homepage, /you)
//   <JsonLd data={pricingCatalogLd(plans)} />                      // OfferCatalog (/pricing)
//
// Plans with contact_only (Empire) or a zero price are not offers: they are left out of the Offer list and described in the
// catalog's description instead, so no page ever claims a price we do not charge.

type LD = Record<string, unknown>;
const CTX = "https://schema.org";

export type PlanLdInput = {
  plan_id: string;
  plan_name: string;
  plan_price: number;
  tagline?: string;
  contact_only?: boolean;
  features?: string[];
};

const PRICING_PATH = "/pricing";
/** Billing duration of every listed price: Sky Brand plans are priced per month (GST extra at checkout). */
const MONTH = { billingDuration: 1, unitCode: "MON" } as const;

const sellable = (p: PlanLdInput) => !p.contact_only && Number.isFinite(p.plan_price) && p.plan_price > 0;

const orgRef = { "@type": "Organization", name: "Sky Brand", url: absUrl("/") };

/** One schema.org Offer per paid plan. Price is the monthly price excluding GST (GST is added at checkout). */
export function planOffersLd(plans: PlanLdInput[]): LD[] {
  return plans.filter(sellable).map((p) => ({
    "@context": CTX,
    "@type": "Offer",
    name: `${p.plan_name} plan — Sky Brand Business Engine`,
    description: p.tagline?.replace(/\s+/g, " ").trim() || `${p.plan_name} plan for the Sky Brand Business Engine.`,
    url: absUrl(`${PRICING_PATH}#${p.plan_id}`),
    price: Number(p.plan_price.toFixed(2)),
    priceCurrency: "INR",
    availability: "https://schema.org/InStock",
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: Number(p.plan_price.toFixed(2)),
      priceCurrency: "INR",
      billingDuration: MONTH.billingDuration,
      unitCode: MONTH.unitCode,
      valueAddedTaxIncluded: false,
    },
    seller: orgRef,
    itemOffered: { "@type": "Service", name: `Sky Brand Business Engine — ${p.plan_name}`, provider: orgRef, areaServed: { "@type": "Country", name: "India" } },
  }));
}

/** The lowest price among sellable plans, for "Plans from ₹X" copy. null when nothing is for sale. */
export function lowestPlanPrice(plans: PlanLdInput[]): number | null {
  const prices = plans.filter(sellable).map((p) => p.plan_price);
  return prices.length ? Math.min(...prices) : null;
}

/** OfferCatalog for /pricing: every plan as a catalog entry (priced ones as Offers, contact-only ones as a described Service). */
export function pricingCatalogLd(plans: PlanLdInput[]): LD {
  const offers = planOffersLd(plans).map(({ "@context": _c, ...o }) => o);
  const custom = plans.filter((p) => !sellable(p));
  return {
    "@context": CTX,
    "@type": "OfferCatalog",
    "@id": `${absUrl(PRICING_PATH)}#plans`,
    name: "Sky Brand Business Engine plans",
    url: absUrl(PRICING_PATH),
    description: `Monthly plans for the Sky Brand Business Engine, prices in INR excluding GST.${custom.length ? ` ${custom.map((p) => p.plan_name).join(", ")}: quoted on request.` : ""}`,
    itemListElement: [
      ...offers,
      ...custom.map((p) => ({ "@type": "Service", name: `Sky Brand Business Engine — ${p.plan_name}`, description: p.tagline?.replace(/\s+/g, " ").trim() || `${p.plan_name}: quoted on request.`, url: absUrl(`${PRICING_PATH}#${p.plan_id}`), provider: orgRef })),
    ],
  };
}

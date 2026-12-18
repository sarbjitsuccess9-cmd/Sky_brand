import "server-only";
import { JsonLd } from "./jsonld";
import { absUrl } from "./site";
import { getSeoSettings } from "./settings";
import { listCategories } from "@/features/catalog/queries";
import { listEnginePlans } from "@/features/home/plans";
import { idSlug } from "@/lib/format";

// Homepage structured data beyond Organization + WebSite (those are in the site layout): the page itself, the product categories as an
// ItemList, and the Business Engine plans as an OfferCatalog with real prices — so prices are reachable without JavaScript or a login.
// Everything is read from the database (nothing hard-coded), and every Offer has price + priceCurrency.
export async function HomeJsonLd() {
  const [s, cats, plans] = await Promise.all([getSeoSettings(), listCategories().catch(() => []), listEnginePlans().catch(() => [])]);
  const org = { "@id": `${absUrl("/")}#organization` };
  const nodes: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${absUrl("/")}#webpage`,
      url: absUrl("/"),
      name: `${s.org_name} — shop, sell and start a business in India`,
      description: s.org_description,
      inLanguage: "en-IN",
      isPartOf: { "@id": `${absUrl("/")}#website` },
      about: org,
      primaryImageOfPage: { "@type": "ImageObject", url: absUrl(s.default_og_image || "/media/brand/og-image.jpg") },
    },
  ];
  const top = cats.filter((c) => c.product_count > 0).slice(0, 16);
  if (top.length) {
    nodes.push({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Shop by category",
      itemListElement: top.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, url: absUrl(`/shop/category/${idSlug(c.id, c.name)}`) })),
    });
  }
  const priced = plans.filter((p) => !p.contact_only && p.plan_price > 0);
  if (priced.length) {
    nodes.push({
      "@context": "https://schema.org",
      "@type": "OfferCatalog",
      name: "Sky Brand Business Engine plans",
      url: absUrl("/you#plans"),
      provider: org,
      itemListElement: priced.map((p) => ({
        "@type": "Offer",
        name: `${p.plan_name} plan`,
        description: p.tagline || undefined,
        url: absUrl("/you#plans"),
        price: String(p.plan_price),
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
        seller: org,
        priceSpecification: { "@type": "UnitPriceSpecification", price: String(p.plan_price), priceCurrency: "INR", billingDuration: p.plan_duration_months, unitCode: "MON" },
      })),
    });
  }
  return <JsonLd data={nodes} />;
}

import "server-only";
import { absUrl } from "./site";
import { getSeoSettings } from "./settings";
import { getSocialHandles } from "./social";
import { getSettings } from "@/lib/settings";

// Structured data. Builders are pure (return plain objects) so they can be unit-checked by the daily health run.
type LD = Record<string, unknown>;
const CTX = "https://schema.org";
const safe = (d: unknown) => JSON.stringify(d).replace(/</g, "\\u003c").replace(new RegExp(String.fromCharCode(92)+"u2028|"+String.fromCharCode(92)+"u2029","g"), "");

export function JsonLd({ data }: { data: LD | LD[] | null | undefined }) {
  if (!data) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safe(data) }} />;
}

const strip = (o: LD): LD => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));

export function organizationLd(o: { name: string; legalName?: string; description?: string; logo?: string; sameAs: string[]; email?: string; phone?: string; foundingDate?: string; locality?: string; region?: string }): LD {
  return strip({
    "@context": CTX,
    "@type": "Organization",
    "@id": `${absUrl("/")}#organization`,
    name: o.name,
    legalName: o.legalName,
    url: absUrl("/"),
    logo: absUrl(o.logo || "/icons/icon-192.png"),
    description: o.description,
    sameAs: o.sameAs.length ? o.sameAs : undefined,
    email: o.email,
    telephone: o.phone,
    foundingDate: o.foundingDate,
    contactPoint: o.email || o.phone ? strip({ "@type": "ContactPoint", contactType: "customer support", email: o.email, telephone: o.phone, areaServed: "IN", availableLanguage: ["English", "Hindi"] }) : undefined,
    areaServed: { "@type": "Country", name: "India" },
    address: strip({ "@type": "PostalAddress", addressLocality: o.locality, addressRegion: o.region, addressCountry: "IN" }),
    knowsAbout: ["online marketplace", "starting a business in India", "B2B sourcing", "ecommerce storefronts", "business loans and funding", "GST and invoicing for small business"],
  });
}

export const websiteLd = (name: string): LD => ({
  "@context": CTX,
  "@type": "WebSite",
  "@id": `${absUrl("/")}#website`,
  name,
  url: absUrl("/"),
  inLanguage: "en-IN",
  publisher: { "@id": `${absUrl("/")}#organization` },
  potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${absUrl("/shop")}?q={search_term_string}` }, "query-input": "required name=search_term_string" },
});

export const breadcrumbLd = (items: { name: string; path: string }[]): LD => ({
  "@context": CTX,
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absUrl(it.path) })),
});

export const faqLd = (faqs: { q: string; a: string }[]): LD | null =>
  faqs.length
    ? { "@context": CTX, "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }
    : null;

export function articleLd(a: { headline: string; description: string; path: string; image?: string; published?: string; modified?: string; author: string; keywords?: string; section?: string; wordCount?: number }): LD {
  return strip({
    "@context": CTX,
    "@type": "BlogPosting",
    headline: a.headline.slice(0, 110),
    description: a.description,
    mainEntityOfPage: { "@type": "WebPage", "@id": absUrl(a.path) },
    image: a.image ? [absUrl(a.image)] : undefined,
    datePublished: a.published,
    dateModified: a.modified || a.published,
    author: { "@type": "Person", name: a.author },
    publisher: { "@id": `${absUrl("/")}#organization` },
    keywords: a.keywords,
    articleSection: a.section,
    wordCount: a.wordCount,
    inLanguage: "en-IN",
  });
}

export function videoLd(v: { name: string; description: string; path: string; contentUrl: string; thumbnail: string; uploaded: string; durationSec?: number | null; transcript?: string | null }): LD {
  return strip({
    "@context": CTX,
    "@type": "VideoObject",
    name: v.name,
    description: v.description,
    thumbnailUrl: [absUrl(v.thumbnail)],
    uploadDate: v.uploaded,
    contentUrl: absUrl(v.contentUrl),
    embedUrl: absUrl(v.path),
    duration: v.durationSec ? `PT${Math.floor(v.durationSec / 60)}M${v.durationSec % 60}S` : undefined,
    transcript: v.transcript ? v.transcript.slice(0, 20000) : undefined,
    publisher: { "@id": `${absUrl("/")}#organization` },
  });
}

export function courseLd(c: { name: string; description: string; path: string; price?: number; provider?: string }): LD {
  return strip({
    "@context": CTX,
    "@type": "Course",
    name: c.name,
    description: c.description,
    url: absUrl(c.path),
    provider: { "@type": "Organization", name: c.provider || "Sky Academy", sameAs: absUrl("/learn") },
    offers: c.price !== undefined ? { "@type": "Offer", price: c.price.toFixed(2), priceCurrency: "INR", category: c.price === 0 ? "Free" : "Paid" } : undefined,
  });
}

export function eventLd(e: { name: string; description: string; path: string; start: string; end?: string; online: boolean; city?: string | null; state?: string | null; venue?: string | null; price?: number; image?: string; organizer?: string; cancelled?: boolean }): LD {
  return strip({
    "@context": CTX,
    "@type": "Event",
    name: e.name,
    description: e.description,
    url: absUrl(e.path),
    startDate: e.start,
    endDate: e.end,
    eventStatus: e.cancelled ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: e.online ? "https://schema.org/OnlineEventAttendanceMode" : "https://schema.org/OfflineEventAttendanceMode",
    location: e.online
      ? { "@type": "VirtualLocation", url: absUrl(e.path) }
      : { "@type": "Place", name: e.venue || e.city || "Venue", address: { "@type": "PostalAddress", addressLocality: e.city, addressRegion: e.state, addressCountry: "IN" } },
    image: e.image ? [absUrl(e.image)] : undefined,
    organizer: { "@type": "Organization", name: e.organizer || "Sky Brand", url: absUrl("/") },
    offers: e.price !== undefined ? { "@type": "Offer", price: e.price.toFixed(2), priceCurrency: "INR", availability: "https://schema.org/InStock", url: absUrl(e.path) } : undefined,
  });
}

/** Service area page / local landing: an ItemList of real businesses plus the Service Sky provides there. */
export function localServiceLd(l: { name: string; description: string; path: string; area: string; areaType: "State" | "City"; items: { name: string; path: string }[] }): LD[] {
  const out: LD[] = [
    {
      "@context": CTX,
      "@type": "Service",
      name: l.name,
      description: l.description,
      url: absUrl(l.path),
      provider: { "@id": `${absUrl("/")}#organization` },
      areaServed: { "@type": l.areaType === "State" ? "State" : "City", name: l.area, containedInPlace: { "@type": "Country", name: "India" } },
      serviceType: "Online marketplace and business-setup platform",
    },
  ];
  if (l.items.length) {
    out.push({ "@context": CTX, "@type": "ItemList", name: `Businesses in ${l.area}`, itemListElement: l.items.slice(0, 30).map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: absUrl(it.path) })) });
  }
  return out;
}

export function storeLd(s: { name: string; description: string; path: string; image?: string; city?: string | null; state?: string | null; phone?: string | null; since?: string | null; rating?: { value: number; count: number } | null; products: { name: string; path: string; price: number; image?: string }[]; sameAs?: string[] }): LD[] {
  const biz = strip({
    "@context": CTX,
    "@type": "Store",
    "@id": `${absUrl(s.path)}#store`,
    name: s.name,
    description: s.description,
    url: absUrl(s.path),
    image: s.image ? absUrl(s.image) : undefined,
    telephone: s.phone || undefined, // callers pass it only when the owner made contact public
    address: s.city || s.state ? { "@type": "PostalAddress", addressLocality: s.city || undefined, addressRegion: s.state || undefined, addressCountry: "IN" } : undefined,
    foundingDate: s.since ? s.since.slice(0, 10) : undefined,
    sameAs: s.sameAs?.length ? s.sameAs : undefined,
    aggregateRating: s.rating && s.rating.count > 0 ? { "@type": "AggregateRating", ratingValue: s.rating.value.toFixed(1), reviewCount: s.rating.count, bestRating: 5, worstRating: 1 } : undefined,
  });
  const out: LD[] = [biz];
  if (s.products.length) {
    out.push({
      "@context": CTX,
      "@type": "ItemList",
      name: `Products from ${s.name}`,
      itemListElement: s.products.slice(0, 24).map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: strip({ "@type": "Product", name: p.name, url: absUrl(p.path), image: p.image ? absUrl(p.image) : undefined, offers: { "@type": "Offer", priceCurrency: "INR", price: p.price.toFixed(2) } }),
      })),
    });
  }
  return out;
}

export function itemListLd(name: string, items: { name: string; path: string }[]): LD {
  return { "@context": CTX, "@type": "ItemList", name, itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: absUrl(it.path) })) };
}

/** Organization + WebSite for every public page (placed once in the site layout). sameAs comes from sky_social_handles. */
export async function SiteJsonLd() {
  const [s, handles, g] = await Promise.all([getSeoSettings(), getSocialHandles(), getSettings()]);
  return (
    <JsonLd
      data={[
        organizationLd({ name: s.org_name, legalName: s.org_legal_name || undefined, description: s.org_description, sameAs: handles.map((h) => h.url), email: g.support_email || s.grievance_email || "support@skybrand.in", phone: (g.support_phone || "+91 80 4718 2026").replace(/[^\d+]/g, "") }),
        websiteLd(s.org_name),
      ]}
    />
  );
}

/** Verification meta tags + analytics ids from Admin → SEO → Settings. React 19 hoists <meta>/<script> into <head>. */
export async function SeoHead() {
  const s = await getSeoSettings();
  const ga = /^G-[A-Z0-9]{4,14}$/.test(s.ga_measurement_id) ? s.ga_measurement_id : "";
  const gtm = /^GTM-[A-Z0-9]{4,10}$/.test(s.gtm_id) ? s.gtm_id : "";
  return (
    <>
      {s.gsc_verification && <meta name="google-site-verification" content={s.gsc_verification} />}
      {s.bing_verification && <meta name="msvalidate.01" content={s.bing_verification} />}
      {/* Analytics never compete with the page: the queue stub is instant, the library loads after the page has finished and the browser is idle. */}
      {ga && <script dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga}');(function(){function l(){var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=${ga}';document.head.appendChild(s)}function r(){(window.requestIdleCallback||function(f){setTimeout(f,1500)})(l)}document.readyState==='complete'?r():addEventListener('load',r)})();` }} />}
      {gtm && <script dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});(function(){function l(){var j=document.createElement('script');j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id=${gtm}';document.head.appendChild(j)}function r(){(window.requestIdleCallback||function(f){setTimeout(f,1500)})(l)}document.readyState==='complete'?r():addEventListener('load',r)})();` }} />}
    </>
  );
}

import "server-only";
import { JsonLd } from "@/features/seo/jsonld";
import { absUrl } from "@/features/seo/site";
import type { Offer, Slot } from "./types";

type LD = Record<string, unknown>;
const strip = (o: LD): LD => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)));

/** schema.org markup for one bookable offer. Prices only appear when the owner set them (we never invent one). */
export function offerLd(o: Offer, brand: string, url: string, slots: Slot[], price: number | null): LD {
  const provider = { "@type": "Organization", name: brand };
  const live = slots.filter((s) => s.status !== "cancelled" && s.capacity > s.booked);
  const offers = price ? { "@type": "Offer", price, priceCurrency: "INR", url: absUrl(url), availability: o.kind === "route" || o.kind === "event" ? (live.length ? "https://schema.org/InStock" : "https://schema.org/SoldOut") : "https://schema.org/InStock" } : undefined;
  const base = { "@context": "https://schema.org", name: o.title, description: o.summary || o.description?.slice(0, 300), image: o.image ? absUrl(o.image) : undefined, url: absUrl(url) };
  if (o.kind === "route") {
    return strip({ ...base, "@type": "Trip", provider, itinerary: { "@type": "ItemList", itemListElement: [o.from_place, o.to_place].filter(Boolean).map((n, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "Place", name: n } })) }, offers });
  }
  if (o.kind === "room") {
    return strip({ ...base, "@type": "HotelRoom", occupancy: { "@type": "QuantitativeValue", maxValue: o.data.max_guests ?? 2 }, amenityFeature: (o.data.amenities ?? []).map((a) => ({ "@type": "LocationFeatureSpecification", name: a, value: true })), containedInPlace: o.city ? { "@type": "Place", name: o.city } : undefined, offers });
  }
  const upcoming = live[0] ?? slots.find((x) => x.status !== "cancelled");
  if (o.kind === "event" && upcoming) {
    const next = upcoming;
    return strip({ ...base, "@type": "Event", startDate: next ? next.starts_at.replace(" ", "T") + "+05:30" : undefined, eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode", location: { "@type": "Place", name: o.city || brand, address: o.city }, organizer: provider, offers });
  }
  if (o.kind === "menu") {
    const items = o.data.items ?? [];
    const cats = [...new Set(items.map((i) => i.cat || "Menu"))];
    return strip({ ...base, "@type": "Menu", provider, hasMenuSection: cats.map((c) => ({ "@type": "MenuSection", name: c, hasMenuItem: items.filter((i) => (i.cat || "Menu") === c).map((i) => strip({ "@type": "MenuItem", name: i.name, description: i.desc, suitableForDiet: i.veg === true ? "https://schema.org/VegetarianDiet" : undefined, offers: { "@type": "Offer", price: i.price, priceCurrency: "INR" } })) })) });
  }
  if (o.kind === "plan") {
    const days = o.data.period === "week" ? "P1W" : o.data.period === "year" ? "P1Y" : o.data.period === "quarter" ? "P3M" : "P1M";
    return strip({ ...base, "@type": "Service", provider, serviceType: "Membership", areaServed: o.city ?? "India", offers: price ? { "@type": "Offer", priceCurrency: "INR", url: absUrl(url), availability: "https://schema.org/InStock", priceSpecification: { "@type": "UnitPriceSpecification", price, priceCurrency: "INR", billingDuration: days } } : undefined });
  }
  if (o.kind === "auction") {
    const closed = o.data.closed || (o.data.ends_at ? o.data.ends_at.replace("T", " ") <= new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 16).replace("T", " ") : false);
    return strip({ ...base, "@type": "Product", brand: provider, offers: price ? strip({ "@type": "Offer", price, priceCurrency: "INR", url: absUrl(url), availability: closed ? "https://schema.org/SoldOut" : "https://schema.org/InStock", priceValidUntil: o.data.ends_at?.slice(0, 10) }) : undefined });
  }
  if (o.kind === "campaign") {
    return strip({ ...base, "@type": "Service", provider, serviceType: "Fundraising campaign", areaServed: o.city ?? "India", potentialAction: { "@type": "DonateAction", target: absUrl(url), recipient: provider } });
  }
  if (o.kind === "listing") return strip({ ...base, "@type": "Product", brand: provider, offers });
  return strip({ ...base, "@type": "Service", provider, areaServed: o.city ?? "India", offers });
}
export const OfferJsonLd = ({ data }: { data: LD }) => <JsonLd data={data} />;

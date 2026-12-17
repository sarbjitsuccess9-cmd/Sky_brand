import { media } from "@/lib/media";
import type { StorefrontCard } from "@/features/catalog/queries";
import type { Story } from "./components/FounderStories";

// SAMPLE founder photo + quote per demo storefront (keyed by user_websites.subdomain). Stores not listed here are skipped.
// These lines were written for the demo storefronts; they are NOT customer testimonials. In production nothing is rendered from this file:
// storiesFromStores() returns [] unless the database was seeded with demo data (SEED_DEMO=1), and then every story is flagged `sample`
// and labelled "Sample story" on screen. Real, consented customer quotes come from TestimonialsSection (Admin → SEO & content → Testimonials).
const COPY: Record<string, { img: string; name: string; quote: string; launch: string }> = {
  "halo-decor": {
    img: media.people.founder4,
    name: "Meera Kulkarni",
    quote: "I spent years telling myself 'one day'. On Sky it took one Saturday — brand, GST, storefront. The first order came in before my coffee went cold.",
    launch: "1 day",
  },
  voltride: {
    img: media.people.founder2,
    name: "Arjun Rao",
    quote: "We went from a garage to a showroom in four months. The Engine runs our stock, test rides and Flipkart orders while we focus on riders.",
    launch: "3 days",
  },
  "lumen-wellness": {
    img: media.people.founder3,
    name: "Sana Sheikh",
    quote: "I'm a nutritionist, not a techie. The wizard asked me ten simple questions and my store was live — with an advisor who handled FSSAI for me.",
    launch: "2 days",
  },
  "kabir-exports": {
    img: media.people.investor,
    name: "Kabir Mehta",
    quote: "Our export paperwork used to eat our margin. IEC, HSN tagging and bulk price lists now live in one place — buyers in Dubai order from our B2B store.",
    launch: "5 days",
  },
  "neha-digital": {
    img: media.people.founder1,
    name: "Neha Gupta",
    quote: "I sell websites and GST filing to small shops. Sky gave me a storefront for my services and a pipeline to manage every client.",
    launch: "1 day",
  },
};

export function storiesFromStores(stores: StorefrontCard[]): Story[] {
  if (process.env.SEED_DEMO !== "1") return []; // production: no invented praise (docs/ROUND8.md)
  return stores
    .filter((s) => COPY[s.subdomain])
    .map((s) => {
      const c = COPY[s.subdomain]!;
      return {
        img: c.img,
        quote: c.quote,
        name: c.name,
        brand: s.business_name,
        city: s.business_city ?? "India",
        href: `/store/${s.subdomain}`,
        sample: true,
        stats: [
          { label: "Orders", value: String(s.order_count) },
          { label: "Products", value: String(s.product_count) },
          { label: "Time to launch", value: c.launch },
        ],
      };
    });
}

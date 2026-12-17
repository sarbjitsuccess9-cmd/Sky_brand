// Intent = what a visitor came here to do. Client-safe (no server-only imports): used by the browser engine, the boot script and server pages.

export type IntentId = "buyer" | "b2b" | "seller" | "start" | "learn" | "services" | "ideas" | "creator";

export const INTENT_IDS: IntentId[] = ["buyer", "b2b", "seller", "start", "learn", "services", "ideas", "creator"];

export type IntentMeta = {
  id: IntentId;
  /** Short chip label ("I want to…"). */
  chip: string;
  /** Where the chip takes you. */
  href: string;
  /** One-line promise shown on the chooser. */
  line: string;
};

export const INTENTS: IntentMeta[] = [
  { id: "buyer", chip: "Shop for myself", href: "/shop/deals", line: "Fair prices, verified sellers, tracked delivery." },
  { id: "b2b", chip: "Buy in bulk (B2B)", href: "/shop?b2b=1", line: "Wholesale packs, MOQ pricing and suppliers you can verify." },
  { id: "start", chip: "Start a business", href: "/business", line: "Ideas, courses, experts and a store that opens tonight." },
  { id: "ideas", chip: "Find a business idea", href: "/ideas", line: "Browse 300+ ideas by budget, skill and city size." },
  { id: "services", chip: "Hire a service", href: "/services", line: "Registrations, branding, books, ads and funding help." },
  { id: "learn", chip: "Learn a skill", href: "/learn", line: "Degrees, courses, webinars and certificates." },
  { id: "seller", chip: "Sell my products", href: "/signup?as=retailer", line: "Open a seller account and reach buyers across India." },
  { id: "creator", chip: "Earn as a creator", href: "/influencers", line: "Promote brands you believe in and get paid for results." },
];

/** `?as=` / `?intent=` values people use in links, mapped to an intent. */
export const AS_ALIASES: Record<string, IntentId> = {
  buyer: "buyer", shopper: "buyer", customer: "buyer", shop: "buyer", deals: "buyer",
  b2b: "b2b", bulk: "b2b", wholesale: "b2b", buyer_b2b: "b2b", franchise: "b2b", distributor: "b2b",
  seller: "seller", retailer: "seller", vendor: "seller", sell: "seller", supplier: "seller",
  start: "start", entrepreneur: "start", founder: "start", business: "start", startup: "start", network: "start",
  learn: "learn", course: "learn", courses: "learn", student: "learn", academy: "learn",
  services: "services", service: "services", expert: "services", pro: "services", hire: "services",
  ideas: "ideas", idea: "ideas",
  creator: "creator", influencer: "creator", affiliate: "creator",
};

/** Signed-in role → the intent we assume until behaviour says otherwise. */
export const ROLE_INTENT: Record<string, IntentId | undefined> = {
  customer: "buyer",
  entrepreneur: "start",
  vendor: "seller",
  retailer: "seller",
  network: "start",
  franchise: "b2b",
  pro: "services",
};

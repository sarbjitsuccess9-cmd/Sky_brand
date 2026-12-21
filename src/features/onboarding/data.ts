// Static wizard data (safe on server and client): countries, platforms, legal entities, copy helpers.
import { media } from "@/lib/media";

export type Country = { code: string; name: string; currency: string; stripes: string[]; flag: string; states: string[] };

export const COUNTRIES: Country[] = [
  {
    code: "IN",
    name: "India",
    currency: "INR ₹",
    flag: "🇮🇳",
    stripes: ["#ff9933", "#ffffff", "#138808"],
    states: [
      "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
      "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
      "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
      "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir",
      "Ladakh", "Lakshadweep", "Puducherry",
    ],
  },
  {
    code: "AE",
    name: "United Arab Emirates",
    currency: "AED",
    flag: "🇦🇪",
    stripes: ["#ce1126", "#00732f", "#ffffff", "#000000"],
    states: ["Abu Dhabi", "Dubai", "Sharjah", "Ajman", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah"],
  },
  {
    code: "GB",
    name: "United Kingdom",
    currency: "GBP £",
    flag: "🇬🇧",
    stripes: ["#012169", "#ffffff", "#c8102e"],
    states: ["England", "Scotland", "Wales", "Northern Ireland"],
  },
  {
    code: "US",
    name: "United States",
    currency: "USD $",
    flag: "🇺🇸",
    stripes: ["#3c3b6e", "#ffffff", "#b22234"],
    states: [
      "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii",
      "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan",
      "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York",
      "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota",
      "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming", "District of Columbia",
    ],
  },
  {
    code: "SG",
    name: "Singapore",
    currency: "SGD $",
    flag: "🇸🇬",
    stripes: ["#ef3340", "#ffffff"],
    states: ["Central Region", "East Region", "North Region", "North-East Region", "West Region"],
  },
  {
    code: "CA",
    name: "Canada",
    currency: "CAD $",
    flag: "🇨🇦",
    stripes: ["#d80621", "#ffffff", "#d80621"],
    states: [
      "Alberta", "British Columbia", "Manitoba", "New Brunswick", "Newfoundland and Labrador", "Nova Scotia", "Ontario",
      "Prince Edward Island", "Quebec", "Saskatchewan", "Northwest Territories", "Nunavut", "Yukon",
    ],
  },
  {
    code: "AU",
    name: "Australia",
    currency: "AUD $",
    flag: "🇦🇺",
    stripes: ["#00008b", "#ffffff", "#ff0000"],
    states: ["New South Wales", "Victoria", "Queensland", "Western Australia", "South Australia", "Tasmania", "Australian Capital Territory", "Northern Territory"],
  },
  {
    code: "SA",
    name: "Saudi Arabia",
    currency: "SAR",
    flag: "🇸🇦",
    stripes: ["#006c35", "#ffffff"],
    states: ["Riyadh", "Makkah", "Madinah", "Eastern Province", "Asir", "Tabuk", "Qassim", "Ha'il", "Jazan", "Najran", "Al Bahah", "Al Jawf", "Northern Borders"],
  },
  {
    code: "NP",
    name: "Nepal",
    currency: "NPR",
    flag: "🇳🇵",
    stripes: ["#dc143c", "#003893"],
    states: ["Koshi", "Madhesh", "Bagmati", "Gandaki", "Lumbini", "Karnali", "Sudurpashchim"],
  },
];

export type Platform = { key: string; label: string; blurb: string; image: string; moduleIds: number[]; /** business model this switches on (src/features/models) */ model?: string };

// business_modules ids: b2b 1, b2c 2, manufacturing 3, import_export 6, consulting 8, ecommerce 10, saas 54
export const PLATFORMS: Platform[] = [
  { key: "ecommerce", label: "E-commerce", blurb: "Sell online across India with a storefront, payments and delivery.", image: media.wizard.platEcommerce, moduleIds: [10] },
  { key: "b2b", label: "B2B wholesale", blurb: "Bulk orders, tiered prices and GST invoices for retailers.", image: media.wizard.platB2b, moduleIds: [1] },
  { key: "retail", label: "Retail store", blurb: "A shop, showroom or outlet — with billing and stock online.", image: media.wizard.platRetail, moduleIds: [2] },
  { key: "services", label: "Services", blurb: "Consulting, salons, clinics, repairs — bookings and invoices.", image: media.wizard.platServices, moduleIds: [8] },
  { key: "subscription", label: "Subscription", blurb: "Boxes, memberships, courses or software billed monthly.", image: media.wizard.platSubscription, moduleIds: [54] },
  { key: "manufacturing", label: "Manufacturing", blurb: "Make products, manage suppliers, sell to brands and stores.", image: media.wizard.platManufacturing, moduleIds: [3] },
  { key: "network", label: "Networking (MLM)", blurb: "Grow through a referral team with your own commission plan — members, ranks and payouts.", image: media.banner.globalNetwork, moduleIds: [] },
  { key: "import_export", label: "Import / export", blurb: "Trade across borders with IEC, HSN codes and freight.", image: media.business.importExport, moduleIds: [6] },
  // Models where "add to cart" doesn't fit: each swaps the cart for the flow that does (src/features/models).
  { key: "travel", label: "Travel & transport", blurb: "Flights, buses, trains, charters, cabs: set routes, departure dates, seats and a fare per class. Passengers book seats.", image: media.business.importExport, moduleIds: [], model: "route" },
  { key: "stay", label: "Hotels, rentals & venues", blurb: "Rooms, villas, halls and cars on a date calendar: check-in/out, minimum stay and seasonal prices.", image: media.wizard.platRetail, moduleIds: [], model: "stay" },
  { key: "bookings", label: "Appointments & classes", blurb: "Clinics, salons, tutors, courts: weekly hours, session length and slots people pick.", image: media.wizard.platServices, moduleIds: [8], model: "slots" },
  { key: "tickets", label: "Events & tickets", blurb: "Shows, workshops, tours and passes: ticket types, capacity caps and a code to scan at the gate.", image: media.wizard.platSubscription, moduleIds: [], model: "tickets" },
  { key: "quotes", label: "Quotes & bulk orders", blurb: "Custom work, B2B and freight: customers send specs, you reply with a price they can accept.", image: media.wizard.platB2b, moduleIds: [], model: "quotes" },
  { key: "listings", label: "Listings & enquiries", blurb: "Properties, courses, destinations, jobs or catalogues people browse and enquire about.", image: media.wizard.platManufacturing, moduleIds: [], model: "listings" },
  { key: "portfolio", label: "Portfolio & resume", blurb: "A personal or studio page with your work, skills and a printable resume or CV.", image: media.wizard.platServices, moduleIds: [], model: "portfolio" },
  { key: "menu", label: "Food & menu orders", blurb: "Restaurants, cloud kitchens, bakeries and caterers: a menu people order from for dine-in, pickup or delivery.", image: media.wizard.platRetail, moduleIds: [], model: "menu" },
  { key: "plans", label: "Memberships & subscriptions", blurb: "Gyms, clubs, tiffin plans, software or content: weekly to yearly plans members join and renew.", image: media.wizard.platSubscription, moduleIds: [54], model: "plans" },
  { key: "auctions", label: "Auctions & tenders", blurb: "Open bidding with a minimum raise and an end time, or sealed tender bids you compare and award.", image: media.wizard.platB2b, moduleIds: [], model: "auctions" },
  { key: "donations", label: "Donations & crowdfunding", blurb: "Trusts, NGOs, schools and projects: a goal, a deadline and supporters who pledge.", image: media.wizard.platServices, moduleIds: [], model: "donations" },
];

/** Which business models the chosen platforms switch on. The first non-shop one is the primary. */
export function modelsFor(platforms: string[]): { primary: string; models: string[] } {
  const chosen = platforms.map((k) => PLATFORMS.find((x) => x.key === k)).filter(Boolean) as Platform[];
  const special = chosen.map((p) => p.model).filter(Boolean) as string[];
  const shopLike = chosen.some((p) => !p.model);
  const models = [...new Set([...(special.length ? special : []), ...(shopLike || !special.length ? ["shop"] : [])])];
  return { primary: special[0] ?? "shop", models };
}

export type Legal = { value: string; label: string; blurb: string };
export const LEGAL_ENTITIES: Legal[] = [
  { value: "", label: "Not registered yet", blurb: "No problem — your advisor helps you choose and file." },
  { value: "sole_proprietorship", label: "Sole proprietorship", blurb: "Just you. Fastest to start, PAN-based." },
  { value: "partnership", label: "Partnership", blurb: "Two or more partners with a deed." },
  { value: "llp", label: "LLP", blurb: "Partners with limited liability." },
  { value: "opc", label: "One Person Company", blurb: "A company with a single owner." },
  { value: "pvt_ltd", label: "Private Limited", blurb: "Best for raising investment and scaling." },
  { value: "public_ltd", label: "Public Limited", blurb: "Listed or large shareholder base." },
  { value: "other", label: "Other", blurb: "Trust, society, HUF or something else." },
];

export const CATEGORY_LABELS: Record<string, string> = {
  retail: "Retail",
  services: "Services",
  technology: "Technology",
  production: "Manufacturing",
  hospitality: "Food & hospitality",
  health: "Health",
  education: "Education",
  creative: "Creative",
  logistics: "Logistics",
  agriculture: "Agriculture & green",
  trading: "Trading",
  property: "Property",
  marketing: "Marketing",
};

/** Directory sectors (sky_business_sectors) → legacy wizard category + best storefront template. Mirrors seed 062. */
export const SECTOR_META: Record<string, { legacy: string; template: string; label: string }> = {
  "retail-ecommerce": { legacy: "retail", template: "aurora", label: "Retail & E-commerce" },
  "b2b-wholesale": { legacy: "trading", template: "ledger", label: "B2B Trade & Wholesale" },
  "manufacturing": { legacy: "production", template: "forge", label: "Manufacturing & Industry" },
  "import-export": { legacy: "trading", template: "ledger", label: "Import & Export" },
  "food-restaurants": { legacy: "hospitality", template: "saffron", label: "Food, Cafés & Restaurants" },
  "food-processing": { legacy: "production", template: "kraft", label: "Food Processing & FMCG" },
  "pharmacy-healthcare": { legacy: "health", template: "apothecary", label: "Pharmacy & Healthcare" },
  "beauty-wellness": { legacy: "health", template: "pastel", label: "Beauty, Salon & Wellness" },
  "fitness-sports": { legacy: "health", template: "volt", label: "Fitness & Sports" },
  "ev-mobility": { legacy: "technology", template: "neon", label: "EV & Mobility" },
  "automobile": { legacy: "services", template: "volt", label: "Automobile Sales & Service" },
  "real-estate": { legacy: "property", template: "midnight", label: "Real Estate & Property" },
  "construction": { legacy: "property", template: "forge", label: "Construction & Interiors" },
  "green-energy": { legacy: "agriculture", template: "verde", label: "Green Energy & Solar" },
  "servers-hosting": { legacy: "technology", template: "cloudline", label: "Servers, Hosting & Cloud" },
  "cybersecurity": { legacy: "technology", template: "cloudline", label: "Cybersecurity & IT Infrastructure" },
  "software-apps": { legacy: "technology", template: "swiss", label: "Software, SaaS & Apps" },
  "electronics": { legacy: "retail", template: "neon", label: "Electronics, Gadgets & Repair" },
  "finance-billing": { legacy: "services", template: "counsel", label: "Billing, Accounting & Payments" },
  "tax-legal": { legacy: "services", template: "counsel", label: "Tax, GST, Legal & CA Practice" },
  "insurance-finance": { legacy: "services", template: "counsel", label: "Insurance, Loans & Investments" },
  "education": { legacy: "education", template: "counsel", label: "Education, Coaching & Training" },
  "fashion": { legacy: "retail", template: "luxe", label: "Fashion, Apparel & Textiles" },
  "jewellery-luxury": { legacy: "retail", template: "luxe", label: "Jewellery, Watches & Luxury" },
  "home-living": { legacy: "retail", template: "nordic", label: "Home, Furniture & Décor" },
  "home-services": { legacy: "services", template: "counsel", label: "Home Services & Repairs" },
  "logistics": { legacy: "logistics", template: "ledger", label: "Logistics, Courier & Warehousing" },
  "agriculture": { legacy: "agriculture", template: "verde", label: "Agriculture, Dairy & Agri-tech" },
  "hospitality-travel": { legacy: "hospitality", template: "midnight", label: "Hotels, Travel & Tourism" },
  "events-media": { legacy: "creative", template: "editorial", label: "Events, Media & Entertainment" },
  "creative-design": { legacy: "creative", template: "gallery", label: "Creative, Design & Printing" },
  "marketing": { legacy: "marketing", template: "swiss", label: "Marketing, Ads & Influencers" },
  "professional-services": { legacy: "services", template: "counsel", label: "Consulting & Professional Services" },
  "franchise-distribution": { legacy: "trading", template: "bazaar", label: "Franchise, Distribution & Network" },
  "social-enterprise": { legacy: "services", template: "kraft", label: "Social Enterprise & NGOs" },
  "pets-animals": { legacy: "services", template: "pastel", label: "Pets & Animal Care" },
};

export const DOCS = [
  { key: "gst", label: "GST", code: "GST", placeholder: "27AABCH1234M1Z5", blurb: "Needed for inter-state online selling." },
  { key: "pan", label: "PAN", code: null, placeholder: "AABCH1234M", blurb: "Your business or personal PAN." },
  { key: "udyam", label: "Udyam (MSME)", code: "UDYAM", placeholder: "UDYAM-MH-26-0000000", blurb: "Unlocks loans and subsidies." },
] as const;
export type DocKey = (typeof DOCS)[number]["key"];

/** Phrases the founder can tap to build their description. */
export function suggestionChips(rawCategory: string | null, platforms: string[]): string[] {
  const typeCategory = rawCategory ? (SECTOR_META[rawCategory]?.legacy ?? rawCategory) : null;
  const base = ["Made in India", "Delivered across India", "Custom orders welcome", "Eco-friendly packaging", "Same-day delivery in my city"];
  const byCat: Record<string, string[]> = {
    retail: ["Handpicked products at honest prices", "Gift-ready packaging", "Easy 7-day returns"],
    services: ["Book online in two taps", "Certified professionals", "Doorstep service"],
    technology: ["Built for small businesses", "Setup in a day", "Support on WhatsApp"],
    production: ["Factory-direct pricing", "OEM and private label", "MOQ from 50 units"],
    hospitality: ["Fresh, made-to-order", "Catering for events", "Home delivery in 30 minutes"],
    health: ["Third-party tested", "Doctor-recommended", "Clean ingredients only"],
    education: ["Live and recorded classes", "Certificate on completion", "Small batches"],
    creative: ["Portfolio-grade work", "Fast turnaround", "Unlimited revisions"],
    logistics: ["Pan-India coverage", "Live tracking", "Cold-chain ready"],
    agriculture: ["Farm to doorstep", "Chemical-free", "Seasonal harvests"],
    trading: ["Bulk pricing", "GST invoices", "Export-ready documentation"],
    property: ["RERA approved", "Verified listings", "Site visits every weekend"],
    marketing: ["Commission on every sale", "Performance-based", "Creator friendly"],
  };
  const extra = platforms.includes("b2b") || platforms.includes("manufacturing") ? ["Wholesale to retailers", "Tiered bulk pricing"] : [];
  return Array.from(new Set([...(typeCategory ? byCat[typeCategory] ?? [] : []), ...extra, ...base])).slice(0, 8);
}

/** Picks the storefront design that best fits the business. Matches website_templates.slug. */
export function pickTemplate(typeKey: string | null, rawCategory: string | null, platforms: string[], productCategory?: string | null): string {
  if (rawCategory && SECTOR_META[rawCategory]) return SECTOR_META[rawCategory]!.template;
  const typeCategory = rawCategory;
  const k = `${typeKey ?? ""} ${typeCategory ?? ""} ${productCategory ?? ""}`.toLowerCase();
  if (/restaurant|cafe|bakery|food_truck|catering|cloud_kitchen/.test(k)) return "saffron";
  if (/pharma|chemist|diagnostic|clinic/.test(k)) return "apothecary";
  if (/hosting|server|cloud|saas|cyber/.test(k)) return "cloudline";
  if (/consult|ca_firm|legal|tax|coaching|insurance/.test(k)) return "counsel";
  if (/manufactur|fabricat|industrial|oem/.test(k)) return "forge";
  if (/handmade|candle|soap|craft|pottery|hamper|gift/.test(k)) return "kraft";
  if (/fashion|boutique|jewel|luxury|couture|watch/.test(k)) return "luxe";
  if (/beauty|salon|spa|makeup|cosmetic|skincare|kids|baby/.test(k)) return "pastel";
  if (/media|music|film|magazine|publish|blog|podcast/.test(k)) return "editorial";
  if (/gallery|art|photograph|design|studio|portfolio/.test(k)) return "gallery";
  if (/furniture|interior|home|decor|living/.test(k)) return "nordic";
  if (/gaming|crypto|ev_|electric|robot|drone/.test(k)) return "neon";
  if (/fashion|optical|art_craft/.test(k)) return "atelier";
  if (/health|yoga|nutrition|organic|dairy|agri|nursery|bakery|grocery|food|wellness|dental|physio|pharma|beauty_salon/.test(k)) return "verde";
  if (/automobile|ev_|electronic|mobile|technology|it_|cloud|ai_|saas|app_|web_|cyber|blockchain|solar|mobility|sports/.test(k)) return "volt";
  if (/hotel|bar_pub|wedding|perfume|luxury|photography|video|animation|music/.test(k)) return "midnight";
  const b2bOnly = platforms.length > 0 && platforms.every((p) => ["b2b", "manufacturing", "import_export"].includes(p));
  if (b2bOnly || /b2b|import|export|manufactur|trading|production|logistics|freight|warehous|textile/.test(k)) return "bazaar";
  return "aurora";
}

export const STEP_NAMES = ["Start", "Idea", "Brand", "Where", "Platform", "Product", "About", "You", "Launch"] as const;

/** What people pick on step 1 decides which "how it works" cards come pre-ticked (a travel agency gets routes and fares, not a cart). */
const SUGGEST: [string, RegExp][] = [
  ["travel", /travel|tour|airline|flight|bus\b|taxi|\bcab|ferry|charter|shuttle|transport|fleet|courier|logistic|moving|cargo|freight forward/],
  ["stay", /hotel|resort|homestay|vacation|hostel|guest ?house|villa|banquet|venue|farm ?house|co-?working|car-rental|self-drive|rental|e-bike|dj-and-sound/],
  ["bookings", /clinic|salon|\bspa\b|gym|coach|tutor|school|institute|physio|dental|veterinary|grooming|yoga|driving|consult|lawyer|repair|therapy|counsell|photography|studio|fitness|massage|daycare|preschool/],
  ["tickets", /event|ticket|festival|concert|workshop|experience|theme-park|museum|cinema|show\b|amusement|adventure/],
  ["quotes", /manufactur|wholesale|b2b|construction|contractor|printing|packaging|interior|fabricat|machinery|import|export|renovation|fit-?out/],
  ["listings", /real-estate|brokerage|property|recruit|matrimon|classified|directory|study-abroad|admission|job-portal/],
  ["portfolio", /freelanc|portfolio|resume|designer|influencer|creator|artist|photograph|content-writ|video-edit|developer-agency/],
  ["menu", /restaurant|cafe|caf\u00e9|cloud-?kitchen|\bkitchen|catering|caterer|tiffin|dhaba|food-truck|canteen|bakery|sweet-shop|juice|biryani|pizzeria/],
  ["plans", /membership|subscription|saas|software-as|streaming|newsletter|\bamc\b|\bclub\b|meal-plan|magazine|daycare/],
  ["auctions", /auction|tender|scrap|antique|liquidat|surplus|salvage/],
  ["donations", /\bngo\b|charit|\btrust\b|temple|foundation|donat|crowdfund|non-?profit|fundrais|orphan|shelter/],
];
export function suggestPlatforms(typeKey: string | null | undefined, typeName?: string | null): string[] {
  const hay = `${typeKey ?? ""} ${typeName ?? ""}`.toLowerCase();
  if (!hay.trim()) return [];
  const hits = SUGGEST.filter(([, re]) => re.test(hay)).map(([k]) => k);
  // A travel agency or tour operator sells the journey and the stay.
  if (hits.includes("travel") && /agency|tour|holiday/.test(hay) && !hits.includes("stay")) hits.splice(1, 0, "stay");
  // Keep to the best two so the picture stays simple.
  const out = hits.slice(0, 2);
  if (out.includes("bookings") && !hits.includes("portfolio") && /photograph|studio/.test(hay) && !out.includes("portfolio")) out.push("portfolio");
  return out;
}

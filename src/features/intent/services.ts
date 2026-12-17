// The /services hub: everything Sky can do FOR you, grouped by what you are trying to get done. Every entry points at a feature that exists
// today (expert directory, Business Engine, Sky Ads, funding desk, warehousing…). Nothing here quotes a price or a turnaround time — those
// are agreed with the person who does the work. Client-safe (no server imports). Content team: add/reorder entries here; a database-backed
// catalogue can replace this file later without touching the page (see docs/modules/home.md → Ideas & services hubs).

export type ServiceIcon =
  | "scale" | "receipt" | "badge" | "store" | "palette" | "code" | "megaphone" | "users" | "wallet" | "landmark" | "truck" | "globe"
  | "graduation" | "message" | "sparkles" | "package" | "file";

export type ServiceItem = { title: string; body: string; href: string; icon: ServiceIcon; tag?: string; expert?: string };
export type ServiceGroup = { id: string; title: string; accent: string; lede: string; items: ServiceItem[] };

export const SERVICE_GROUPS: ServiceGroup[] = [
  {
    id: "start",
    title: "Start it properly",
    accent: "the first week",
    lede: "Registrations, licences and the paperwork nobody enjoys — handled by people who file them every day.",
    items: [
      { title: "Business registration & licences", body: "MSME/Udyam, shop licence, FSSAI, IEC and the permits your type of business needs.", href: "/experts?type=compliance", icon: "badge", expert: "compliance" },
      { title: "GST, tax and company set-up", body: "Pick the right GST path, file on time and set up a proprietorship, LLP or company.", href: "/experts?type=ca_tax", icon: "receipt", expert: "ca_tax" },
      { title: "Trademark & contracts", body: "Protect the name before you spend on it, and sign agreements you understand.", href: "/experts?type=legal", icon: "scale", expert: "legal" },
      { title: "Documentation cases", body: "Hand us the file; track every step of the filing in one place.", href: "/enquire", icon: "file", tag: "Tracked" },
    ],
  },
  {
    id: "brand",
    title: "Look the part",
    accent: "from day one",
    lede: "A store, a brand kit and the printed pieces that make a new business look established.",
    items: [
      { title: "Online store in minutes", body: "Pick a design, add products and share the link. The Business Engine runs the rest.", href: "/start", icon: "store", tag: "Business Engine" },
      { title: "Websites, apps & servers", body: "Domains, custom stores, mobile apps and hosting from vetted tech experts.", href: "/experts?type=tech", icon: "code", expert: "tech" },
      { title: "Brand kit & PDF designer", body: "Catalogues, price lists, brochures, certificates and slides from one logo and colour set.", href: "/you", icon: "palette", tag: "In every plan" },
    ],
  },
  {
    id: "grow",
    title: "Get customers",
    accent: "and keep them",
    lede: "Reach, ads and creators — measured, so you know what is working.",
    items: [
      { title: "Sky Ads", body: "Put your products and services in front of people already shopping.", href: "/advertise", icon: "megaphone", tag: "Pay for results" },
      { title: "Creators & influencers", body: "Work with creators who promote brands for a share of the sale.", href: "/influencers", icon: "users" },
      { title: "Marketing experts", body: "Instagram, listings, launches and ad accounts — with someone beside you.", href: "/experts?type=marketing", icon: "sparkles", expert: "marketing" },
    ],
  },
  {
    id: "money",
    title: "Money matters",
    accent: "made simple",
    lede: "Funding, bookkeeping and invoicing so cash flow never surprises you.",
    items: [
      { title: "Funding & loans", body: "Compare lenders, subsidies and investor routes; a desk helps you apply.", href: "/experts?type=funding", icon: "landmark", expert: "funding" },
      { title: "Books, GST & invoicing", body: "Double-entry books, GST returns calendar and a bill generator inside the Engine.", href: "/you#plans", icon: "wallet", tag: "Ignite and above" },
      { title: "HR & payroll advice", body: "Hiring, salaries, PF/ESI and policies for your first team.", href: "/experts?type=hr", icon: "message", expert: "hr" },
    ],
  },
  {
    id: "ops",
    title: "Move the goods",
    accent: "reliably",
    lede: "Suppliers, stock and shipping — locally or across borders.",
    items: [
      { title: "Warehousing", body: "Store, pick, pack and dispatch from a partner warehouse near your buyers.", href: "/warehousing", icon: "package" },
      { title: "Bulk sourcing (B2B)", body: "Wholesale packs and verified suppliers with clear minimum order quantities.", href: "/shop?b2b=1", icon: "truck" },
      { title: "Import & export", body: "Overseas buyers, customs paperwork and freight, explained step by step.", href: "/experts?type=export", icon: "globe", expert: "export" },
    ],
  },
  {
    id: "guide",
    title: "Be guided",
    accent: "not guessing",
    lede: "Courses to learn it, experts to ask, and a guided desk when you want it built for you.",
    items: [
      { title: "Degrees & courses", body: "Structured learning with certificates you can verify.", href: "/learn", icon: "graduation" },
      { title: "1:1 sessions with experts", body: "Zoom, call, chat or in person with a business coach.", href: "/experts?type=business_coach", icon: "message", expert: "business_coach" },
      { title: "Automate my business", body: "Tell us what is slowing you down; staff review it and quote after approval.", href: "/automate-my-business", icon: "sparkles", tag: "Quote after review" },
    ],
  },
];

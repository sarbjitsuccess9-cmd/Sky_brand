// Copy for /compare, /compare/[competitor] and /why-sky-brand.
//
// RULES (docs/modules/seo.md → "Comparison pages: rules"):
//  * Other platforms are described only in generic, widely known terms: what kind of service it is and what it is generally used for.
//  * NO statements about their prices, fees, memberships, traffic, lead quality, policies, ratings or results. No disparagement.
//  * Every Sky Brand statement is something the code actually ships (see SKY_CAPABILITIES — each row names the route that proves it).
//  * Each page says when another platform may fit better, and carries COMPARE_NOTE.

export const COMPARE_NOTE = "Information about other companies is general, based on their public descriptions, and may change — check their sites for current details.";

/** What Sky Brand ships. `href` is the route that exists in this app; `plan` is the plan where the feature switches on (see /pricing). */
export const SKY_CAPABILITIES: { label: string; text: string; href: string; plan?: string }[] = [
  { label: "Your own storefront", text: "A branded store with themed designs, your products and your story, listed in the Sky Brand directory too.", href: "/stores" },
  { label: "Marketplace", text: "Your products can also be found in the Sky Brand shop, by category, with B2B bulk and retail channels.", href: "/shop" },
  { label: "Business Engine back office", text: "Orders, products, customers and growth tools in one panel for the entrepreneur.", href: "/you" },
  { label: "Invoicing", text: "GST invoices and a bill generator with reports.", href: "/pricing", plan: "Ignite and above" },
  { label: "Finance books", text: "Double-entry books, GST and TDS tracking, a returns calendar and a balance sheet.", href: "/you" },
  { label: "Lead generator", text: "Tools to find prospects and track ad results; free for the first month on any plan.", href: "/pricing", plan: "Unlimited from Summit" },
  { label: "Funding and loans", text: "A funding desk with schemes and loan products, and a lender desk behind it.", href: "/you" },
  { label: "Sky Academy", text: "Degrees and courses on starting and running a business, with certificates.", href: "/learn" },
  { label: "Experts", text: "Book consultants for registrations, tax, branding and more.", href: "/experts" },
  { label: "PDF designer", text: "Catalogues, price lists, brochures and flyers made in the browser with your brand kit.", href: "/you" },
  { label: "Hiring", text: "Post roles from the Engine and run applicants through a pipeline; public roles are on the opportunities page.", href: "/opportunities" },
  { label: "Supply network and warehousing", text: "Suppliers, pipelines and warehouse space.", href: "/warehousing", plan: "Pipeline builder from Ascend" },
  { label: "Network builder", text: "Design and run your own network plan, plus Sky Brand's own network.", href: "/mlm", plan: "Summit and above" },
  { label: "Your own payment gateway", text: "Connect Razorpay, Cashfree or Paytm so customer payments reach you directly.", href: "/pricing", plan: "Summit and above" },
  { label: "Webinars and events", text: "Online and local events by state and city.", href: "/webinars" },
  { label: "Creators and influencers", text: "A creator marketplace to work with people who can introduce your products.", href: "/influencers" },
];

export type CompareExtra = {
  /** One generic line: what kind of service it is. */
  descriptor: string;
  /** Plain description of the platform in widely known terms (no fees, traffic or results). */
  about: string;
  /** What people generally use it for. */
  usedFor: string[];
  /** Who it may suit — purpose based. */
  suits: string;
  /** When that platform (or a similar one) may fit better than Sky Brand. */
  fitsBetter: string[];
  /** When Sky Brand may fit better. */
  skyFits: string[];
  faqs: { q: string; a: string }[];
};

const both = "Many businesses use a directory or marketplace and their own storefront together — they are not mutually exclusive.";

export const COMPARE_EXTRA: Record<string, CompareExtra> = {
  indiamart: {
    descriptor: "B2B marketplace and supplier directory",
    about: "IndiaMART is widely known as an online business-to-business marketplace in India, where suppliers list products and buyers send enquiries to them.",
    usedFor: ["Being listed where business buyers search for suppliers", "Receiving enquiries for products", "Finding suppliers for a product you want to buy"],
    suits: "Suppliers and manufacturers whose main goal is to be discoverable by B2B buyers already searching on a large directory.",
    fitsBetter: [
      "If your single goal is to appear where business buyers already search for a product category, a B2B marketplace built for that purpose may be the more direct route.",
      "If you do not need your own store, back office or learning tools, a directory profile can be enough.",
    ],
    skyFits: [
      "You want a branded storefront you own, with a marketplace presence as a bonus.",
      "You want invoicing, books, documents help and funding in the same place as your catalogue.",
      "You are starting out and want guidance (academy, experts, business-type guides) along with the tools.",
    ],
    faqs: [
      { q: "What is the difference between Sky Brand and IndiaMART?", a: "IndiaMART is generally known as a B2B marketplace and supplier directory. Sky Brand combines a marketplace with your own branded storefront and a back office (the Business Engine) with invoicing, books, documents help, funding, learning and lead tools. They solve different problems; compare their current offerings on each website." },
      { q: "Can I use Sky Brand and IndiaMART together?", a: "Yes. Nothing stops a business from being listed on a B2B directory and also running its own storefront and back office on Sky Brand. Use each for what it is good at." },
      { q: "Which is better for a new manufacturer?", a: "It depends on your goal. If you only want to be found by business buyers on a large directory, a directory may fit. If you also want your own store, invoicing, documents help and a learning path in one place, Sky Brand may fit. Read both platforms' current plans before deciding." },
    ],
  },
  justdial: {
    descriptor: "Local search and business listing service",
    about: "JustDial is widely known as a local search service in India where people look for nearby businesses and services, and businesses maintain listings.",
    usedFor: ["Finding a local service or shop near you", "Being listed so that nearby customers can find a business", "Comparing local providers"],
    suits: "Local service businesses — salons, repair, coaching, clinics, home services — that want to be found by customers searching by area.",
    fitsBetter: [
      "If most of your customers search for a service by neighbourhood and call or walk in, a local search and listing service is built for that behaviour.",
      "If you do not sell products or take orders online, a listing may be all you need.",
    ],
    skyFits: [
      "You also want to sell products online with a store of your own and take orders and payments.",
      "You want invoices, books and documents help alongside your listing.",
      "You serve customers beyond one locality, or want city and state pages that explain your category.",
    ],
    faqs: [
      { q: "What is the difference between Sky Brand and JustDial?", a: "JustDial is generally known as a local search and listing service for finding nearby businesses. Sky Brand gives you a branded online store, a marketplace presence and a back office, plus local guide pages by state and city. If you mainly need to be found by local walk-in or call customers, a local search service may fit; if you want to sell online and run the business from one panel, Sky Brand may fit." },
      { q: "Can a local business use both?", a: "Yes. A local listing helps nearby customers find you; a storefront of your own gives you a place to show products, take orders and send people to. " + both },
      { q: "Is Sky Brand a local search engine?", a: "No. Sky Brand has local guide pages by state and city and a stores directory, but it is a marketplace and business-building platform, not a local search service." },
    ],
  },
  tradeindia: {
    descriptor: "B2B trade portal",
    about: "TradeIndia is an Indian B2B trade portal where manufacturers, exporters and suppliers list products and buyers search for them.",
    usedFor: ["Listing a company and catalogue for B2B buyers", "Searching for manufacturers and suppliers", "Finding trade contacts"],
    suits: "Manufacturers and traders who want a company profile on an established B2B portal.",
    fitsBetter: [
      "If your priority is a company profile on a long-running B2B portal that buyers already use to look for suppliers, such a portal is built for that.",
      "If you only want enquiries for a product range and do not need your own online store, a portal profile can be enough.",
    ],
    skyFits: [
      "You want a storefront and brand of your own, not only a profile.",
      "You want to run documents, invoicing, books, funding and learning from the same account.",
      "You want supply-chain and warehousing tools next to your catalogue.",
    ],
    faqs: [
      { q: "What is the difference between Sky Brand and TradeIndia?", a: "TradeIndia is generally known as a B2B trade portal for listing products and finding suppliers. Sky Brand adds a branded storefront, a marketplace, and a business back office (invoices, books, documents help, funding, learning). Check each platform's current offering on its own site." },
      { q: "Is Sky Brand a B2B portal?", a: "Partly. Sky Brand supports bulk and B2B listings with minimum order quantities and a B2B seller hub, but it is wider than a portal: it also covers retail selling, your own store and running the business." },
      { q: "Should I list on both?", a: "You can. A portal profile and a storefront serve different purposes. " + both },
    ],
  },
  exporterindia: {
    descriptor: "B2B export and import portal",
    about: "ExportersIndia is an Indian B2B portal focused on exporters, importers and manufacturers.",
    usedFor: ["Listing export-ready products for overseas buyers", "Searching for exporters and manufacturers", "Finding import and export contacts"],
    suits: "Exporters and manufacturers who want a listing on an export-oriented directory.",
    fitsBetter: [
      "If your priority is being listed where importers look for Indian exporters, a portal focused on export and import is aimed at exactly that.",
      "If you already have your own website, documents team and logistics, a directory listing adds reach without changing how you work.",
    ],
    skyFits: [
      "You are new to selling or exporting and want guidance, a learning academy and expert sessions around the listing.",
      "You want a branded store, invoicing and books in one place.",
      "You want help with registrations and documents inside the same platform.",
    ],
    faqs: [
      { q: "What is the difference between Sky Brand and ExportersIndia?", a: "ExportersIndia is generally known as a B2B portal for exporters, importers and manufacturers. Sky Brand is a marketplace and business-building platform: your own storefront, a back office, academy, experts and funding tools. For export-specific listing, check what each platform offers today." },
      { q: "Does Sky Brand help with export documents?", a: "Sky Brand offers documents and registration help through its experts and plan services, and guidance articles on export basics. It does not replace a customs broker or a CA — confirm your own requirements with a professional." },
      { q: "Can I list on ExportersIndia and still have a Sky Brand store?", a: "Yes. " + both },
    ],
  },
  dialfortrade: {
    descriptor: "Trade and business listing portal",
    about: "DialFortrade is an online trade and business directory portal. Details of its current services should be checked on its own website.",
    usedFor: ["Listing a business in a trade directory", "Searching for businesses by category"],
    suits: "Businesses wanting an additional listing on a trade directory.",
    fitsBetter: [
      "If you only want an extra directory listing alongside what you already run, a listing portal is a light way to add it.",
    ],
    skyFits: [
      "You want a storefront and brand you own, not only a profile.",
      "You want marketplace selling with tools for orders, invoices and learning.",
    ],
    faqs: [
      { q: "What is the difference between Sky Brand and DialFortrade?", a: "DialFortrade is described as a trade and business directory. Sky Brand is a marketplace plus a business-building platform with your own storefront and a back office. Confirm DialFortrade's current services on its own website." },
      { q: "Can I use both?", a: both },
    ],
  },
};

/** Fallback for a competitor row staff add in Admin → SEO → Comparisons that has no extra copy above. */
export const GENERIC_EXTRA: CompareExtra = {
  descriptor: "Business listing platform",
  about: "A platform where businesses can be listed so that buyers can find them. Details of its current services should be checked on its own website.",
  usedFor: ["Being listed for buyers to find", "Searching for businesses by category"],
  suits: "Businesses that want an additional place to be found.",
  fitsBetter: ["If you only want an extra listing alongside what you already run, a listing platform is a light way to add one."],
  skyFits: ["You want a storefront and brand of your own and a back office to run the business."],
  faqs: [{ q: "Can I use Sky Brand together with other platforms?", a: both }],
};

export const extraFor = (slug: string): CompareExtra => COMPARE_EXTRA[slug] ?? GENERIC_EXTRA;

// ── /why-sky-brand ────────────────────────────────────────────────────────────────────────────────────────────────────────
export const WHY_REASONS: { title: string; body: string; href: string; cta: string }[] = [
  { title: "A store you own, not only a listing", body: "Each Sky Brand business gets a branded storefront with its own address, designs and product pages. Your products also appear in the marketplace, but the store is yours to design, link to and send customers to.", href: "/stores", cta: "See storefronts" },
  { title: "The back office comes with it", body: "Orders, customers, invoices, finance books, documents, hiring and growth tools live in the Business Engine, so the same panel that holds your catalogue also helps you run the business.", href: "/you", cta: "Look at the Business Engine" },
  { title: "Learn while you build", body: "Sky Academy has degrees and courses on starting and running a business, webinars happen by state and city, and experts can be booked for registrations, tax and branding.", href: "/learn", cta: "Browse courses" },
  { title: "Help with money and paperwork", body: "Funding and loan guidance, a lender desk, GST and registration help through experts, and guides written for Indian small businesses.", href: "/insights", cta: "Read the insights" },
  { title: "Reach beyond one channel", body: "Marketplace listing, B2B bulk selling with minimum order quantities, a lead generator, ads on the platform and a creator marketplace sit side by side.", href: "/shop", cta: "Explore the marketplace" },
  { title: "Plans you can read before you sign up", body: "Every plan, price and what it unlocks is on one page, with free months where they apply. A plan buys tools and services; it does not promise orders or rankings.", href: "/pricing", cta: "See pricing" },
];

export const WHY_NOT: { title: string; body: string }[] = [
  { title: "You only need a listing", body: "If you just want your business to appear where buyers already search, a directory or a local search listing may be enough and simpler." },
  { title: "Your customers search on a particular platform", body: "If your buyers are known to look for your category on a specific marketplace or local search service, being there matters more than the tools around it." },
  { title: "You already have a full stack", body: "If you already run your own website, accounting, invoicing and logistics well, moving everything may not be worth it. Sky Brand can still add a marketplace presence." },
  { title: "You are not ready to run a store", body: "A storefront and back office reward regular attention: products, orders, replies to customers. If you cannot give that yet, start with something lighter." },
];

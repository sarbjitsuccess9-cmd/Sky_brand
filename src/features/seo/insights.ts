import "server-only";
import { query } from "@/lib/db";
import { idSlug } from "@/lib/format";

// /insights — evergreen guidance for Indian sellers and buyers.
//  * startup costs: computed from our own business-type directory (sky_business_types, the same bands shown on /business/<type>);
//  * "what is listed": counted from live products, shown only when the numbers are meaningful (otherwise the section is left out);
//  * everything else is general guidance written for this site and carries the "confirm with a CA or other professional" note.
// No statistic here is invented: numbers come from the database at render time or are worked examples labelled "illustrative".

export const INSIGHTS_DISCLAIMER = "General information for guidance only — not legal, tax or financial advice. Rules, rates and limits change; confirm current requirements with a qualified CA, lawyer or the official portal before you act.";

export type Topic = { slug: string; title: string; short: string; description: string; kicker: string };
export const TOPICS: Topic[] = [
  { slug: "startup-costs", title: "What it costs to start a business in India, by type", short: "Startup cost bands for 300+ business types, from our own directory.", description: "Typical startup investment bands across business types and sectors in India, computed from the Sky Brand business directory, with the lowest-cost ideas to start.", kicker: "Costs" },
  { slug: "gst-basics", title: "GST basics for small sellers in India", short: "Registration, invoices, input credit and returns in plain language.", description: "A plain-language guide to GST for small sellers in India: who registers, what goes on an invoice, input tax credit, returns and common mistakes. Confirm details with a CA.", kicker: "Tax" },
  { slug: "margins", title: "Margins and pricing: how to know if you make money", short: "Margin vs markup, the costs people forget and worked examples.", description: "Margin versus markup, the costs sellers forget, break-even and marketplace fees, with worked illustrative examples for pricing a product in India.", kicker: "Money" },
  { slug: "checklists", title: "Business checklists: launch, GST, export and store", short: "Five printable checklists you can tick off.", description: "Practical checklists for launching a business in India: registrations, GST documents, selling online, a first export and a store-quality product listing.", kicker: "Checklists" },
  { slug: "glossary", title: "Business and trade glossary for Indian sellers", short: "40+ terms from GSTIN to MOQ, explained simply.", description: "A glossary of 40+ business, tax and trade terms Indian sellers meet — GSTIN, HSN, MOQ, FOB, input tax credit, COGS and more — explained in one or two plain sentences.", kicker: "Glossary" },
  { slug: "whats-listed", title: "What is listed on Sky Brand: categories and sellers", short: "Live products and sellers per category, shown only when the numbers mean something.", description: "Which product categories have the most live products and sellers on Sky Brand right now — real counts from the marketplace, shown only when there are enough to be meaningful.", kicker: "Marketplace" },
];
export const topicBySlug = (s: string) => TOPICS.find((t) => t.slug === s);

// ── startup costs (database) ────────────────────────────────────────────────────────────────────────────────────────────────
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2); };

/** ₹12,000 · ₹1.5 lakh · ₹3 crore — Indian short form. */
export function inrShort(n: number): string {
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(n >= 1e8 ? 0 : 1)} crore`;
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(n >= 1e6 ? 0 : 1)} lakh`;
  return `₹${n.toLocaleString("en-IN")}`;
}

export const COST_BANDS = [
  { id: "micro", label: "Under ₹50,000", lo: 0, hi: 50_000 },
  { id: "small", label: "₹50,000 – ₹2 lakh", lo: 50_000, hi: 200_000 },
  { id: "medium", label: "₹2 lakh – ₹10 lakh", lo: 200_000, hi: 1_000_000 },
  { id: "large", label: "₹10 lakh – ₹50 lakh", lo: 1_000_000, hi: 5_000_000 },
  { id: "xl", label: "₹50 lakh and above", lo: 5_000_000, hi: Infinity },
] as const;

export type CostData = {
  total: number;
  bands: { id: string; label: string; n: number; examples: { slug: string; name: string; min: number; max: number }[] }[];
  sectors: { slug: string; name: string; n: number; from: number; typicalMin: number; typicalMax: number }[];
  cheapest: { slug: string; name: string; sector: string; min: number; max: number; time: string | null }[];
};

export async function startupCostData(): Promise<CostData> {
  const [types, sectors] = await Promise.all([
    query<{ slug: string; name: string; sector: string; investment_min: number; investment_max: number | null; time_to_launch: string | null }>("SELECT slug, name, sector, investment_min, investment_max, time_to_launch FROM sky_business_types WHERE is_active = 1 AND investment_min IS NOT NULL ORDER BY investment_min, id").catch(() => []),
    query<{ slug: string; name: string }>("SELECT slug, name FROM sky_business_sectors WHERE is_active = 1").catch(() => []),
  ]);
  const sname = new Map(sectors.map((s) => [s.slug, s.name]));
  const rows = types.map((t) => ({ ...t, min: Number(t.investment_min), max: Number(t.investment_max ?? t.investment_min) }));
  const bands = COST_BANDS.map((b) => {
    const inBand = rows.filter((r) => r.min >= b.lo && r.min < b.hi);
    return { id: b.id, label: b.label, n: inBand.length, examples: inBand.slice(0, 6).map((r) => ({ slug: r.slug, name: r.name, min: r.min, max: r.max })) };
  });
  const bySector = new Map<string, typeof rows>();
  for (const r of rows) (bySector.get(r.sector) ?? bySector.set(r.sector, []).get(r.sector)!).push(r);
  const secOut = [...bySector.entries()].map(([slug, rs]) => ({ slug, name: sname.get(slug) ?? slug, n: rs.length, from: Math.min(...rs.map((r) => r.min)), typicalMin: median(rs.map((r) => r.min)), typicalMax: median(rs.map((r) => r.max)) })).filter((s) => s.n >= 3).sort((a, b) => a.typicalMin - b.typicalMin);
  return { total: rows.length, bands, sectors: secOut, cheapest: rows.slice(0, 15).map((r) => ({ slug: r.slug, name: r.name, sector: sname.get(r.sector) ?? r.sector, min: r.min, max: r.max, time: r.time_to_launch })) };
}

// ── what is listed (database; omitted when thin) ────────────────────────────────────────────────────────────────────────────
export const MIN_PRODUCTS_PER_CATEGORY = 12;
export const MIN_SELLERS_PER_CATEGORY = 3;
export type ListedRow = { id: number; name: string; slug: string; products: number; sellers: number };
export async function listedByCategory(): Promise<{ rows: ListedRow[]; total: number }> {
  const rows = await query<{ id: number; name: string; products: number; sellers: number }>(
    `SELECT c.id, c.name, COUNT(p.id) AS products,
            COUNT(DISTINCT CONCAT(COALESCE(p.eb_vendor_id,0),'-',COALESCE(p.vendor_id,0),'-',COALESCE(p.b_vendor_id,0))) AS sellers
     FROM category_list c JOIN product_list p ON p.category_id = c.id AND p.status = 1 AND p.delete_flag = 0
     WHERE c.status = 1 AND c.delete_flag = 0 GROUP BY c.id, c.name ORDER BY products DESC, c.name`,
  ).catch(() => []);
  const ok = rows.filter((r) => Number(r.products) >= MIN_PRODUCTS_PER_CATEGORY && Number(r.sellers) >= MIN_SELLERS_PER_CATEGORY).map((r) => ({ id: r.id, name: r.name, slug: idSlug(r.id, r.name), products: Number(r.products), sellers: Number(r.sellers) }));
  return { rows: ok, total: ok.reduce((a, r) => a + r.products, 0) };
}

// ── general guidance ────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Section = { id: string; heading: string; body: string[]; list?: string[] };

export const GST_SECTIONS: Section[] = [
  { id: "what", heading: "What GST is, in one paragraph", body: ["Goods and Services Tax (GST) is the indirect tax on the supply of most goods and services in India. A business that is registered collects GST from its customers, pays it to the government, and can usually claim back the GST it paid on its own purchases (input tax credit). The tax is split into CGST and SGST when the sale is within one state, and IGST when the sale crosses states."] },
  { id: "who", heading: "Who needs to register", body: ["Registration depends on your annual turnover, what you sell, and where you sell. There are turnover thresholds that differ for goods and services and for some states, and certain kinds of business must register regardless of turnover — for example, many sellers who sell through e-commerce operators, and those making taxable supplies across states. The thresholds and exceptions are revised from time to time, so read the current rules on the GST portal or ask a CA."], list: ["Check your aggregate turnover for the financial year, across all your businesses under one PAN.", "Check whether you sell goods or services, and whether you sell across state lines.", "Check whether you sell through an e-commerce marketplace, which can carry its own registration rules.", "If you are below the limit you may still register voluntarily — for example to claim input credit or to supply to registered businesses."] },
  { id: "docs", heading: "What you usually need to register", body: ["The portal asks for your identity and business details. Keep scanned copies ready before you start."], list: ["PAN of the proprietor or the entity", "Aadhaar of the proprietor or authorised signatory", "Proof of address of the place of business (rent agreement or ownership paper, plus a utility bill)", "A bank account statement or cancelled cheque in the business or owner's name", "A passport-size photograph and, for companies and LLPs, incorporation documents", "A mobile number and email you control — OTPs come to these"] },
  { id: "invoice", heading: "What a GST invoice must show", body: ["A tax invoice is the document that lets your customer claim credit. The exact fields are set by the rules, but a normal invoice carries:"], list: ["Your name, address and GSTIN, and the customer's name, address and GSTIN if they are registered", "A unique invoice number and the date", "A description of each item, its HSN (goods) or SAC (services) code, quantity and unit", "The taxable value, the rate of tax and the tax split into CGST + SGST or IGST", "The place of supply and the total amount, including in words for some cases", "Your signature or digital signature"] },
  { id: "itc", heading: "Input tax credit, without the jargon", body: ["If you pay GST on something you buy for your business and you sell goods or services that are taxed, you can usually subtract that GST from the GST you owe. Two habits protect this credit: buy from registered suppliers and ask for a proper invoice with their GSTIN, and check that purchases appear in your return data before you claim them. Some purchases are not eligible for credit; ask your CA which."] },
  { id: "returns", heading: "Returns and the calendar", body: ["Registered businesses file periodic returns summarising their sales, purchases and tax paid, plus an annual return where applicable. Smaller taxpayers may have a quarterly option with monthly payments. Missing a due date normally brings a late fee and interest, and can block your customers from claiming credit on your invoices, so put the dates in a calendar. The Business Engine finance books include a returns calendar to help with reminders."] },
  { id: "mistakes", heading: "Mistakes small sellers make", body: [], list: ["Selling through a marketplace for months before registering.", "Putting the wrong HSN code or tax rate on an item and fixing it only at return time.", "Charging GST on an invoice without being registered.", "Mixing personal and business expenses so credit cannot be matched.", "Ignoring a notice because it looks like spam — always read and reply by the date given.", "Treating a composition scheme or small-business exemption as permanent without rechecking each year."] },
];

export const MARGIN_SECTIONS: Section[] = [
  { id: "terms", heading: "Margin and markup are not the same", body: ["Markup is how much you add to your cost. Margin is how much of the selling price is left after cost. They use the same numbers but give different percentages, and mixing them up is the commonest pricing error."], list: ["Gross margin % = (selling price − cost) ÷ selling price × 100", "Markup % = (selling price − cost) ÷ cost × 100", "Illustrative: a product costs ₹400 and sells for ₹600. Profit per unit is ₹200. Markup is 50%. Margin is 33.3%.", "To reach a target margin m (as a fraction), price = cost ÷ (1 − m). For a 40% margin on a ₹400 cost, price = ₹667."] },
  { id: "costs", heading: "The costs people forget", body: ["The cost on your supplier's bill is rarely your whole cost. Before you decide a price, add every cost that rides on one unit:"], list: ["Inbound freight, packaging and labelling", "Shipping to the customer if you offer it free", "Payment gateway or COD handling charges", "Marketplace fees or commission, where you sell on one", "Returns and damage — a share of orders do not stick", "GST that you cannot claim back, if any", "Advertising spent to get the order", "Your own time, once you stop doing everything yourself"] },
  { id: "example", heading: "A worked example (illustrative numbers)", body: ["These numbers are made up to show the method. They are not a benchmark for any industry. Suppose a candle costs ₹120 to make, ₹15 to pack, ₹40 to ship, and you expect 1 in 10 orders to come back. Your cost per kept order is about ₹120 + ₹15 + ₹40 plus an allowance for returns. If you sell it for ₹349 before GST and a payment charge takes about 2%, you can compare what is left with the number you need to cover rent and your own pay. If it does not clear that number, the answer is a higher price, a lower cost or a different product — not more ads."] },
  { id: "breakeven", heading: "Break-even in one line", body: ["Break-even units = fixed costs per month ÷ contribution per unit, where contribution = price − variable cost. If rent, tools and salaries come to ₹60,000 a month and each unit leaves ₹300 after its variable costs, you need 200 units a month before you earn anything. Check that number against how many you can honestly sell."] },
  { id: "discounts", heading: "Discounts need a volume plan", body: ["A discount cuts margin faster than it feels. Giving 10% off a product with a 30% margin removes a third of your profit on that sale, so you need roughly 50% more units to earn the same total. Use discounts to move old stock or win a bulk order, with a floor price you will not go below."] },
  { id: "bulk", heading: "Pricing for wholesale and B2B", body: ["Set a minimum order quantity (MOQ) so that shipping and handling are spread across enough units, offer tiers (for example, a price at 10, 50 and 100 units), and state whether your price includes GST. Trade buyers often compare quotes on the price before tax."] },
];

export const CHECKLISTS: { id: string; title: string; intro: string; items: string[] }[] = [
  { id: "launch", title: "Launch checklist: first business in India", intro: "Order matters less than finishing each line. Tick them off in a week or two.", items: ["Write one sentence about who you sell to and what problem you solve.", "Decide the legal form: sole proprietorship, partnership, LLP or private limited company.", "Get a PAN for the business or the proprietor and open a current account.", "Register for Udyam (MSME) if you are a micro or small business.", "Check whether your activity needs a licence — food (FSSAI), shop establishment, trade licence, drug licence.", "Decide on GST registration using the current turnover and e-commerce rules.", "Choose and check a business name; consider a trademark filing for the brand.", "Set up a simple bookkeeping method from day one.", "Make a first batch of products or services you can deliver reliably.", "Open a storefront, list your first five items with clear photos, and share the link."] },
  { id: "gst", title: "GST registration documents checklist", intro: "Collect these before you open the portal so you can finish in one sitting.", items: ["PAN of the proprietor or entity", "Aadhaar of the proprietor or authorised signatory", "Photograph of the proprietor or signatory", "Proof of the place of business: ownership or rent agreement, and a recent electricity or property tax bill", "Bank account details: cancelled cheque or statement", "Partnership deed, LLP agreement or incorporation certificate, where applicable", "Authorisation letter if someone signs on behalf of the business", "A working mobile number and email for OTPs"] },
  { id: "online", title: "Selling-online checklist", intro: "What a buyer needs to trust and complete a purchase.", items: ["Clear product title with the main keyword a buyer would type", "At least three sharp photos on a plain background, plus one in use", "An honest description with size, material, weight, and what is in the box", "Price, GST treatment and shipping cost stated clearly", "Stock count that you keep up to date", "Return and cancellation terms in plain words", "A phone, WhatsApp or email where buyers can reach you", "Packaging that survives a courier journey", "A habit of replying to every enquiry within a working day"] },
  { id: "export", title: "First-export checklist", intro: "A starting list for a first shipment abroad; ask a customs broker or CA to confirm for your product.", items: ["Check the product can be exported and note its HS code.", "Get an Importer-Exporter Code (IEC).", "Check whether GST on exports is handled through an LUT or by paying tax and claiming a refund.", "Find out the buyer country's import rules, labelling and standards for your product.", "Agree the Incoterm (for example FOB or CIF) and who pays freight and insurance.", "Prepare a proforma invoice, commercial invoice and packing list.", "Choose a payment method that suits the risk, such as advance, letter of credit or a trusted platform.", "Pick a freight forwarder or courier with export experience.", "Keep the shipping bill and bank realisation papers for your records."] },
  { id: "listing", title: "Product listing quality checklist", intro: "Use this before you publish any product page.", items: ["Title: brand, product, key attribute — under about 70 characters", "One main image of at least 800 × 800 pixels", "Bullet list of 4–6 benefits in plain language", "A specification table with dimensions, weight, material, colour", "HSN code and GST rate filled in", "Category and sub-category chosen carefully", "MOQ and bulk price tiers if you sell to businesses", "Warranty or guarantee wording, if any", "Care or usage instructions", "Keywords a buyer would use in the description, without repeating them"] },
];

export const GLOSSARY: { term: string; def: string }[] = [
  { term: "AOV (average order value)", def: "The average amount a customer spends per order. Total sales divided by the number of orders." },
  { term: "B2B", def: "Business to business: one business selling to another, often in bulk with minimum order quantities." },
  { term: "B2C", def: "Business to consumer: selling to individual shoppers." },
  { term: "Break-even point", def: "The sales level at which total income equals total costs, so you neither lose nor make money." },
  { term: "CAC (customer acquisition cost)", def: "What you spend, on average, to win one new customer, including advertising and sales effort." },
  { term: "CGST / SGST / IGST", def: "The parts of GST. CGST and SGST are charged together on sales inside one state; IGST is charged on sales between states." },
  { term: "CIF (cost, insurance and freight)", def: "An export term where the seller pays for goods, insurance and freight to the destination port." },
  { term: "COD (cash on delivery)", def: "Payment taken in cash when the parcel is delivered." },
  { term: "COGS (cost of goods sold)", def: "The direct cost of the products you sold in a period: purchase price plus inbound freight and packing." },
  { term: "Composition scheme", def: "A simplified GST option for small taxpayers with limits on turnover and on what they can claim. Eligibility changes, so check the current rules." },
  { term: "D2C (direct to consumer)", def: "A brand selling straight to shoppers through its own store instead of through resellers." },
  { term: "E-way bill", def: "An electronic document required for moving goods above a value limit, generated on the GST system." },
  { term: "EXW (ex works)", def: "An export term where the buyer takes responsibility for the goods from the seller's premises." },
  { term: "FOB (free on board)", def: "An export term where the seller delivers goods on board the ship at the named port; the buyer pays freight from there." },
  { term: "FSSAI", def: "The Food Safety and Standards Authority of India, whose licence or registration is needed for food businesses." },
  { term: "GMV (gross merchandise value)", def: "The total value of goods sold through a platform in a period, before returns and costs." },
  { term: "Gross margin", def: "Selling price minus cost of goods, shown as a percentage of the selling price." },
  { term: "GSTIN", def: "The 15-character GST identification number given to a registered taxpayer." },
  { term: "HSN code", def: "A standard number that classifies goods for tax. The code decides the GST rate on an invoice." },
  { term: "IEC (importer-exporter code)", def: "A ten-character code that Indian businesses need to import or export goods and services." },
  { term: "Input tax credit (ITC)", def: "The GST you paid on business purchases that you can subtract from the GST you owe on sales." },
  { term: "Invoice (tax invoice)", def: "The bill a registered seller issues, showing the taxable value and tax, which lets the buyer claim credit." },
  { term: "LUT (letter of undertaking)", def: "A document exporters can file so that exports are made without paying IGST up front, under conditions." },
  { term: "Letter of credit", def: "A bank's promise to pay an exporter once the agreed documents are presented, used to lower payment risk." },
  { term: "LTV (customer lifetime value)", def: "The total profit a customer is expected to bring over the time they keep buying." },
  { term: "Markup", def: "The percentage added to cost to reach a selling price. A different number from margin." },
  { term: "MOQ (minimum order quantity)", def: "The smallest number of units a seller will accept in one order." },
  { term: "MSME / Udyam", def: "Micro, small and medium enterprises. Udyam is the registration through which a business is recognised as an MSME." },
  { term: "Net margin", def: "What is left of each rupee of sales after all costs and tax, as a percentage." },
  { term: "Proforma invoice", def: "A preliminary invoice that states what a sale would cost, used for quotes, advance payment and customs, not for tax credit." },
  { term: "RFQ (request for quotation)", def: "A buyer's request that suppliers send prices for a stated quantity and specification." },
  { term: "ROAS (return on ad spend)", def: "Revenue earned for every rupee spent on advertising." },
  { term: "RTO (return to origin)", def: "A parcel that could not be delivered and comes back to the seller." },
  { term: "SAC code", def: "The service accounting code that classifies services for GST." },
  { term: "SKU (stock keeping unit)", def: "A unique code for each variant of a product you stock, such as one size and colour." },
  { term: "TCS (tax collected at source)", def: "Tax that an e-commerce operator or seller collects at the time of a transaction and deposits with the government." },
  { term: "TDS (tax deducted at source)", def: "Tax deducted by the payer from certain payments and deposited with the government on the payee's behalf." },
  { term: "Trademark", def: "A registered brand name, logo or mark that gives you the legal right to stop others using a confusingly similar one for your goods or services." },
  { term: "Turnover", def: "The total value of your sales in a period. GST thresholds are based on aggregate turnover." },
  { term: "UPI", def: "Unified Payments Interface: instant bank-to-bank payments using a virtual payment address or QR code." },
  { term: "Working capital", def: "Money available for day-to-day running: stock, wages, rent and bills until customers pay." },
];

export const faqFor = (slug: string): { q: string; a: string }[] => {
  switch (slug) {
    case "gst-basics": return [
      { q: "Do I need GST registration to sell online in India?", a: "Often yes. Registration depends on your turnover, what you sell and where; sellers on e-commerce platforms and those selling across states may need to register whatever the turnover. Check the current rules on the GST portal or with a CA." },
      { q: "What is the difference between CGST, SGST and IGST?", a: "CGST and SGST are charged together on a sale within one state; IGST is charged on a sale from one state to another." },
      { q: "What is input tax credit?", a: "It is the GST you paid on business purchases that you can subtract from the GST you owe on your sales, if you meet the conditions." },
    ];
    case "margins": return [
      { q: "What is the difference between margin and markup?", a: "Markup is profit as a share of cost; margin is profit as a share of the selling price. A 50% markup is a 33.3% margin." },
      { q: "How do I price a product to reach a target margin?", a: "Divide your total cost per unit by one minus the margin you want. For a 40% margin on a ₹400 cost: ₹400 ÷ 0.6 = about ₹667." },
    ];
    case "startup-costs": return [
      { q: "How much money do I need to start a business in India?", a: "It depends on the type. In our directory some online and service ideas start under ₹50,000 while manufacturing, hospitality and real estate can need lakhs or crores. The bands on this page come from our own listing; treat them as a starting point and get quotes." },
      { q: "Are these costs exact?", a: "No. They are planning ranges for each business type in the Sky Brand directory, not quotes. Your location, scale and choices change the real cost." },
    ];
    default: return [];
  }
};

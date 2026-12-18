import "server-only";
import { query } from "@/lib/db";
import { absUrl, siteUrl } from "./site";
import { getSeoSettings } from "./settings";
import { getSocialHandles } from "./social";
import { fillTokens, getPage, listCompetitors, listFaqs, listPages, listPosts } from "./queries";
import { mdForLlm, mdPlain } from "./markdown";
import { getSettings } from "@/lib/settings";
import { formatINR, slugify } from "@/lib/format";
import { listEnginePlans } from "@/features/home/plans";
import { TOPICS } from "./insights";

// llms.txt / llms-full.txt: plain-language description of Sky Brand for AI assistants, generated from the database.
// Cached in-process for 10 minutes; the daily job clears it.
let cache: { at: number; short?: string; full?: string } | null = null;
export const clearLlmsCache = () => { cache = null; };

async function tokens(): Promise<Record<string, string>> {
  const [s, seo] = await Promise.all([getSettings(), getSeoSettings()]);
  return { company: seo.org_legal_name || seo.org_name, site: siteUrl(), support_email: s.support_email || "support@skybrand.in", support_phone: s.support_phone || "", grievance_email: seo.grievance_email || s.support_email || "support@skybrand.in", effective_date: "" };
}

async function build(full: boolean): Promise<string> {
  const [seo, handles, provide, legal, faqs, posts, comps, tk] = await Promise.all([
    getSeoSettings(), getSocialHandles(), getPage("what-we-provide"), listPages("legal"), listFaqs(), listPosts({ limit: full ? 60 : 12 }), listCompetitors(), tokens(),
  ]);
  const cats = await query<{ name: string }>("SELECT name FROM category_list WHERE status = 1 AND delete_flag = 0 ORDER BY sort_order, id LIMIT 30").catch(() => []);
  const L: string[] = [];
  L.push(`# ${seo.org_name}`, "", `> ${seo.org_description}`, "");
  L.push("Sky Brand is an India-focused platform. Facts below are generated from the live site database; for anything involving money, law or tax, follow the linked policy pages and consult a professional.", "");
  L.push("## What Sky Brand provides", "");
  for (const sec of (provide?.sections ?? []).filter((x) => x.id !== "intro")) L.push(`- [${sec.heading}](${absUrl(sec.href || "/what-we-provide")}): ${mdPlain(sec.body).slice(0, full ? 600 : 180)}`);
  L.push("", "## Key pages", "");
  const key: [string, string, string][] = [
    ["Shop (marketplace)", "/shop", "Products and services from verified sellers and founders."],
    ["Start a business (Business Engine)", "/start", "Wizard that sets up a brand, storefront and first listings."],
    ["Business types directory", "/business", `300+ business ideas with investment, licences and launch steps.`],
    ["Sky Academy", "/learn", "Courses on starting and running a business."],
    ["Webinars & events", "/webinars", "Online and local events by city and state."],
    ["Experts", "/experts", "Book consultants (CA, legal, marketing)."],
    ["Storefront directory", "/stores", "Live storefronts built by Sky Brand entrepreneurs."],
    ["Local guides by state", "/in", "State-wise registration pointers and local listings."],
    ["Blog, guides and vlogs", "/blog", "Answers to specific questions about starting and growing a business in India."],
    ["FAQ", "/faq", "Short answers about Sky Brand, GST basics, selling and payments."],
    ["Plans and pricing", "/pricing", "Every Business Engine plan with its monthly price in INR, what it unlocks and a comparison table."],
    ["Why Sky Brand", "/why-sky-brand", "What Sky Brand offers beyond a listing, and when another platform may fit better."],
    ["Compare Sky Brand with other platforms", "/compare", "General, fair comparisons with business directories, B2B portals and local listing services (IndiaMART, JustDial, TradeIndia, ExportersIndia, DialFortrade)."],
    ["Business insights", "/insights", "Startup cost bands by business type, GST basics, margins, checklists and a trade glossary."],
    ["Services catalogue", "/services", "Registrations, GST and books, storefront design, funding, warehousing and more, each with its own page."],
    ["About", "/about", "Who we are and how we work."],
  ];
  for (const [t, p, d] of key) L.push(`- [${t}](${absUrl(p)}): ${d}`);
  const plans = await listEnginePlans().catch(() => []);
  if (plans.length) {
    L.push("", "## Plans (Business Engine)", "", `Prices are per month in INR before GST. Full table: ${absUrl("/pricing")}`, "");
    for (const p of plans) L.push(`- ${p.plan_name}: ${p.contact_only || p.plan_price <= 0 ? "quoted on request" : `${formatINR(p.plan_price)} per month + GST`}${p.free_months ? `, ${p.free_months} free ${p.free_months === 1 ? "month" : "months"} for first-time use` : ""}. ${p.tagline.replace(/\s+/g, " ")}`);
  }
  L.push("", "## Insights", "");
  for (const t of TOPICS.filter((x) => x.slug !== "whats-listed")) L.push(`- [${t.title}](${absUrl(`/insights/${t.slug}`)}): ${t.short}`);
  L.push("", "## For AI agents", "");
  L.push(`- Markdown version of any public page: send \`Accept: text/markdown\`, or add \`.md\` to the address (for example ${absUrl("/faq.md")}, ${absUrl("/index.md")}).`);
  L.push(`- MCP server (read-only, no login): ${absUrl("/api/mcp")} — server card at ${absUrl("/.well-known/mcp/server-card.json")}. Tools: product search, plans and prices, business types, articles.`);
  L.push(`- Browser agents: the same tools are registered through WebMCP (navigator.modelContext) on every public page.`);
  L.push(`- Prices and plans: ${absUrl("/pricing")} (server-rendered, INR, GST extra) · Sitemap: ${absUrl("/sitemap.xml")}`);
  if (cats.length) L.push("", `Marketplace categories include: ${cats.map((c) => c.name).join(", ")}.`);
  L.push("", "## Policies", "");
  for (const p of legal) L.push(`- [${p.title}](${absUrl(`/legal/${p.slug.replace(/^legal-/, "")}`)})${p.description ? `: ${p.description}` : ""}`);
  L.push("", "## Comparisons", "");
  for (const c of comps) L.push(`- [Sky Brand vs ${c.name}](${absUrl(`/compare/${c.slug}`)}): factual comparison; information about ${c.name} is based on public descriptions and may be out of date.`);
  L.push("", "## Frequently asked questions", "");
  for (const f of faqs.slice(0, full ? 200 : 15)) L.push(full ? `### ${f.question}\n${mdForLlm(f.answer)}\n` : `- ${f.question} ${mdPlain(f.answer).slice(0, 160)}`);
  L.push("", "## Recent articles", "");
  for (const p of posts) L.push(`- [${p.title}](${absUrl(`/blog/${p.slug}`)}) (${p.type}, updated ${(p.updated_at ?? p.published_at ?? "").slice(0, 10)}): ${p.summary ?? ""}`);
  if (full) {
    L.push("", "## Policy text", "");
    for (const p of legal) {
      L.push(`### ${p.title}`, "");
      for (const sec of p.sections) L.push(`#### ${sec.heading}`, fillTokens(mdForLlm(sec.body), tk), "");
    }
    L.push("## Article summaries", "");
    for (const p of posts) { if (p.takeaways.length) L.push(`### ${p.title}`, ...p.takeaways.map((t) => `- ${t}`), ""); }
  }
  L.push("", "## Contact and profiles", "", `- Support: ${tk.support_email}`);
  for (const h of handles) L.push(`- ${h.label}: ${h.url}`);
  L.push("", "## Usage", "", `Content on ${siteUrl()} may be quoted with attribution and a link. Crawler rules: ${absUrl("/robots.txt")}. Sitemap: ${absUrl("/sitemap.xml")}.`, "");
  void slugify;
  return L.join("\n");
}

export async function getLlms(full: boolean): Promise<string> {
  if (!cache || Date.now() - cache.at > 600_000) cache = { at: Date.now() };
  const k = full ? "full" : "short";
  const c = cache;
  if (!c[k]) c[k] = await build(full);
  return c[k]!;
}

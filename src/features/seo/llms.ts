import "server-only";
import { query } from "@/lib/db";
import { absUrl, siteUrl } from "./site";
import { getSeoSettings } from "./settings";
import { getSocialHandles } from "./social";
import { fillTokens, getPage, listCompetitors, listFaqs, listPages, listPosts } from "./queries";
import { mdForLlm, mdPlain } from "./markdown";
import { getSettings } from "@/lib/settings";
import { slugify } from "@/lib/format";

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
    ["Compare Sky Brand with other platforms", "/compare", "Factual comparisons with business directories and marketplaces."],
    ["About", "/about", "Who we are and how we work."],
  ];
  for (const [t, p, d] of key) L.push(`- [${t}](${absUrl(p)}): ${d}`);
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

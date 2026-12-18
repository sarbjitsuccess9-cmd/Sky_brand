import "server-only";
import { listProducts } from "@/features/catalog/queries";
import { listEnginePlans } from "@/features/home/plans";
import { listBusinessTypes } from "@/features/business/queries";
import { listPosts } from "@/features/seo/queries";
import { getSeoSettings } from "@/features/seo/settings";
import { absUrl } from "@/features/seo/site";
import { formatINR, idSlug, toNumber } from "@/lib/format";

// Read-only, PUBLIC-data tools for AI agents. The same definitions are exposed three ways:
//   • the MCP server  (POST /api/mcp, advertised by /.well-known/mcp/server-card.json)
//   • WebMCP in the browser (navigator.modelContext, components/WebMcp.tsx → calls /api/mcp)
//   • docs in llms.txt
// Nothing here reads a session, a cookie or any per-user row, and nothing writes. Keep it that way.

export { TOOLS, type ToolDef } from "./toolDefs";
import { TOOLS } from "./toolDefs";

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const lines = (title: string, rows: string[]) => `${title}\n\n${rows.join("\n")}`;

export class ToolError extends Error {}

export async function runTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case "get_site_info": {
      const s = await getSeoSettings();
      const pages: [string, string][] = [
        ["Shop", "/shop"], ["Plans and pricing", "/you#plans"], ["Business ideas", "/ideas"], ["Services", "/services"], ["Business types", "/business"],
        ["Opportunities (jobs)", "/opportunities"], ["Blog and guides", "/blog"], ["FAQ", "/faq"], ["Compare", "/compare"], ["Sell on Sky Brand", "/partner"],
      ];
      return text(`${s.org_name} — ${s.org_description}\nWebsite: ${absUrl("/")}\nCountry: India (prices in INR)\n\nMain pages:\n${pages.map(([n, p]) => `- ${n}: ${absUrl(p)}`).join("\n")}\n\nFull site summary for agents: ${absUrl("/llms.txt")}`);
    }
    case "search_products": {
      const q = str(args.query, 80);
      if (q.length < 2) throw new ToolError("query must be at least 2 characters");
      const limit = clamp(args.limit, 1, 10, 5);
      const rows = await listProducts({ search: q, limit });
      if (!rows.length) return text(`No products matched "${q}". Try fewer or different words, or browse ${absUrl("/shop")}.`);
      return text(lines(`Sky Brand results for "${q}":`, rows.map((p) => `- ${p.name} — ${formatINR(toNumber(p.price))}${p.category_name ? ` · ${p.category_name}` : ""} · sold by ${p.seller_name} — ${absUrl(`/shop/p/${idSlug(p.id, p.name)}`)}`)));
    }
    case "list_plans": {
      const plans = await listEnginePlans();
      if (!plans.length) return text("Plans are not available right now. See " + absUrl("/you#plans"));
      const rows = plans.map((p) => `- ${p.plan_name}: ${p.contact_only ? "contact us" : formatINR(p.plan_price)}${p.plan_duration_months > 1 ? ` per ${p.plan_duration_months} months` : " per month"}${p.free_months ? ` (${p.free_months} months free offer)` : ""}${p.tagline ? ` — ${p.tagline}` : ""}${p.features.length ? ` Includes: ${p.features.slice(0, 6).join("; ")}.` : ""}`);
      return text(`${lines("Sky Brand Business Engine plans (prices in INR):", rows)}\n\nCompare plans: ${absUrl("/you#plans")}`);
    }
    case "search_business_types": {
      const q = str(args.query, 60).toLowerCase();
      const limit = clamp(args.limit, 1, 15, 8);
      const all = await listBusinessTypes();
      const hit = (q ? all.filter((t) => `${t.name} ${t.sector_name} ${t.tagline ?? ""}`.toLowerCase().includes(q)) : [...all].sort((a, b) => Number(b.is_featured) - Number(a.is_featured))).slice(0, limit);
      if (!hit.length) return text(`No business types matched "${q}". Browse ${absUrl("/business")}.`);
      return text(lines(q ? `Business types matching "${q}":` : "Featured business types:", hit.map((t) => `- ${t.name} (${t.sector_name})${t.investment_min ? ` · startup from ${formatINR(t.investment_min)}` : ""} — ${absUrl(`/business/${t.slug}`)}`)));
    }
    case "search_articles": {
      const q = str(args.query, 80);
      if (q.length < 2) throw new ToolError("query must be at least 2 characters");
      const limit = clamp(args.limit, 1, 10, 5);
      const posts = await listPosts({ q, limit });
      if (!posts.length) return text(`No articles matched "${q}". Browse ${absUrl("/blog")} or ${absUrl("/faq")}.`);
      return text(lines(`Sky Brand articles for "${q}":`, posts.map((p) => `- ${p.title}${p.summary ? ` — ${p.summary.slice(0, 160)}` : ""} — ${absUrl(p.type === "faq" ? "/faq" : `/blog/${p.slug}`)}`)));
    }
    default:
      throw new ToolError(`Unknown tool: ${name}`);
  }
}

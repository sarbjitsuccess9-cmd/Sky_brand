# Agent readiness (MCP, WebMCP, Markdown, Content-Signal)

Makes skybrand.in usable by AI agents and crawlers. Everything here is **read-only and public** — no login, no writes.

| Piece | Where | Notes |
|---|---|---|
| MCP server (Streamable HTTP, JSON-RPC) | `POST /api/mcp` · `src/app/api/mcp/route.ts`, `src/features/agents/mcp.ts` | `initialize`, `ping`, `tools/list`, `tools/call`. CORS `*`, 90 req/min/IP (`allowShared`), 20 KB body cap, batches ≤ 10. GET → 405. |
| Tools | `src/features/agents/toolDefs.ts` (schemas, shared with the browser) · `tools.ts` (server-only implementations) | `get_site_info`, `search_products`, `list_plans`, `search_business_types`, `search_articles`. Add a tool = add to both files. |
| MCP Server Card (SEP-1649) | `/.well-known/mcp/server-card.json` | Generated from `TOOLS`. |
| WebMCP | `src/features/agents/WebMcp.tsx` (rendered in `(site)/layout.tsx`) | Registers the same tools with `navigator.modelContext.registerTool()` (or `provideContext`); runs them via `/api/mcp`. Header search form also carries `toolname`/`tooldescription` attributes. |
| Markdown for agents | `src/proxy.ts` + `src/app/api/md/route.ts` + `src/features/agents/markdown.ts` | `Accept: text/markdown` on any public page, or the twin URL `/<page>.md` (`/index.md` for home). The route fetches the page's own HTML on 127.0.0.1 and converts `<main>` with turndown. Private areas are refused (`safePublicPath`, `MD_BLOCK`). |
| Link header (RFC 8288) | `next.config.ts` `AGENT_LINKS` on `/` | describedby llms.txt, alternate /index.md, sitemap, mcp-server-card, service-desc /api/mcp. |
| robots.txt + Content-Signal | `src/app/robots.txt/route.ts` | Policy comes from SEO settings `content_signal` (Admin → SEO → Settings → AI crawler policy). Default `search=yes, ai-input=yes, ai-train=yes`; set `ai-train=no` to opt out of training. |
| Home JSON-LD | `src/features/seo/homeLd.tsx` | WebPage, ItemList of categories, OfferCatalog of plans (real prices). Organization/WebSite are in `jsonld.tsx`. |
| One host | `next.config.ts` `redirects()` | `www.<APP_URL host>` → apex, so ranking signals are not split. Needs `APP_URL` at build and start. |

## Gotchas
- Route handlers keep the **original** request URL after a rewrite, so the proxy passes the target page in the `x-sky-md-path` header (query strings on the rewrite destination are lost).
- Negotiated Markdown (same URL as the HTML) is `Cache-Control: private` so a CDN that ignores `Vary` can never serve it to browsers. `/<page>.md` twins are publicly cacheable.
- Next drops `Vary: Accept` from static pages; the private cache header above is the safety net.
- `sameAs` in Organization comes from active rows of `sky_social_handles` (Admin → SEO → Social). Add only real profile URLs.

## Round 12 scanner fixes
- Sitemap index and every `<url>` now carry `<lastmod>` (own date when the row has one, else the newest in that sitemap, else the last deploy time: `sitemapData.ts`).
- Contact: footer phone/email are real `tel:` / `mailto:` links, and the Organization JSON-LD has `email`, `telephone` and a `contactPoint` from Admin → Settings (`support_email`, `support_phone`).
- `Content-Signal` is also sent as a response header on `/` (next.config.ts), besides the robots.txt line.
- `sameAs` only lists real, active handles from Admin → SEO → Social. If it is empty the scanner will say so: add the real profile URLs there (never placeholders).
- Not done: shrinking the homepage HTML (about 570 KB, most of it Next's component payload and inline icons) — measured, not fixed.

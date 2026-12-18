# SEO & AI-search engine (module `seo`)

Technical SEO, a content engine (posts / vlogs / FAQs), comparison pages, local pages, legal/about pages, social handles,
storefront SEO fields and a daily automation job. Code: `src/features/seo/*`. Admin: `/admin/seo`.

**Be honest about what SEO can do.** Everything here makes pages crawlable, accurate, fast and easy for Google, Bing and AI
assistants to understand and cite. Nothing guarantees a ranking, a "top" position, or that an AI model will mention Sky Brand.
Competitor comparisons are factual, dated and sourced (see below) — no hidden text, cloaking or keyword stuffing.

## Routes
| Route | What |
|---|---|
| `/sitemap.xml` → `/sitemap/<kind>-<n>.xml` | Sitemap index; kinds `pages posts products categories business stores courses webinars experts local`, ≤ 5,000 URLs per chunk (`CHUNK` in `sitemapData.ts`; products are chunked in SQL). `lastmod` from real update times; image entries (products, stores, posts) and video entries (vlogs). Stores appear the moment `user_websites.is_published = 1` and the owner's directory visibility is public; products the moment `status = 1`. |
| `/robots.txt` (`app/robots.ts`) | Allow all; disallows `/engine /seller /admin /network /franchise /api/ /account /checkout /cart /login …`; per-AI-bot allow/deny from settings. |
| `/llms.txt`, `/llms-full.txt` | Generated from the DB (what we provide, key URLs, policies, comparisons, FAQ, recent articles, social). 10-min cache; daily job clears it. |
| `/og?title=&kicker=` | Generated 1200×630 social card (`next/og`); default image of `buildMetadata`. |
| `/<SEO_INDEXNOW_KEY>.txt` | IndexNow ownership file (rewrite in `next.config.ts` → `/api/seo/indexnow-key/[key]`). |
| `/blog`, `/blog/vlogs`, `/blog/[slug]` | Blog + vlog CMS pages. Post page: summary, key-takeaways box, TOC, video **with transcript beside it (server-rendered)**, FAQ ("questions this answers"), related posts, share, "last updated" (only moves on a real edit). Scheduled posts go live by themselves when `published_at` passes. **Cached (ISR, 10 min + `revalidatePath` from the post editor):** the page has no session, so staff preview drafts/scheduled posts at `/blog/preview/[slug]` (dynamic, noindex, linked from the editor); the view counter is the `ContentView` beacon → `POST /api/content-view` (`post` · `product`). Body lives in `features/seo/components/PostArticle.tsx`. |
| `/faq`, `/faq/[category]` | FAQ from `sky_faqs` (incl. "Why Sky Brand" category). |
| `/compare`, `/compare/[competitor]` | IndiaMART, JustDial, TradeIndia, ExportersIndia, DialFortrade (rows in `sky_competitors`; copy in `compareContent.ts`). Hub table + per-page HTML comparison table, "when another platform may fit better", FAQ JSON-LD, general-information note. |
| `/why-sky-brand` | Six reasons, what ships (verified list in `compareContent.ts` `SKY_CAPABILITIES`), kinds-of-platform table, when another platform fits better, FAQ JSON-LD. |
| `/pricing` | ISR (30 min). Plans from `listEnginePlans()` (never typed here), cards, server-rendered comparison table (PLAN_ROWS × `sky_plan_details.matrix`), what unlocks where (`pricingData.ts` `GATED`, mirrors the `planAtLeast` gates), FAQs, `OfferCatalog` + `FAQPage` + `BreadcrumbList` JSON-LD. |
| `/insights`, `/insights/[topic]` | Topics `startup-costs` (computed from `sky_business_types`), `gst-basics`, `margins`, `checklists`, `glossary` (DefinedTermSet), `whats-listed` (live product/seller counts per category; only categories with >= 12 products from >= 3 sellers; noindex and out of the sitemap when none qualify). Static copy lives in `insights.ts` with the "confirm with a CA" note. |
| `/services/[slug]` | One landing page per `sky_service_catalog` row (description from seed 172, deliverables, FAQ generated from the row, related articles), `Service` + `FAQPage` + breadcrumb JSON-LD. |
| `/what-we-provide`, `/about`, `/legal`, `/legal/[slug]` | From `sky_pages` (versioned). Legal slugs: `terms privacy refund-cancellation shipping seller-terms network-disclosure acceptable-use cookies data-deletion`. |
| `/in`, `/in/[state]`, `/in/[state]/[city]`, `/in/[state]/[city]/[type]` | Local pages (one catch-all route). |
| `/admin/seo/*` | Overview + health, content & calendar & refresh queue, post editor, question bank, comparisons & facts, pages, settings & social. |
| `POST /api/seo/run` | Daily job entry (secret protected). |

## Code
- `metadata.ts` — `buildMetadata({title, description, path, image, type, noindex, keywords, prev, next, languages})` (canonical, OG, Twitter, robots, pagination, hreflang), `isFilteredListing(sp)`.
- `jsonld.tsx` — `JsonLd`, `organizationLd` (sameAs from `sky_social_handles`), `websiteLd` (+SearchAction), `breadcrumbLd`, `faqLd`, `articleLd`, `videoLd` (transcript), `courseLd`, `eventLd`, `localServiceLd`, `storeLd`, `itemListLd`, `SiteJsonLd` + `SeoHead` (in `(site)/layout.tsx`: Organization/WebSite, Search Console/Bing verification meta, GA/GTM). Product JSON-LD: reuse `productJsonLd` from `features/catalog/seo.ts`.
- `markdown.tsx` — `Md` renders markdown-lite to React elements (no raw HTML), `mdHeadings`, `mdPlain`, `readingMinutes`.
- `queries.ts` (posts, FAQs, pages, competitors/facts), `local.ts` (guides, bundles, **quality gate**), `sitemapData.ts`, `llms.ts`, `daily.ts`, `storefront.tsx`, `searchLog.ts`, `actions.ts` (all zod + `requireRole("admin")`), `contentUtil.ts`.

## Tables (migration `079_seo.sql`, seed `095_seo.sql` — INSERT IGNORE)
`sky_seo_settings` (k/v) · `sky_social_handles` · `sky_posts` (`updated_at` is set only by a real content edit; `content_hash` detects it) · `sky_seo_questions` (180 seeded) · `sky_faqs` (40 seeded) · `sky_pages` + `sky_page_versions` · `sky_competitors` + `sky_seo_facts` (source, status pending/verified/disputed/retired, `verify_by`) · `sky_local_guides` (all 28 states + 8 UTs) · `sky_search_log` · `sky_seo_store` (per-store / per-product SEO overrides) · `sky_seo_url_state`, `sky_seo_runs`, `sky_seo_health`, `sky_seo_refresh`.

## Local pages and the quality gate
State pages carry curated unique guidance (GST code, registrations, single-window pointers) so they are indexable. City and city+category pages are **indexable only if** they list ≥ `local_min_city_items` real items (publicly listed stores, webinars, warehouses, experts — products count through their store) **and** are not an identical item set to their parent. Otherwise they render with `noindex, follow` and are left out of the sitemap. Thresholds: Admin → SEO → Settings. Stores hidden from the directory (privacy prefs) are never listed, put in the sitemap or indexed.

## Storefront SEO (entrepreneurs)
Automatic: `/store/[slug]` gets title/description/OG/robots and `Store` + product `ItemList` JSON-LD from brand data (phone only if the owner made contact public). Owner overrides: `<StorefrontSeoEditor ownerId={session.uid} websiteId={store.websiteId} />` (`features/seo/components/StorefrontSeoEditor.tsx`) with `saveStoreSeoAction` (ownership-checked). **Embed it in Engine → Storefront** (`src/app/engine/storefront/page.tsx`); not yet embedded. In-store product pages canonicalise to `/shop/p/<id-slug>`.

## Comparison pages: rules
Only claims true of Sky Brand in this codebase; competitor text is a neutral public description, never prices. Every page shows "based on publicly available descriptions, last reviewed <date>; trademarks belong to their owners". Admin → SEO → Comparisons shows every claim with source, status (all seeded as **pending** — a reviewer must verify) and `verify_by` (overdue is flagged). Don't add competitor names to hidden text or meta keywords.

## Daily automation
`node --env-file-if-exists=.env.local scripts/seo-daily.mjs` calls `POST {SITE_URL}/api/seo/run` (app must be running). Cron: `15 6 * * * cd /srv/sky && node --env-file=.env.local scripts/seo-daily.mjs`; Windows Task Scheduler: program `node`, args `--env-file=.env.local scripts/seo-daily.mjs`, start in the project folder. Env: `SITE_URL`/`APP_URL`, `SEO_CRON_SECRET` (required in production; dev accepts loopback only), `SEO_INDEXNOW_KEY`, `SEO_DAILY_SKIP_FETCH=1`.
Each run (idempotent): snapshot all sitemap URLs (new/changed), clear + rebuild llms files, **IndexNow ping only for new/changed URLs and only if the key is set and the site is a public https host (never localhost/private)**, recompute the refresh queue (posts past `stale_days`, past `review_due_at` or low views; checklist: facts, transcript, takeaways, FAQs, internal links — never bumps dates), pick 5 "questions to answer today" (zero-result site searches from `sky_search_log` join the bank), and write the SEO health report (missing/short meta, thin pages, duplicate titles, vlogs without transcript, store/product gaps, broken internal links, slow pages, JSON-LD parse/required-field checks).

## Search Console / Analytics (manual)
1. Search Console → add property → HTML tag method → paste the `content` value in Admin → SEO → Settings (rendered in `<head>`), or verify by DNS.
2. Submit `https://<site>/sitemap.xml` in Search Console and Bing Webmaster Tools.
3. GA4: paste the `G-…` measurement ID in Settings; add a cookie-consent banner before enabling for visitors in regions that require it.
4. IndexNow: generate a key (8–128 letters/digits), set `SEO_INDEXNOW_KEY`, deploy over https, run the daily job.

## Wiring left for page owners
- Learn course page → `<JsonLd data={courseLd({...})} />`; webinar page → `eventLd({...})` (pure builders in `jsonld.tsx`); category/business/experts/stores index pages → `buildMetadata` for canonical + OG (only the home page, shop, store and store-product pages are wired here).
- Reviews fork: pass aggregate rating into `storeLd` / `productJsonLd` when ready.
- Product page (`/shop/p/**`): use `productJsonLd` + canonical.
- Social handles are placeholders (hidden until `is_placeholder` is cleared with real URLs in Admin → SEO → Settings); expose `getSocialHandles()` to the app config if the app needs them.

## Round 8 · Posts and Q&A (seed 137)
13 long-form posts (about 6,600 words; includes "New tech, new era: a new beginning with Sky-brand") in `sky_posts` and 50 Q&As in `sky_faqs`, grouped in six audience categories (buyers, sellers, B2B, entrepreneurs starting out, partners/franchisees/creators, trust/safety/sample content). INSERT IGNORE, keyed on slug / content_hash. Sample brands and products never reach the sitemap (they are `status = 2` / unpublished). Business pages add FAQPage JSON-LD from `sky_business_type_extra`. See business.md for the sample and testimonial rules.


## Round 9 · Search and agent visibility (workstream A)
No text can guarantee a ranking; this round adds substance and correct markup.
- **Titles/descriptions:** `buildMetadata` now keeps the page title <= 60 characters (the " · Sky Brand" suffix is dropped when it would not fit) and fits descriptions to 120-160 (`fitTitle`, `fitDescription` in `metadata.ts`). Every public page uses it; filtered/sorted listings (`/shop`, `/shop/category/*`, `/business`, `/stores`) are `noindex, follow` with the clean URL as canonical.
- **Pricing JSON-LD hook:** `planOffersLd(plans)` (pure, `pricingLd.ts`) returns one schema.org `Offer` per paid plan (INR, monthly, GST excluded, `UnitPriceSpecification`); contact-only plans (Empire) are never offers. `lowestPlanPrice(plans)` for "Plans from" copy. Embed with `<JsonLd data={planOffersLd(await listEnginePlans())} />`.
- **Comparison rules (enforced in copy):** other platforms are described only generically (what kind of service); no statements about their prices, fees, traffic, lead quality, policies or ratings; every Sky Brand claim maps to a shipped route (`SKY_CAPABILITIES`); each page has an honest "when another platform may fit better" and the note "Information about other companies is general, based on their public descriptions, and may change — check their sites for current details." Migration 170 retires the seeded fee/plan "facts" and neutralises `sky_competitors` text.
- **Category pages** get a buying guide (`categoryGuide.ts`, 16 categories + generic fallback), `ItemList`, `FAQPage` and breadcrumb JSON-LD.
- **Content:** seed 171 adds 19 long-form posts (about 8,000 words) and 50 Q&As (new categories "Export and import basics" and "Marketing and getting found"); seed 172 fills the services catalogue descriptions. Sources: `scripts/content/data-posts-c.mjs`, `data-qa-b.mjs`, `data-services-desc.mjs`, built by `scripts/content/build-seeds-r9.mjs`.
- **Sitemap / llms.txt:** `/pricing`, `/why-sky-brand`, `/insights` (+ topics), `/influencers`, `/advertise`, `/partner`, `/webinars`, every `/services/<slug>`; llms.txt lists plans (live prices), insights and the new pages. `publicCache.ts` revalidates the new pages when staff edit content or plans.
- **Audit:** `BASE_URL=http://localhost:3000 node scripts/seo-audit.mjs [--all] [--limit=N] [--private] [--json] [--only=/compare,/pricing]` crawls the sitemap and checks title (<= 60), description (120-160), single absolute canonical, robots meta (index,follow for sitemap pages), one `<h1>`, Open Graph + Twitter tags, JSON-LD validity and required fields per type, duplicate titles/descriptions, cache headers. Exit code 1 on failures.

## Round 10 · Shopping feed, state pages, store sub-domains
- `/feeds/google-merchant.xml` (`src/features/seo/merchantFeed.ts`): RSS 2.0 + `g:` fields for Google Merchant Center. Only retail, one-time-price products with an image and a price above 0; `brand` is the seller; `mpn` from SKU, else `identifier_exists=no`. Cached 30 min. Add it in Merchant Center as a scheduled fetch. Free listings need no ad spend.
- State pages `/in/<state>` also list business ideas matched on the state's strengths (`stateIdeas`) and nearby states.
- Store sub-domains: see docs/modules/subdomains.md (wildcard DNS + `STORE_SUBDOMAINS=1`).
- Admin → SEO overview shows these three submit-once steps.

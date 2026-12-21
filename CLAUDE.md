# Sky Brand — agent guide (read this first, then only the module doc you need)

Sky Brand = marketplace (**US**) + Business Engine for entrepreneurs (**YOU**) in one Next.js 16 app on the
existing **mvogms MySQL schema**. Don't read the whole repo — use the map below and open one module doc.

## Map
| Area | Routes | Code | Doc |
|---|---|---|---|
| Site shell (header, US/YOU switch, footer, tab bar) | all `(site)` pages | `src/components/layout/*` | docs/DESIGN.md |
| Home (US) + YOU landing | `/`, `/you`, `/partner` | `src/app/(site)/page.tsx`, `src/features/home/*` | docs/modules/home.md |
| Shop (catalog, product, cart, checkout, account) | `/shop/*`, `/cart`, `/checkout`, `/account/*`, `/track`, `/support` | `src/features/catalog`, `cart`, `orders` | docs/modules/shop.md |
| Business Engine wizard + storefronts | `/start`, `/store/[slug]` | `src/features/onboarding`, `storefront` | docs/modules/onboarding.md |
| Engine (entrepreneur back office) | `/engine/*` | `src/features/engine/*` | docs/modules/engine.md |
| Admin (Sky staff) + staff sign-in security (secret path, 2FA, lockout, first-password link) | `/admin/*`, `/admin/setup-password`, `/api/admin/touch`, `/api/csp-report` | `src/features/admin/*`, `src/lib/{clientIp,safeRedirect,origin,ipAllow,passwordPolicy,uploadSniff}.ts` | docs/modules/admin.md, docs/SECURITY.md, docs/ADMIN_FIRST_LOGIN.md |
| Auth — every user type (shopper, entrepreneur, B2B `vendor_list`, retail `b_vendor_list`, network `m_vendor_list`, franchise `f_distributor_list`), Google, reset | `/login?as=`, `/signup?as=`, `/forgot`, `/reset`, `/api/auth/google*`, `/network`, `/franchise` | `src/features/auth`, `accounts`, `partners`, `src/lib/session.ts` | docs/modules/auth.md |
| Seller Hub (B2B + retail sellers) | `/seller/*` | `src/features/seller/*` | docs/modules/seller.md (+ seller-growth.md) |
| Experts (consultants + bookings) | `/experts/*`, `/admin/experts` | `src/features/experts` | docs/modules/experts.md |
| Business types directory + storefront designs | `/business/*`, `/stores` | `src/features/business`, `storefront` | docs/modules/business.md |
| Sample brands (labelled, browse-only), real-only testimonials, business guides, seeded posts/Q&A | `/store/sample-*`, `/admin/seo/samples`, `/admin/seo/testimonials` | `src/features/business` (`samples.ts`, `testimonials.ts`), `scripts/content` | docs/modules/business.md |
| Intent-based home, ideas & services hubs, magazine type scale | `/`, `/you`, `/ideas`, `/services`, `/api/intent/recs` | `src/features/intent`, `src/components/ui/Editorial.tsx` | docs/modules/home.md |
| Plans (Spark → Empire) | `/you#plans`, `/engine/billing`, `/admin/plans` | `src/features/home/plans.ts` | docs/modules/home.md |
| Sky Academy — Degrees & Courses (access modes, watch rules, certificates) | `/learn/*`, `/learn/verify/[code]`, `/admin/academy/courses` | `src/features/learn` | docs/modules/learn.md |
| Payments (Razorpay), live chat, callbacks | `/support#chat`, `/admin/support` | `src/features/payments`, `src/features/support` | docs/modules/payments.md, support.md |
| MLM — Sky's own network (binary 1:1) | `/network/*`, `/admin/mlm` | `src/features/mlm` | docs/modules/mlm.md |
| MLM member experience (profile, ID card, videos/ads, loader) | `/network/profile`, `/admin/mlm-media` | `src/features/mlm/profile`, `media` | docs/modules/mlm-member.md |
| MLM business builder (brands run their own plan) | `/engine/mlm`, `/m/[slug]`, `/admin/mlm-programs` | `src/features/mlmbiz` | docs/modules/mlmbiz.md |
| Lead generator, platform connections, ad tracker | `/engine/leadgen`, `/seller/leadgen`, `/engine/growth` | `src/features/leadgen` | docs/modules/leadgen.md (+ leadgen-admin.md: admin lead batches) |
| Supply network, pipelines, automation, warehousing | `/engine/supply`, `/seller/supply`, `/warehousing` | `src/features/supply` | docs/modules/supply.md |
| Funding & loans (every panel) + lender desk | `/*/funding`, `/admin/lender-desk` | `src/features/funding` | docs/modules/funding.md |
| Setup gate, merchant gateways, upcoming sales | `/engine/setup`, `/engine/gateways`, `/sales` | `src/features/engine/setup`, `gateways`, `sales` | docs/modules/setup-gateways-sales.md |
| Programs (one at a time), app config | `/programs`, `/admin/app-config`, `/api/app-config` | `src/features/programs`, `appConfig` | docs/modules/programs.md |
| PDF designer (visual templates: catalogue, price list, brochure, certificate, flyer, 16:9 slides; brand kit logos/tokens; From-my-PDF backgrounds; export in the browser) | `/engine/pdf`, `/seller/pdf`, `/admin/pdf` | `src/features/pdfdesigner` | docs/modules/pdfdesigner.md |
| Invoicing / bill generator (Ignite+; admin has its own) | `/engine/invoices/*`, `/admin/invoices/*`, `/i/[token]`, `/api/invoicing/*` | `src/features/invoicing` | docs/modules/invoicing.md, invoicing-reports.md |
| Webinars (state/city/country events, tickets, host, reminders) | `/webinars/*`, `/admin/webinars` | `src/features/webinars` | docs/modules/webinars.md |
| Visibility: highlights, ranking, promotions, reviews | `/engine\|seller/promote`, `/admin/visibility` | `src/features/visibility`, `reviews` | docs/modules/visibility.md |
| Contact privacy + recorded business chat, urgent calls | `/engine\|seller\|account/messages` | `src/features/privacy` | docs/modules/privacy.md |
| Contact registry (staff roles, contact options, requests) | `/engine/help`, `/seller/help`, `/admin/support?view=` | `src/features/support` | docs/modules/support.md |
| Influencers & creator marketplace | `/influencers/*`, `/creator`, `/engine\|seller/influencers`, `/admin/influencers` | `src/features/influencers` | docs/modules/influencers.md |
| Mobile app (PWA, Capacitor shell, `/api/v1`, push) | `/api/v1/*`, `/offline`, `/.well-known/*` | `src/features/appsupport`, `src/lib/native`, `src/app/api/v1`, `capacitor/` | docs/modules/app.md, docs/MOBILE.md |
| SEO, content engine, AI search (sitemap, robots, llms.txt, blog/vlogs, FAQ, compare, local `/in`, legal) + Round 9 search pages (pricing, why-Sky, insights, service landings, category guides) | `/blog`, `/faq`, `/compare*`, `/why-sky-brand`, `/pricing`, `/insights/*`, `/services/[slug]`, `/in`, `/what-we-provide`, `/about`, `/legal/*`, `/sitemap.xml`, `/llms.txt`, `/admin/seo` | `src/features/seo` (`pricingLd.ts`, `pricingData.ts`, `compareContent.ts`, `insights.ts`, `categoryGuide.ts`), `scripts/seo-audit.mjs` | docs/modules/seo.md |
| Google Shopping feed, state pages, store sub-domains (`<slug>.skybrand.in`, per-store robots/sitemap) | `/feeds/google-merchant.xml`, `/in/<state>`, `/store-seo/<slug>/*` | `src/features/seo/merchantFeed.ts`, `src/lib/storeHost.ts`, `src/proxy.ts` | docs/modules/seo.md, subdomains.md |
| Videos & YouTube (upload once → YouTube channel + `/videos` pages + video sitemap) and Security centre (staff sign-in checklist, lock-outs, failed sign-ins, devices) | `/admin/youtube`, `/api/youtube/*`, `/api/admin/youtube/file/[id]`, `/videos/*`, `/admin/security` | `src/features/youtube`, `src/features/admin/security` | docs/modules/youtube.md |
| Agent readiness (MCP server + card, WebMCP, Markdown for agents, Content-Signal, Link header) | `/api/mcp`, `/.well-known/mcp/server-card.json`, `/<page>.md`, `/api/md` | `src/features/agents`, `src/proxy.ts`, `src/app/robots.txt` | docs/modules/agents.md |
| Developer panel / design studio (colours, logo, custom CSS, sign-in options, store designs with default-vs-current code + reset, free/paid gates) | `/admin/developer`, `/admin/developer/[key]` | `src/features/devstudio` | docs/modules/developer.md |
| Media (images/videos) | `/media/*` | `src/lib/media.ts`, `public/media` | docs/MEDIA.md |
| Admin RBAC, staff v2 (positions, login hours, scoring, offices/GST, backups & retention, HR) | `/admin/staff\|roles\|positions\|offices\|scoring\|backups\|staff-hr\|team-chat\|desk` | `src/features/admin/*`, `staff*` | docs/modules/admin.md, staff-v2.md |
| Customer 360, support desk, insights, tracking | `/admin/users*`, `/admin/insights`, `/admin/support/desk`, `/api/track` | `src/features/users360` | docs/modules/users360.md |
| Automation (rules, AI adapter, webhooks, scheduler) | `/admin/automation`, `/api/automation/run` | `src/features/automation` | docs/modules/automation.md |
| Notifications & inboxes (bell, broadcasts, templates) | `/*/notifications`, `/admin/notifications`, `/api/notifications` | `src/features/notifications` | docs/modules/notifications.md |
| Keywords + advertising (Sky Ads) | `/admin/keywords`, `/admin/ads`, `/engine/ads`, `/advertise` | `src/features/keywords`, `ads` | docs/modules/keywords-ads.md |
| Leads CRM, enquiry engine, documentation cases | `/admin/leads`, `/admin/enquiries`, `/enquire`, `/admin/documents` | `src/features/leads`, `enquiries`, `docmgmt` | docs/modules/leads.md, enquiries.md, docmgmt.md |
| Professional partners (role `pro`) + franchise/B2B/B2C chain views | `/pro/*`, `/pros/*`, `/admin/pros`, `/admin/franchise\|b2b\|b2c` | `src/features/pros`, `chains` | docs/modules/pros.md |
| Coupons, offer links/grants, plan renewal | `/admin/coupons`, `/c/[token]`, `/engine/billing/renew` | `src/features/coupons` | docs/modules/coupons.md |
| Occasions (festival / remembrance logos, banners, history cards, rush hours, app splash + icon badge) | `/occasions*`, `/occasions/logos`, `/admin/occasions`, `/api/v1/occasions`, `/api/occasions/icon/[slug]` | `src/features/occasions`, `src/components/layout/OccasionLogo.tsx`, `OccasionWordmark.tsx` | docs/modules/occasions.md |
| Sky market chart (activity index card, `/market`, admin switch) | `/market`, `/admin/market`, `/api/market/refresh` | `src/features/market` | docs/modules/market.md |
| Finance books (double-entry, GST/TDS, returns calendar, ITR manager, balance sheet; admin = Sky's own books + revenue/refunds/payouts/oversight) | `/engine/books/*`, `/admin/finance/*`, `/api/books/*` | `src/features/books` | docs/modules/finance.md |
| Future ventures, automation intake, guided support console (price shown only after staff approval) | `/future*`, `/automate-my-business`, `/engine/future`, `/admin/ventures`, `/admin/support/guide` | `src/features/ventures` | docs/modules/ventures.md |
| Tutorials & guided tours (the "?" help drawer in every panel, spotlight tours, SVG guide characters, public hub) | `/help/tutorials/*`, `/admin/tutorials`, `/api/tours*` | `src/features/tutorials`, `src/components/ui/characters` | docs/modules/tutorials.md |
| Opportunities & hiring (public jobs, apply with CV, Engine pipeline, Sky HR desk) | `/opportunities/*`, `/engine/hiring/*`, `/admin/hiring/*`, `/api/hiring/resume/[id]` | `src/features/opportunities` | docs/modules/opportunities.md |
| No-code roles (templates, landing/scope/panel, login types `/staff/<slug>`, invite people) | `/admin/roles/*`, `/staff/[slug]`, `/admin/door/[slug]` | `src/features/admin/roles` | docs/modules/opportunities.md §8 |
| Business models beyond the cart (travel routes & fares, hotels/rooms, appointment slots, event tickets, quotes, listings, food/menu orders, memberships, auctions & tenders, donations/crowdfunding) + portfolio/resume | `/engine/offers*`, `/engine/bookings`, `/engine/portfolio`, `/store/[slug]/o/[offer]`, `/booking/[code]`, `/p/[slug]`, `/p/[slug]/resume` | `src/features/models`, `src/features/portfolio`, `src/features/onboarding/data.ts` (`PLATFORMS.model`, `suggestPlatforms`) | docs/modules/models.md |
| Database | — | `db/migrations`, `db/seeds`, `src/lib/db.ts` | docs/DATABASE.md |

## Run
```bash
cp .env.example .env.local        # set DB_* and SESSION_SECRET
npm install
npm run db:migrate                # applies db/migrations + db/seeds once each (tracked in sky_migrations); demo seeds only with SEED_DEMO=1
npm run dev                       # http://localhost:3000
npm run typecheck                 # must pass before you finish
```
Fresh local DB from the original dump: `bash scripts/db-reset.sh db/original/mvogms_db.sql` (DEV ONLY — drops the DB).
Demo logins: business `meera@halodecor.in`/`demo1234` · shopper `rhea.khanna@example.in`/`demo1234` · staff `admin@skybrand.in`/`admin1234` at `/admin/login`.

## Rules
1. **Feature folders.** Each feature owns `src/features/<name>/` with `queries.ts` (SQL reads), `actions.ts` (form handlers, `"use server"`), `components/`. Pages in `src/app/...` stay thin: fetch → render.
2. **SQL only through `src/lib/db.ts`** (`query`, `one`, `exec`, `transaction`) with `?` placeholders. Never concatenate user input into SQL.
3. **Never change or drop legacy columns** — the PHP system may still use this DB. Add a new numbered file in `db/migrations/` (next free number) for schema changes; seed data goes in `db/seeds/`. Never edit an applied file.
4. **ID mapping:** entrepreneur = `eb_vendor_list.id` (all `user_*` and `eb_*` tables point here); shopper = `client_list.id`; staff = `users.id`; B2B seller = `vendor_list.id`; retail seller = `b_vendor_list.id`; network = `m_vendor_list.id`; franchise = `f_distributor_list.id`. Product owner: `product_list.eb_vendor_id` (entrepreneur), `vendor_id` (B2B seller), `b_vendor_id` (retail seller). Tables shared by all member types key on `(user_role, user_id)`. Current entrepreneur plan = `eb_vendor_list.sky_plan` (legacy `subscription_plan` is an ENUM — write it with `legacyPlanEnum()`).
5. **Auth:** `getSession()` / `requireRole(role | role[])` from `src/lib/session.ts`. Gate features by plan with `planAtLeast(plan, "summit")` (`src/features/home/planRank.ts`); product visibility by channel with `src/features/catalog/channels.ts`; payments only through `src/features/payments` (never trust a browser-sent amount); sensitive IDs/keys are AES-GCM encrypted. Every Engine/Admin query must filter by the session's id.
6. **Design:** use tokens from `src/app/globals.css` (`bg-brand`, `text-ink`, `bg-night`, `border-line`, `.wrap`, `.eyebrow`) and kit in `src/components/ui/*`. Images are plain `<img>`/`<Img>` and `<video>` with paths from `src/lib/media.ts`. Read docs/DESIGN.md before building UI.
7. **Copy:** emotional and plain ("Turn your idea into a business", not "Submit"). Prices with `formatINR`; product prices are VARCHAR in the DB → `toNumber()`.
8. Server-only modules start with `import "server-only"`. Client components only where interaction is needed.
9. Next 16: `params`/`searchParams`/`cookies()` are async — always `await` them.
10. Update the module doc in `docs/modules/` when you add routes, tables or actions.
11. **Cached reads (`src/lib/memo.ts`).** Slow-changing, same-for-everyone reads go through `memo(key, ttlMs, loader, [tables])` — tags are table names and `src/lib/db.ts` drops them automatically when any `exec()` writes that table (all server processes hear within ~2 s via `sky_cache_bust`). Per-request duplicates use React `cache()`. Never memo per-user rows, never tag with a table written on every page view (`product_list`), add new tags to `MEMO_TABLES`. Measure with `scripts/perf/` and `PERF_LOG=1` (docs/perf/RESULTS.md).
12. **Progressive loading (docs/perf/PROGRESSIVE.md).** First screen first: below-the-fold blocks get `class="cv"` (content-visibility), animations use the CSS-only `Reveal` (`components/motion/Reveal.tsx`), third-party scripts load after `load`+idle, panels get a `loading.tsx` skeleton — but never add `loading.tsx` to a public indexable route.

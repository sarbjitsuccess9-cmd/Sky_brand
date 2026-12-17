# Module: Home (US), YOU landing, Partner, Learn

Marketing pages. Server components fetch data; small client components handle sliders, tabs and video.

## Routes
| Route | File | What it shows |
|---|---|---|
| `/` | `src/app/(site)/page.tsx` | US home: hero slider + deal of the day + start card, trust strip, category rail, entrepreneur banner, today's deals carousel, B2B/own-brand banners, explore-by-purpose tabs, NORD-style editorial, featured business types, trending tabs, stats band, "how we help" glow cards (video bg), founder stories, education/network/affiliate banners, kinetic marquees, app promo |
| `/you` | `src/app/(site)/you/page.tsx` | YOU landing: presenter video hero (docks to a mini-player on scroll), 5-step sticky story, Stage ↔ Engine live preview (Halo Decor, id 201), persona wall, 112-type business explorer, plans (`#plans`), live storefronts, advisor band, tutorials, final CTA |
| `/ideas` | `src/app/(site)/ideas/page.tsx` | Business-ideas hub (editorial lanes by budget / style, by sector, cover idea) over `sky_business_types` |
| `/services` | `src/app/(site)/services/page.tsx` | Services hub: 6 jobs-to-be-done groups → real features, live expert counts from `consultants` |
| `/partner` | `src/app/(site)/partner/page.tsx` | Six partnership tracks, how-it-works, enquiry form (`?interest=seller#apply` preselects), FAQ |
| `/learn/*` | `src/app/(site)/learn/**` | Sky Academy — see docs/modules/learn.md |

## Files
- `src/features/home/plans.ts` — `listEnginePlans()`: `subscription_plans` (name, price, features — shared with PHP) JOIN `sky_plan_details` (tagline, `free_months`, badge, featured, `contact_only`, comparison `matrix` JSON). Only plans with a details row are shown. Seeded in `db/seeds/031_plans.sql` (Spark ₹1,299 · Ignite ₹2,999, 2 months free · Ascend ₹4,299, 1 month free · Summit ₹8,999 · Titan ₹16,999 · Empire, call us). Editable in Admin → Plans. Comparison rows: `planRows.ts`.
- `src/features/home/queries.ts` — `getPlans()` (→ `listEnginePlans()`), `getPlatformStats()` (settings `stat_*` + live counts), `getStorePreviewStats(ebVendorId)`, `getAdvisors()`, `productsByIds()`, `pickDealOfDay()`.
- `src/features/home/actions.ts` — `partnerLeadAction` → inserts into `partner_leads`.
- `src/features/home/stories.ts` — founder photo + quote per demo storefront subdomain (edit to add stories).
- `src/features/home/moduleImage.ts` — keyword → photo picker for business types (client-safe).
- `src/features/home/components/*` — home sections (`HeroSlider`, `HeroAside`, `TrustStrip`, `CategoryRail`, `EntrepreneurBanner`, `SpotlightBanners`, `PurposeTabs`, `EditorialSpotlight`, `BusinessCategoryGrid` (+`FEATURED_BUSINESSES`), `TrendingTabs`, `StatsBand`, `HelpServices`, `FounderStories`, `AdvertBanners`, `Marquees`, `AppPromo`, `PartnerForm`).
- `src/features/home/you/*` — `/you` sections (`PresenterHero`, `StepsStory`, `StageEnginePreview`, `PersonaWall`, `BusinessExplorer`, `PlansGrid`, `PlanCompare`, `StorefrontFeed`). The presenter unmutes on the first click (or when the visitor arrived via the YOU switch) and has a liquid-glass volume slider; the docked mini-player is `fixed z-[60]`, so the hero section must not create a stacking context (`isolate`/z-index).
- `src/features/learn/queries.ts` — `listTutorials`, `listTutorialCategories`, `getTutorial`, `relatedTutorials`.
- `src/features/learn/components/TutorialCard.tsx`.

## Data
| Table | Used for |
|---|---|
| `banners` (hero / spotlight / advert) | Hero slider, B2B + own-brand banners, education/network/affiliate banners — edit in Admin |
| `homepage_features` | Trust strip |
| `category_list`, `product_list` | Category rail, deals, trending, editorial picks (ids 9, 10, 19 in `page.tsx`) |
| `eb_vendor_list` + `user_websites` | Founder stories, live storefront feed |
| `business_modules` | Business explorer, featured business tiles (`/start?type=<module_key>`) |
| `subscription_plans` + `sky_plan_details` + `settings.trial_plan` / `free_trial_months` (ignite / 2) | Plans grid + `PlanCompare` table, Engine → Billing |
| `operations_advisors` | Advisor band |
| `tutorials` | Learn pages, `/you` lessons |
| `partner_leads` | Partner enquiry form (worked in Admin → Leads) |
| `settings.stat_customers / stat_partners / stat_categories / stat_countries` | Stats band — **placeholder marketing figures**, seeded by `db/seeds/050_home_stats.sql`; set real numbers in Admin → Settings |

## Editing notes
- Presenter script lines live in `SCRIPT` at the top of `you/PresenterHero.tsx`; replace `public/media/video/presenter.mp4` with the real recording (keep the filename).
- Purpose tabs content: `PURPOSES` in `components/PurposeTabs.tsx`. Partner tracks/FAQ: arrays at the top of `partner/page.tsx`.
- The `/you` Stage ↔ Engine preview reads live data for `DEMO_STORE_ID` in `you/page.tsx`.

## Intent-based experience (Round 8 · I)
Goal: show each visitor more of what they came for **without** breaking the ISR cache. The server HTML is identical for everybody; the browser decides.

**Flow.** `src/features/intent/*`
1. `engine.ts` (client-safe) keeps one localStorage key `sky_intent_v1`: `explicit` (visitor picked "I want to…", 30 days) → `url` (arrived via `?as=` / `?intent=` / campaign words in `utm_*`, 24 h) → behaviour `scores` (hub pages weigh 2-3, deep pages 1, decay x0.7 after 12 h, threshold 3) → signed-in role (`ROLE_INTENT`) → none. Also remembers the last 6 shop category ids. Intents: `buyer b2b seller start learn services ideas creator` (`types.ts`; `AS_ALIASES` lists every accepted `?as=` word).
2. `boot.ts` is an inline script in `(site)/layout.tsx` that sets `<html data-intent="…">` before first paint (no flash). `IntentProvider` (client, inside `SessionProvider` so it sees the role) records one event per navigation, keeps the attribute in sync, handles `[data-set-intent]` / `[data-clear-intent]` clicks anywhere, and exposes `useIntent()`.
3. `config.ts` turns that attribute into CSS (`orderCss()`, one `<style>` in the layout, same string for everyone): home and `/you` are a flex column (`.ix-col`), every block has `data-sec="…"`, and `SECTION_ORDER[intent]` lists the blocks pulled up under the hero. `NAV_EMPHASIS` highlights header links (`data-nav`). Reordering is visual only (CSS `order`), so keyboard tab order stays in DOM order.
4. `components/ForYou.tsx` renders the neutral "What brings you to Sky?" chooser plus one panel per intent in the cached HTML; CSS shows only the matching one (hidden panels cost no layout, their images are lazy). `ContinueRow` (client) shows "more of what you were looking at" from the browser's own category history via `GET /api/intent/recs?c=1,2,3` (public, `s-maxage=300`, same answer for everybody; ids validated, max 3). `ShopHint` is a one-line nudge on `/shop`.
5. Privacy: first-party storage only, no id, nothing sent to a server except category ids in the recs call. Clearing site data or "Show me everything" resets it.

**Adding an intent / reordering.** Add the id to `types.ts` (`INTENTS`, aliases), a panel in `ForYou.tsx`, a row in `SECTION_ORDER` and `NAV_EMPHASIS`, and (if it should be inferred from browsing) a rule in `signalFromPath`. **Adding a home block:** put `data-sec="key"` on it (the `Reveal` component accepts `data-sec`) and list the key where it should rise.

**Leak check.** `node --env-file=.env.local scripts/intent-leak-check.mjs http://127.0.0.1:3460` (needs a running `next start`): visitor / shopper / founder get byte-identical HTML for `/ /you /ideas /services /business/<slug> /faq`, `?as=b2b` changes nothing server-side, no emails, no Set-Cookie, `s-maxage` present, recs endpoint identical for all, `/api/me` is the only per-cookie answer.

## Ideas & services hubs
- `/ideas` (`src/features/intent/queries.ts → getIdeaHub`): lanes "Start lean (under ₹2 lakh)", "Work from anywhere", "Serve your neighbourhood", "Bigger bets (₹5 lakh+)", then sector chips and a CTA. Ideas are the business-type playbooks (`sky_business_types`, cards link to `/business/<slug>`); when workstream C adds more rows they show up automatically (a lane spreads at most 2 per sector, featured first). Empty table → graceful empty state.
- `/services` (`src/features/intent/services.ts`): `SERVICE_GROUPS` is a plain typed catalogue; each entry points at a feature that exists (experts, `/enquire`, Business Engine, Sky Ads, warehousing, funding…). No prices or turnaround promises. A DB-backed catalogue can replace the file without touching the page.
- Both are ISR (`revalidate = 600`), in the sitemap (`sitemapData.ts`), in the header (`Ideas`, `Services`), mobile menu and footer, and are linked from the home page (`IdeasServicesDuo`), `/you` and `/business`.

## Magazine design system (Round 8 · I)
`src/features/intent/editorial.css` (imported by `Bits.tsx` and `Editorial.tsx`, so every page that uses them gets it) defines `.mag-kicker`, `.mag-title` (30 → 56 px), `.mag-display` (40 → 84 px), `.mag-lede`, `.mag-accent` / `.mag-accent-grad` (italic serif accent, light / dark), `.mag-flow` / `.mag-section` (56 → 104 px section rhythm), `.mag-figure`. `SectionHeading` now renders this hierarchy everywhere. `src/components/ui/Editorial.tsx`: `Kicker`, `Lane` (numbered section opener), `Masthead` (hub page hero). Home sections are 56 → 96 px apart (was 48 → 64).

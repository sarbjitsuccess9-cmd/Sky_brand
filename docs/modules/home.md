# Module: Home (US), YOU landing, Partner, Learn

Marketing pages. Server components fetch data; small client components handle sliders, tabs and video.

## Routes
| Route | File | What it shows |
|---|---|---|
| `/` | `src/app/(site)/page.tsx` | US home: hero slider + deal of the day + start card, trust strip, category rail, entrepreneur banner, today's deals carousel, B2B/own-brand banners, explore-by-purpose tabs, NORD-style editorial, featured business types, trending tabs, stats band, "how we help" glow cards (video bg), founder stories, education/network/affiliate banners, kinetic marquees, app promo |
| `/you` | `src/app/(site)/you/page.tsx` | YOU landing: presenter video hero (docks to a mini-player on scroll), 5-step sticky story, Stage ↔ Engine live preview (Halo Decor, id 201), persona wall, 112-type business explorer, plans (`#plans`), live storefronts, advisor band, tutorials, final CTA |
| `/partner` | `src/app/(site)/partner/page.tsx` | Six partnership tracks, how-it-works, enquiry form (`?interest=seller#apply` preselects), FAQ |
| `/learn` | `src/app/(site)/learn/page.tsx` | Tutorials grid, `?cat=` filter |
| `/learn/[slug]` | `src/app/(site)/learn/[slug]/page.tsx` | Lesson with video/thumbnail, body, related lessons |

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

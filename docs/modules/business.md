# Business module — directory of every business a person can start

`/business` lists 300+ business types in 36 sectors (online, offline or both). Each type has its own page with
investment, time to launch, licences, launch steps, revenue models and the storefront design it gets. "Start this
business" opens the wizard pre-set to it (`/start?type=<slug>`).

## Routes
| Route | File | What it does |
|---|---|---|
| `/business` | `src/app/(site)/business/page.tsx` | Hero + sector mosaic, then `BusinessDirectory` (client): search, sector tiles, Online/Offline/Both switch. URL keeps `?q=&sector=&mode=`. |
| `/business/sector/[slug]` | `business/sector/[slug]/page.tsx` | One sector: hero, all its types, its storefront design, matching marketplace categories, other sectors. |
| `/business/[slug]` | `business/[slug]/page.tsx` | One type: hero facts, what it is, revenue, licences, launch timeline, storefront design (+ live stores on it), related types, phone action bar. |

## Code
- `src/features/business/queries.ts` — `listSectors`, `listBusinessTypes` (all rows, cached per request), `listTypesInSector`, `getBusinessType`, `typesForCategory` (category page "start selling"), `sectorsForCategory`, `categoryForType`, `businessTypeForWizard` (used by `onboarding/actions.ts`).
- `src/features/business/format.ts` — `formatInvestment`, `MODE_LABEL` (client-safe).
- `src/features/business/components/` — `TypeCard`, `BusinessDirectory`.

## Tables (migration 042, seed 062)
- `sky_business_sectors` — `slug`, `name`, `tagline`, `image`, `legacy_category` (the `business_modules.category` the wizard copy expects), `template_slug` (best storefront design), `match_keywords` (comma list matched against `category_list.name`, because category ids differ between databases).
- `sky_business_types` — `slug`, `name`, `sector`, `tagline`, `description`, `image`, `mode` online/offline/hybrid, `investment_min/max` (INR), `time_to_launch`, `licences` / `steps` / `revenue_models` (JSON arrays — MariaDB returns text, `jsonArray()` handles both), `keywords`, `template_slug` (overrides the sector's), `related_category_id` (optional staff pin), `module_key` + `module_id` (link to PHP `business_modules`; the seed fills `module_id` by matching `module_key`).
- Add a type: insert a row (copy a sibling's JSON), or add it to a new seed file. Add a sector: insert into `sky_business_sectors` and mirror it in `SECTOR_META` (`onboarding/data.ts`) so the wizard preview picks the right design.

## Round 8 · Production content (workstream C)

### Guides, ideas, services (migration 135, seeds 135/138)
- `sky_business_type_extra` (one row per type slug): `who_for`, `cost_band`, `skills`, `products`, `services`, `margin_note`, `gst_note`, `plan_fit`, `plan_note`, `faqs` (JSON `[{q,a}]`), `seo_title`, `seo_desc`. Seed 135 enriches **38 flagship types** (of 309); the other types simply don't show the "Practical guidance" block. `/business/[slug]` renders it with FAQ accordion + FAQPage JSON-LD (`getBusinessTypeExtra`). GST/legal notes carry a "confirm with a CA" disclaimer.
- `sky_ideas` (31 rows) and `sky_service_catalog` (16 rows, no prices: a quote is shown only after staff approve) with `listIdeas`, `getIdea`, `listServiceCatalog` in `queries.ts`. Seed/SQL only, no admin screen yet. The `/ideas` and `/services` hubs (workstream I) currently read `src/features/intent/*`, not these tables.

### Sample brands (migration 135, seed 136) — labelled, browse-only
- 12 sample brands, 65 products. Flag `is_sample` on `eb_vendor_list`, `user_websites`, `product_list`.
- **Fail-closed convention:** sample products have `status = 2` (never 1), sample owner rows `is_active = 0` with an unusable password (`'!'`), email `sample-<key>@sample.invalid`, user_id `SMPL-<KEY>`; sample websites `is_published = 0`, slug `sample-<key>`. Every existing `status = 1` query (shop, search, ranking, sitemap, cart pricing, JSON-LD, MLM, supply) therefore ignores them. Only sample-aware paths read them: `/store/sample-*`, store product page, `/shop/p/<id>` (noindex, no Product JSON-LD, no buy box, `SampleBanner` + `SampleBuyNote`), `/stores` and `/business/[slug]` strips (`SampleStoresStrip`), all gated by `samplesVisible()`.
- `src/features/business/samples.ts`: `samplesVisible`, `sampleStats`, `setSamplesVisible`, `deleteAllSamples` (only rows with `is_sample = 1` and an `SMPL-` owner id), `listSampleStores`.
- Admin: **/admin/seo/samples** — switch to hide (storefronts then 404) and a typed-confirm delete (`DELETE SAMPLES`, needs `settings:delete`). Setting lives in `sky_content_settings` (`samples_visible`).
- Seeds are `INSERT ... SELECT ... WHERE NOT EXISTS`, load without `SEED_DEMO`, and are safe to re-run.

### Testimonials (migration 135) — real only
- `sky_testimonials`: shown only when `status = 'published' AND consent_given = 1` (consent date + note required in the admin form). A quote can be promoted from a real `product_reviews` row. **No testimonial is seeded.**
- `getRatingOverview()` averages real `product_reviews` (status 1), published product `sky_reviews` and rated consented testimonials; the figure is shown only when the count reaches `rating_min_count` (default 10, editable). Components render nothing when empty: `TestimonialsSection on="home" | "you" | "business"` (home, `/you`, business pages).
- Admin: **/admin/seo/testimonials** (overview, min count, add with consent, publish/hide/delete).
- Aggregate rating JSON-LD stays product-level from real reviews only; nothing aggregate is written for the organisation.

### Content generator
`scripts/content/` — `data-*.mjs` (source text), `build-seeds.mjs` (writes `db/seeds/135-138` and the SVG logos), `fetch-images.mjs`, `images.json`. Edit the data file and re-run `node scripts/content/build-seeds.mjs` for a new seed number; never edit an applied seed.

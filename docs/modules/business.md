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

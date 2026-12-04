# Business Engine wizard + storefronts

The YOU flow: a visual, full-screen wizard that turns an idea into a registered entrepreneur account with a live storefront,
and the storefront renderer that shows it to customers in one of six designs.

## Routes
| Route | File | What it does |
|---|---|---|
| `/start` | `src/app/start/page.tsx` (+ `layout.tsx`, no site chrome) | The wizard. `?type=<business_modules.module_key>` preselects a business type; `?resume=1` returns after Google sign-in. |
| `/store/[slug]` | `src/app/store/[slug]/page.tsx` | Live storefront. `?welcome=1` (owner only) shows the "do you like this design?" toast. |
| `/store/[slug]/p/[id]` | `src/app/store/[slug]/p/[id]/page.tsx` | Product page inside the store (404 if the product isn't this store's). |

`src/app/store/layout.tsx` wraps stores in the shared `CartProvider`; checkout uses the site's `/cart` → `/checkout`.

## Wizard (src/features/onboarding)
| File | Role |
|---|---|
| `components/Wizard.tsx` | Shell: top bar with step progress, slide transitions, sticky action bar, per-step validation, live preview (desktop side panel / phone sheet). |
| `components/WizardProvider.tsx` | Draft state, persisted to `localStorage` key `sky_wizard_v1` (never the password). Survives refresh and the Google round-trip. |
| `components/StepsA.tsx` | 0 Intro (background video, "Watch the intro" modal with the presenter video, five-step cards) · 1 Idea (new idea or 112 business types with search/filters/images) · 2 Brand (name + upload or generated monogram logo) · 3 Where (country cards, full state lists, city). |
| `components/StepsB.tsx` | 4 Platform (multi-select image cards) · 5 Product (category tiles or new category, name/price/MRP/stock, sample photo; "add later") · 6 About (description + suggestion chips, legal entity, GST/PAN/Udyam: have it / help me / later) · 7 You (Google or email account; summary with edit links). |
| `components/Launch.tsx` | 8 Launch: build sequence while `submitWizardAction` runs, then redirects to `/store/<slug>?welcome=1`. |
| `components/LivePreview.tsx` | Mini storefront that redraws as the founder types, using the design `pickTemplate()` will choose. |
| `components/Pieces.tsx` | `StepHeader`, `ChoiceCard`, `UploadDrop` (uploads immediately), `TextField`. |
| `data.ts` | Countries + states, platforms (→ business_modules ids), legal entities, document list, suggestion chips, `pickTemplate()`, `SECTOR_META` (directory sector → legacy category + design). |
| `images.ts` | `moduleImage(key, category)` — picture for each business type. |
| `logo.ts` | Generated monogram logo (same SVG builder in browser and server; inputs normalised so saved SVG is our markup only). |
| `actions.ts` | `uploadAssetAction` (logo/product/doc → `storage/uploads/onboarding/*`), `saveGeneratedLogoAction`, `submitWizardAction`. |

### What `submitWizardAction` writes (one transaction)
1. **Account** — new email → `createEntrepreneur()` (trial plan from settings, default Growth for 3 months). Existing business email while signed out → friendly error with a sign-in link (`/login?as=business&next=/start?resume=1`). Signed-in entrepreneur → their own row is updated.
2. **eb_vendor_list** — `business_name`, `business_category` (module_key or `custom_idea`), `business_subcategory` (idea), `business_description`, `business_type` (legal), `business_preference` JSON `{idea, platforms, typeKey, source:"wizard"}`, `industry_sector`, city/state/country, `profile_image` (logo), `banner_image`, `mobile`, `gstin`, `pan_number`, certificate images, `profile_completion_percentage`.
3. **user_modules** — platform module ids (b2b 1, b2c 2, manufacturing 3, import_export 6, consulting 8, ecommerce 10, saas 54) + the chosen type.
4. **category_list** — only for "I have a new product category" (`vendor_id 0`, `eb_vendor_id`, `status 1`).
5. **product_list** + **product_image** — first product with `eb_vendor_id`, `is_featured 1`.
6. **user_registrations** — GST / Udyam: "have it" → `completed` with number/file; "help me" → `pending` for the advisor.
7. **user_websites** — unique `subdomain` from the brand, `template_id`, `settings` (`StorefrontSettings`, `DEFAULT_SECTIONS`), published. A signed-in user with a store keeps their slug.
8. **user_advisors** — least-loaded active `operations_advisors` (if none yet) and a welcome **eb_messages** row from them.
9. `createSession({ role: "entrepreneur" })`.

## Storefronts (src/features/storefront)
| File | Role |
|---|---|
| `types.ts` | `StorefrontSettings` — shared contract for `user_websites.settings` (unchanged). |
| `theme.ts` | `website_templates.config` → CSS variables (`--s-bg`, `--s-ink`, `--s-accent`, `--s-on-accent`, `--s-soft`, `--s-line`, `--s-muted`), fonts, radii. Client-safe (used by the wizard preview). |
| `queries.ts` | `getStoreBySlug`, `listTemplates`, `getStoreReviews`, `getStoreGallery`, `getStoreStats`. |
| `load.ts` | `loadStore(slug)` — 404 for unknown / unpublished / inactive stores unless the owner is viewing. |
| `actions.ts` | `changeDesignAction(slug, templateSlug)` — owner only; updates `template_id` + `settings.template` (drops a custom accent). |
| `components/StoreFrame.tsx` | Themed wrapper: owner bar, announcement, header (logo, nav, live cart count), footer "Powered by Sky Brand". |
| `components/StoreSections.tsx` | Renders `settings.sections` in order: hero, products, banner, story, gallery, testimonials, faq, contact, newsletter. |
| `components/StoreClient.tsx` | `StoreProductCard`, `StoreBuyBox`, `StoreCartButton`, `OwnerTools` (owner bar, welcome toast, change-design sheet). |

### The twelve designs (`website_templates.slug`)
| Slug | Look | Hero |
|---|---|---|
| `aurora` | Bright, clean, blue | Split: copy + framed image with floating cards |
| `midnight` | Dark luxury, glow | Full-bleed image, centred serif-italic tagline |
| `atelier` | NORD-style editorial, sand, serif, square corners | Huge brand word, product on a plinth, thin rules; minimal product cards |
| `verde` | AERIS-style airy mint, glass chips | Split with rounded 48px frame and glass pills |
| `volt` | Black + cyan, uppercase display | Full-bleed with grid lines, glow and a marquee band |
| `bazaar` | Dense wholesale, amber | Banner + MOQ / GST / freight tiles; dense cards with pack badges; bulk-quote form |
| `ledger` | Trade catalogue, teal | Catalogue header + facts; products as a price / MOQ / 10+ tier table; bulk-quote form |
| `forge` | Industrial black + orange, uppercase | Giant type over a greyscale photo, capability grid; spec table; quote form |
| `saffron` | Warm restaurant, serif | Food photo full-bleed, opening hours; products as a menu grouped by category; table reservation |
| `counsel` | Services, indigo | Split with professional card; products as bookable service packages; appointment booking |
| `cloudline` | Dark hosting / SaaS, sky blue | Console look, uptime pill, node stats; products as pricing plans (features from `tags`); demo request |
| `apothecary` | Pharmacy, teal | Trust badges; product grid; prescription request form |

The six newer designs live in `components/TemplateKits.tsx` (`KitHero`, `KitProducts`, `KitContact`), chosen from `website_templates.config`
fields `hero`, `layout` (`grid`/`table`/`menu`/`services`/`plans`) and `enquiry` (`quote`/`table`/`booking`/`demo`/`prescription`).
Enquiries are saved by `sendStoreEnquiryAction` (zod + 10/hour/IP) to **`sky_store_enquiries`** (migration 042).
`/stores` lists every live store and the design gallery.
`pickTemplate()` chooses one from the business type, platforms and product category; the owner can switch at any time.

## Seeds
`db/seeds/020_storefront_demo_polish.sql` — demo only: Halo Decor's hero image becomes its walnut lamp.

## Testing notes
Verified end-to-end in a browser (desktop + phone): new account with uploaded logo + product photo; generated logo + "add products later";
existing-email error; welcome toast → "Love it" → `/engine`; change design → Midnight. Demo stores: `/store/halo-decor`, `/store/voltride`,
`/store/lumen-wellness`, `/store/kabir-exports`, `/store/neha-digital`.

## Business types (step 1)
`/start` reads the directory (`sky_business_types`, see `docs/modules/business.md`); if that table is empty it falls back to
the PHP `business_modules`. `?type=` accepts a directory slug or a legacy `module_key`, and overrides an older saved draft
(except when resuming after Google sign-in). `submitWizardAction` resolves the slug with `businessTypeForWizard()` — the type's
`module_key` still links `user_modules`, its sector's `legacy_category` drives copy, its template drives the storefront.


## Storefront design system (themes, tokens, fonts, live editor)
Final look of `/store/<slug>` = `TEMPLATE_DEFAULTS[slug]` ← `website_templates.config` (JSON) ← the owner's **tokens**
(`sky_storefront_themes.tokens`) — merged in `themeFor()` (`src/features/storefront/theme.ts`).

| Table | Purpose |
|---|---|
| `website_templates` (legacy, insert-only) | Template name/slug/preview/`config` JSON. 10 premium minimal designs added by `db/seeds/076_storefront_themes.sql`: mono, editorial, luxe, swiss, pastel, brutal, nordic, gallery, kraft, neon (on top of the 12 earlier ones). |
| `sky_storefront_themes` (migration 056) | One row per storefront (`website_id` = `user_websites.id`): `tokens` JSON, copies of `heading_font`/`body_font`. No row = template defaults. |
| `sky_fonts` (056 + seed 076) | Google Fonts the editor offers (34, categories sans/serif/display/mono/script). Add a row to offer a new font — no code change. |

- **Tokens** (`tokens.ts`, validated by `parseTokens()` — unknown keys/values dropped): `bg ink accent soft`, `radius`, `density`, `button` (solid/pill/outline/underline/brutal), `imageRatio`, `header` (6 styles), `hero` (12 styles), `productLayout` (grid/list/masonry/carousel/index/bleed), `headingFont`, `bodyFont`, `headingCase`, `storyStyle`, `testimonialStyle`, `faqStyle`, `contactStyle`. `PALETTES` = 12 colour presets (plus free colour pickers).
- **Fonts** (`fonts.ts`): 34-font list + 14 heading/body pairings. Only the fonts in use are loaded, via one `<link>` built by `googleFontsHref()` (rendered in `StoreFrame`).
- **Rendering:** `components/Variants.tsx` has `StoreHeader` (6 headers), `NewHero` (8 new heroes), `ProductsVariant`, `StoryVariant`, `TestimonialsVariant`, `FaqColumns`, `ContactVariant`; `StoreSections` picks them from the theme. Industry kits (`TemplateKits.tsx`) keep priority for their own templates. `storefront.css` turns `data-btn / data-density / data-ratio / data-case` on `.s-root` into button, spacing, image-ratio and heading-case styles.
- **Editor** (`/engine/storefront`, `StorefrontEditor.tsx`): tabs Designs · Style · Fonts · Text & hero · Sections · Contact; right side is an iframe of `/store/<slug>/preview` (owner-only) fed by `postMessage` — same `StoreFrame`/`StoreSections` as the public store, desktop/tablet/phone widths, nothing saved until **Save**. *Reset to template* deletes the tokens row; picking another design also clears tokens (content stays). Save is `saveStorefrontAction` (tokens validated server-side).
- Quick design switch on the store itself (`changeDesignAction`) also clears the tokens row.

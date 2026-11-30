# Engine — entrepreneur back office (`/engine`)

The YOU-side workspace where an entrepreneur runs their business. Signed-in entrepreneurs only
(`getEngine()` → `requireRole("entrepreneur")`; everything is scoped to `eb_vendor_list.id`).

## Layout
- `src/app/engine/layout.tsx` → `features/engine/shared/EngineShell.tsx` (client): night sidebar (desktop), top bar with the
  **Stage ↔ Engine** switch (Stage opens `/store/<subdomain>` in a new tab), unread-message bell, phone bottom nav
  (Dashboard · Orders · Products · Chat · More sheet).
- `features/engine/shared/`: `context.ts` (`getEngine`, `engineUid`, `ActionResult` + `ok/fail`, `myCategories`, `unreadTeamMessages`),
  `ui.tsx` (PageHeader, Panel, StatCard, Sparkline, ProgressBar, QuickLink, table classes), `client.tsx` (`useActionToast`,
  `SubmitButton`, `CopyButton`), `Charts.tsx` (AreaChart), `ImagePicker.tsx`.

## Pages → code → tables
| Route | Code (`src/features/engine/…`) | Tables | Actions |
|---|---|---|---|
| `/engine` dashboard | `dashboard/queries.ts`, `orders/queries.ts` | order_list, order_items, product_list, eb_meetings, eb_suppliers, user_registrations, user_marketplace | — |
| `/engine/brand` | `brand/*` | eb_vendor_list (business_*, socials, logo/banner, profile_completion_percentage) | `saveBrandAction` |
| `/engine/products`, `/new`, `/[id]` | `products/*` | product_list (`eb_vendor_id`), product_image, category_list (own categories via `eb_vendor_id`) | `saveProductAction`, `toggleProductAction`, `deleteProductAction` (soft: `delete_flag`) |
| `/engine/pricing` | `products/PricingTable.tsx` | product_list.price / reg_price / **cost_price** / prfit | `savePricesAction` |
| `/engine/storefront` | `storefront/*` | user_websites (`settings` JSON = `StorefrontSettings`, template_id, subdomain, is_published), website_templates | `saveStorefrontAction`, `createStorefrontAction` |
| `/engine/orders`, `/[code]` | `orders/*` | order_list, order_items, order_status_log, order_tracking | `advanceOrderAction` |
| `/engine/suppliers` | `suppliers/*` | eb_suppliers, eb_purchase_orders | `saveSupplierAction`, `deleteSupplierAction`, `createPOAction`, `advancePOAction` |
| `/engine/ideas` | `ideas/*` (dnd-kit board) | eb_ideas | `saveIdeaAction`, `moveIdeaAction`, `deleteIdeaAction`, `promoteIdeaAction` |
| `/engine/documents` | `documents/*` | registration_types, user_registrations, eb_vendor_list (gstin, pan, aadhaar + images) | `applyRegistrationAction`, `saveKycAction` |
| `/engine/team` | `team/*` | user_advisors, operations_advisors, eb_meetings, eb_messages | `assignAdvisorAction`, `bookMeetingAction`, `cancelMeetingAction`, `sendMessageAction` |
| `/engine/growth` | `growth/*` | marketplace_integrations, user_marketplace, ad_campaigns, funding_options, user_funding | `connectMarketplaceAction`, `disconnectMarketplaceAction`, `createCampaignAction`, `setCampaignStatusAction`, `applyFundingAction` |
| `/engine/learn` | page only | tutorials, user_websites (business feed via `listStorefronts`) | — |
| `/engine/billing` | `billing/*` | subscription_plans, eb_vendor_list.subscription_*, eb_messages | `requestPlanAction` |
| `/engine/settings` | `settings/*` | eb_vendor_list (name, mobile, password, google_id) | `saveAccountAction`, `changePasswordAction` |

## Rules this module follows
- Orders: an entrepreneur sees any order containing their products. They can change `order_list.status` only when **every**
  item is theirs (mixed-seller orders are handled by Sky operations). Transitions follow `NEXT_STATUS` in
  `features/orders/status.ts`; shipping requires a tracking id. `order_status_log.status` stores the **numeric code as a
  string** ("3"), `created_by` = eb_vendor_list.id.
- Revenue excludes cancelled/returned orders (status 5, 6) and counts only the entrepreneur's line items.
- `eb_messages.staff_id` = `operations_advisors.id` of the advisor who wrote it (NULL = "Sky team").
- Plan upgrades: no online subscription payment yet — `requestPlanAction` records a "Plan change request: X [plan_id]"
  message for the team, who activate the plan in Admin. Free trial = `subscription_id LIKE 'TRIAL%'`.
- Meeting times are entered as IST wall-clock (9 AM–9 PM, ≥30 min ahead).
- Uploads go through `saveUpload()` into `storage/uploads/{brands,products,storefronts,documents,kyc}/<uid>/…`.

## Schema added
- `db/migrations/030_engine_cost_price.sql` — `product_list.cost_price DECIMAL(12,2) NULL` (landed cost for margins).

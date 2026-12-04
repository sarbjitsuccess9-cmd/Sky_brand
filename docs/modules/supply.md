# Supply network, pipelines, automation services, warehousing

Routes: `/engine/supply` (entrepreneurs) · `/seller/supply` (B2B `vendor` + `retailer` sellers) · `/warehousing` (public). Same UI for both hosts
(`src/features/supply/components/SupplyApp.tsx`, themed by `components/theme.ts`); tabs via `?tab=network|connections|pipelines|services|warehouse`.
Members are `(role, id)`: entrepreneur = `eb_vendor_list`, vendor = `vendor_list`, retailer = `b_vendor_list`. `currentMe()` (`me.ts`) resolves the signed-in member + plan.

## Code
- `queries.ts` — reads. `MEMBERS` = one derived table over the 3 member tables (explicit `COLLATE utf8mb4_unicode_ci` on `vendor_list` text, which is `general_ci`).
  **`listSuppliersForBrand(ebVendorId)`** → `BrandSupplier[]` (B2B sellers + businesses with B2B-channel/MOQ products, each with those products, rating, `connected` flag). Used by the MLM business builder.
- `actions.ts` — all server actions (zod, session-scoped). `load.ts` — page data. `types.ts` — client-safe types.
- Payments: `src/features/payments/handlers/automation_service.ts` and `warehouse.ts` (`quote` = server price, `fulfil` = mark paid). Buttons use `PayButton`; without Razorpay keys they record an offline payment and the team calls.

## Rules
- **Pipeline builder + reorder rules: Ascend and above** (`planAtLeast(plan, "ascend")`; sellers: `vendor_list.plans` / `b_vendor_list.subscription_type` mapped basic→spark, trial→ignite, premium→ascend, enterprise→summit). Below that: preview + upgrade / call / chat. Enforced in the actions too.
- **Automation service payment**: the lister sets `payment_timing`. "After" is honoured only when the provider is Sky Brand AND the buyer is Summit+; everything else is paid before (GST 18%).
- **Ratings**: one per rater per target (`sky_ratings` unique key). Suppliers need an accepted connection; services need a non-cancelled order.
- **Warehousing**: first-month rent is payable (`purpose "warehouse"`); the team confirms the quote. "Warehousing available near you" = same city, or pincode shares the first 3 digits.

## Tables (db/migrations/055_supply.sql)
| Table | Purpose |
|---|---|
| `sky_supply_connections` | from→to request (`relation` supplier/buyer/service/partner, `status` pending/accepted/declined). Unique per direction pair. |
| `sky_supply_messages` | thread per connection (`read_at` for unread counts). |
| `sky_ratings` | `target_type` supplier/agent/service/consultant, `target_role`+`target_id`, `stars` 1–5, comment. |
| `sky_pipelines`, `sky_pipeline_steps` | a member's chain; steps ordered by `position`; `kind` supplier/warehouse/me/channel/customer/automation; `ref_type`+`ref_id` link to a connection / store / channel key / service; `config` JSON (note…). |
| `sky_reorder_rules` | per product: `reorder_point`, `reorder_qty`, `supplier_connection_id`. Unique per owner+product. (Nothing auto-orders yet — see gaps.) |
| `sky_automation_services` | catalogue: `provider_type` sky/member, price, unit, `payment_timing`, `status` live/hidden. |
| `sky_service_orders` | `payment_status` unpaid/pending/paid/pay_after/refunded, `status` requested→accepted→in_progress→delivered/cancelled, `payment_id` → `sky_payments`. |
| `sky_stores`, `sky_store_contacts` | Sky warehouses/stores + contact people (UNIQUE store+role). |
| `sky_warehouse_bookings` | space, months, goods, `est_amount` (rate × sq ft × months), status requested→quoted→confirmed→active/ended/cancelled. |

## Seeds
- `075_supply.sql` (reference, live-safe): Kewal Park warehouse (Kewal Park, Azadpur, New Delhi 110033; approx lat/lng) + **placeholder contacts "(to be updated)"** (warehouse.kewalpark@skybrand.in, dispatch.kewalpark@skybrand.in, phone NULL) + 12 Sky automation services.
- `085_demo_supply.sql` (demo only, registered in `DEMO_SEEDS`; also guarded by the Halo Decor demo account): connections, messages, ratings, a pipeline, member services/orders, a booking, B2B channel rows for demo seller products 601–603.

## Not done yet
Admin screens for staff (fulfilling Sky service orders, quoting bookings, editing store contacts); auto-purchase from reorder rules; seller plan has no real purchase flow (mapped from legacy fields).

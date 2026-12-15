# Coupons, plan grants & plan-expiry payments (`src/features/coupons`)

Workstream PX. One coupon engine for every payable thing (plans, renewals, shop orders, courses, webinars, Sky Ads credit), private offer links that can **grant a plan for N days** or give **the first N months free**, and a renewal flow that downgrades a plan after its grace days and restores it on payment.

## Routes
| Route | What |
|---|---|
| `/admin/coupons` (+ `/new`, `/[id]`, `/export`) | List + stats, create one or **bulk-generate** (batch, prefix, CSV export), edit, who-qualifies preview, claims (assign to a person), redemptions |
| `/admin/coupons/links` | Offer links: coupon to claim / plan for N days / first N months free; for anyone, one person (e-mail, mobile or id) or a segment |
| `/admin/coupons/grants` | Grant a plan by hand, extend (+days), revoke; everyone on a trial / free period |
| `/admin/coupons/expiry` | Ending soon, in grace, downgraded; override (extend, restore, downgrade now); settings; **Run the expiry job now** |
| `/admin/coupons/reports` | Totals, daily chart, by coupon / scope, A/B (campaign + variant), referral owners, abuse watch |
| `/c/[token]` | Public offer page: asks to sign in or sign up (`next=` brings them back), then claims |
| `/engine/billing/renew` | Renewal checkout: pick plan + cycle, coupon box, `PayButton purpose="plan_renewal"` |
| `/engine/billing/receipt/[id]` | Printable GST receipt for a paid plan payment |
| `/engine/billing` | Coupon box (ref `*` = any plan), per-plan discounted price, Renew button, receipts |
| `/cart?coupon=CODE`, `/engine/billing?coupon=CODE` | Pre-fill a code (server still validates) |

Admin access: `requirePermission("coupons", …)` (new RBAC module `coupons`, seed 109 copies the `plans` role grants). Every change calls `audit()`; the module is behind flag `coupons`.

## Tables (migrations 111, 112; seed 109 — additive only)
- `sky_coupons` — code (unique), `kind` percent|flat|free_days|upgrade, value, `max_discount`, `min_amount`, `upgrade_plan`, `scopes` CSV, targeting CSVs (`plan_ids`, `category_ids`, `product_ids`, `user_types`, `states`), `first_purchase_only`, `usage_limit`, `per_user_limit`, `used_count`, `starts_at`/`expires_at`, `stackable` + `stack_group`, `priority`, `auto_apply`, `claim_required`, referral owner (`owner_role/owner_id/owner_percent`), `campaign`, `variant`, `batch_id`, `status`, `deleted_at`.
- `sky_coupon_batches`, `sky_coupon_claims` (assigned/link-claimed coupons), `sky_coupon_attempts` (every try, for abuse watch + rate limit).
- `sky_coupon_redemptions` — unique per `(coupon, user_role, user_id, scope, ref)`; `status` reserved → applied | void; `discount`, `extra_days`, `base_amount`, `commission`, `payment_id`/`order_id`.
- `sky_coupon_links`, `sky_coupon_link_uses` — offer links and who claimed (a person claims a link once).
- `sky_plan_grants` — a plan given for a period (`link`/`admin`/`free_months`), remembers `prev_plan`/`prev_sub_id`/`prev_start`/`prev_end`, `after_action` revert|ask_pay, `extended_days`, status active|ended|converted|revoked.
- `sky_plan_lapses` — one row when a plan was downgraded after grace (`ended_on`, `grace_until`, `downgraded_to`, `restored_at`, `restored_payment_id`).

Legacy columns untouched. Plan state stays in `eb_vendor_list` (`sky_plan`, `subscription_plan` via `legacyPlanEnum()`, `subscription_id`, start/end). `subscription_id` markers added: `LAPSED-EBUS<id>`, `GRANT<grantId>-EBUS<id>`, `FREE-GRANT<grantId>-EBUS<id>`.

## Coupon rules (`core.ts`, `apply.ts`)
- **Scopes:** `plan_purchase`, `renewal`, `shop_order`, `course`, `webinar`, `ads_credit`. Payment purposes map in `types.ts → PURPOSE_SCOPE` (`subscription_cycle`/`plan` → plan_purchase, `plan_renewal` → renewal, `course`, `webinar`, `ad_wallet` → ads_credit). Ref `*` means any plan.
- **Kinds:** percent (optional cap), flat, `free_days` (extra access days on the plan payment), `upgrade` (pay for one plan, get a higher one for that period).
- **Stacking:** two coupons combine only if both are `stackable` and in different `stack_group`s. Percents apply one after the other on what is left. Priority orders them.
- **Limits:** global, per person, first-purchase-only, minimum amount, date window, claim-required (must be assigned or claimed through a link), auto-apply (shown pre-applied). Attempts are logged; `coupon_rate_limit` (default 12 per 10 min) blocks guessing.
- **Reservation:** applying reserves a redemption; paying turns it `applied` and bumps `used_count`; abandoned reservations expire (`expireStaleReservations`). A used code can't be used twice by the same person where `per_user_limit` says so.
- **Server only:** `startPayment` (payments/server.ts) prices the basket with the coupon hook; the browser amount is a hint. If a coupon makes the total 0, the payment is recorded as paid and fulfilled at once.
- **Shop:** `orders/pricing.ts → priceCart` adds DB coupons (the built-in SKYFIRST stays); `orders/actions.ts` records redemptions inside the order transaction and refuses an exhausted coupon.
- **Referral owner:** `owner_*` + `owner_percent` attribute a commission on each applied redemption (reported, paid by the owner's own flow).

## Links & grants (`links.ts`, `grants.ts`)
- A link has an audience (anyone, one person, segment: plans / states / joined within N days), `uses_limit`, a window, and a status (active, paused, revoked).
- **Coupon link:** adds the coupon to the person's claims; it shows in their coupon box.
- **Grant link / hand grant:** the plan runs for N days from today. `revert` brings back their old plan and dates when it ends; `ask_pay` starts the normal ending reminders + grace + downgrade. Extend and revoke from the grants page.
- **First N months free:** the member picks a plan (or the link locks one). Only for accounts with no paid plan and no earlier free grant, and never a downgrade from a higher plan. When it ends it behaves like `ask_pay`.
- Notifications: `plan.granted`, `plan.grant_extended`, `plan.grant_over`.

## Expiry (`expiry.ts`, job `plans.expiry`)
1. Reminders (3 days, 1 day, ended) come from the notification sweep; their link is `/engine/billing/renew?plan=…`.
2. Banner `PlanExpiryBanner` shows from `plan_banner_days` (default 7) before the end, and "plan has ended" after a downgrade. It is mounted in the Engine layout (hidden on the renew page) and renders nothing for sellers / network members (it only reads `eb_vendor_list`).
3. `runPlanExpiry()` (job `plans.expiry`, hourly): ends due grants (revert / ask_pay), then downgrades plans ended more than `plan_grace_days` (default 3) ago to `plan_downgrade_to` (default `starter`) — writes `sky_plan_lapses`, sets `LAPSED-` marker, notifies `plan.lapsed`, emits an event. Negotiated plans (Empire) are never downgraded.
4. Paying `plan_renewal` (or any plan payment) calls `afterPlanPayment` → closes the lapse (`restored_at`) and the plan is back; a renewal of a still-active plan extends from its end date.
5. Staff overrides on `/admin/coupons/expiry`: extend, restore, downgrade now.
Flags: `coupons`, `plan_auto_downgrade` (turns the downgrade step off), `plan_expiry_banner`. Settings: `plan_grace_days`, `plan_downgrade_to`, `plan_banner_days`, `coupon_rate_limit`.

## Payments purpose
`plan_renewal` (`<plan_id>:<monthly|halfyearly|yearly>`, handler `payments/handlers/plan_renewal.ts`): `quote()` prices from `sky_plan_details` + coupons and **refuses non-entrepreneur payers**, so seller and network panels are not affected. No Razorpay keys → offline-request path (`offline_pending` + callback); admin **Mark paid** at `/admin/support/payments` runs fulfilment once.

## Wiring outside this folder
payments `types.ts` / `server.ts` / `fulfil.ts` / `PayButton.tsx` / handlers `subscription_cycle`, `plan`, `plan_renewal`; `admin/modules.ts` (module + nav); `automation/jobs.ts` (`plans.expiry`); `notifications/templates.ts` + `sweep.ts`; `orders/pricing.ts` + `actions.ts`; `shop/components/useRepricedCart.ts`; `engine/billing/page.tsx`; `engine|seller|network` layouts (banner).

# Setup gate, merchant gateways, upcoming sales

## Mandatory setup gate (`/engine/setup`)
- `src/features/engine/setup/complete.ts` — pure `isSetupComplete(me, rows)` / `setupDone(rows)`. Derived from data: business name, business type (`business_category`), idea (`business_subcategory` or preference.idea), country+state, ≥1 active `user_modules`, mobile (≥8 digits). `/start` wizard and legacy profiles already satisfy it.
- `src/app/engine/layout.tsx` runs the gate: incomplete → redirect to `/engine/setup` and render a bare shell (no Engine nav). `src/proxy.ts` sets the `x-sky-path` request header (layouts can't see the path); without it the layout renders the stepper in place.
- Stepper `components/SetupFlow.tsx`: idea → type (smart suggestions via `suggestTypeSlugs`) → brand (+ upload or generated mark) → where → platforms → phone. `actions.ts`: `saveSetupStepAction(step, data)` (zod, writes the same columns/tables as the wizard) and `finishSetupAction()` (creates the `user_websites` row from the sector template, advisor + hello, sets cookie `sky_welcome` → `WelcomeToast`, redirects to `/engine`).

## Merchant payment gateways (`/engine/gateways`)
- Table `sky_merchant_gateways` (one row per business+gateway; secrets AES-256-GCM in `secret_enc` / `extra_enc`, key from `GATEWAY_ENCRYPTION_KEY` or `SESSION_SECRET`; only `secret_last4` is ever shown). `sky_gateway_orders` records payments taken on a merchant account.
- `adapters/{razorpay,cashfree,paytm}.ts`: `createOrder`, `verifyPayment` (HMAC / status call), `verifyKeys` (Razorpay `GET /payments?count=1`, Cashfree order lookup, Paytm ₹1 initiate), `verifyWebhook`. Status: `verified`, `invalid` (gateway rejected) or `saved` (couldn't reach the gateway).
- Webhooks: `/api/gateways/<name>/webhook?k=<webhook_token>`.
- `storeCheckout.ts`: `storeGateway`, `startStorePayment`, `confirmStorePayment`, `isStoreOrderPaid`, plus the Razorpay hooks the shared checkout uses (`merchantRazorpayOwnerForItems`, `startMerchantRazorpay`, `verifyMerchantRazorpay`, `anyMerchantRazorpay`) — wired into `placeOrderAction` / `verifyRazorpayAction` in `src/features/orders/actions.ts`.

## Subscription products
`sky_product_billing(product_id, cycle, price, trial_days)`. `components/BillingCycleFields.tsx` posts `billing_cycle`, `billing_price`, `billing_trial_days`; `billing.ts`: `saveProductBilling(ownerId, productId, fd)`, `getProductBilling`, `getBillingFor(ids)`; `billing-label.ts`: `billingLabel()`.

## Upcoming sales
`sky_sales` + `sky_sale_entries` (pending/approved/rejected; `auto_approve` per sale). Admin `/admin/sales`, `/admin/sales/[id]`; owners `/engine/sales`, `/seller/sales` (`SalesBoard`); public `/sales`. `queries.ts`: `saleBadgesFor(productIds)` + `<SaleBadge>` for product tiles. Seed `080_sales.sql` (relative dates).

## Plan gate (own payment gateway)
Connecting a business's OWN gateway (Razorpay / Cashfree / Paytm) needs the Summit plan or higher (`ownGatewayAllowed()` in `src/features/gateways/access.ts`). Below Summit: `/engine/gateways` shows an upgrade/call/chat panel, `saveGatewayAction` and `setDefaultGatewayAction` refuse, and `getDefaultGatewayCreds()` returns null so the shared checkout falls back to Sky's checkout / cash on delivery. Saved gateway rows are kept (paused) and switch back on at Summit+. Orders already created on a merchant gateway can still be verified after a downgrade.

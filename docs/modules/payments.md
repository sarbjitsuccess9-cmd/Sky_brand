# Payments (`src/features/payments`)

One table, one button, one handler per thing you can pay for.

| Piece | File |
|---|---|
| Contract (purposes, `PayInput`, `Quote`) | `types.ts` |
| Core: `startPayment`, `markPaid`, `fulfilPayment`, queries | `server.ts` |
| Handler registry (one module per purpose) | `fulfil.ts`, `handlers/<purpose>.ts` |
| Client actions (`createPaymentAction`, `verifyPaymentAction`, staff `adminMarkPaidAction`) | `actions.ts` |
| Button (Razorpay checkout or offline) | `components/PayButton.tsx` |
| Staff screen | `/admin/support/payments` |

## Use it
```tsx
<PayButton input={{ purpose: "subscription_cycle", refId: "ignite:yearly", amount: 29990, gstPercent: 18, description: "Ignite — 12 months" }} label="Pay & activate" />
```
- **The browser's amount is only a hint.** If the handler exports `quote(refId, payer)` the server prices it (and can refuse); always export `quote` for new purposes.
- Razorpay keys set → checkout; no keys → an `offline_pending` row + a call-back for the billing team; staff press **Mark paid** → handler runs.
- `fulfil(refId, payment)` runs **once** (`sky_payments.fulfilled_at`); if it throws, `fulfilled_at` is cleared and the payment shows "Not activated yet" with an **Activate again** button.

## Purposes
`plan` (one month) · `subscription_cycle` (`<plan_id>:<monthly|halfyearly|yearly>`) · `expert_session` · `course` · `webinar` (held seat at a paid event, `webinar_registrations.id`) · `agent_setup` · `lead_pack` · `automation_service` · `warehouse` · `mlm_order` · `mlm_plan` · `ad_wallet` (Sky Ads wallet top-up, `sky_ad_topups.id`; see keywords-ads.md) · `plan_renewal` (Engine renewal, `<plan_id>:<cycle>`; coupons + expiry in coupons.md). Coupons are applied centrally in `startPayment` (`PURPOSE_SCOPE`). Add one: extend `PaymentPurpose`, `PURPOSES` (server.ts), `HANDLERS` (fulfil.ts), add `handlers/<purpose>.ts`.

## Tables (`db/migrations/057_payments_support.sql`)
- `sky_payments` — `purpose`+`ref_id` = what, `payer_role`+`payer_id` = who, `amount` (before GST), `gst_percent`, `total`, `mode` razorpay|offline, `status` created|paid|failed|offline_pending|refunded, `fulfilled_at`, `meta`.
- `sky_plan_subscriptions` — Engine plan history: `kind` free|paid|admin, `starts_on`/`ends_on`, `payment_id`.

## Engine plans & cycles (`src/features/engine/billing/plan.ts`)
`CYCLES`: monthly (pay 1×), 6 months (pay 5×), yearly (pay 10×). `cyclePrice()` gives amount, GST (18%), total, per-month, savings. Paying the **same active plan** extends from its current end date; a different plan starts today. Free months (Ignite 2, Ascend 1) start once per plan from `FreePlanButton`. Real plan = `eb_vendor_list.sky_plan`; legacy `subscription_plan` gets `legacyPlanEnum()`.

## Going live with Razorpay
**Where the keys go:** only in `.env.local` (never in chat, git or the admin UI), then restart `npm run dev` / the server.
```
RAZORPAY_KEY_ID=rzp_test_xxxxxxxx        # rzp_live_… when you go live
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=xxxxxxxx         # you choose it in step 2
```
1. **Test keys first:** Razorpay Dashboard → switch to *Test Mode* → Account & Settings → API Keys → Generate. Every pay button then shows a **Test mode** badge and nothing real is charged.
2. **Webhook:** Dashboard → Settings → Webhooks → Add: URL `https://<your-domain>/api/payments/webhook` (needs a public https URL — use a tunnel such as ngrok locally), a secret of your choice (= `RAZORPAY_WEBHOOK_SECRET`), events `payment.captured`, `order.paid`, `payment.failed`. The webhook is the safety net when a customer pays but closes the tab: it checks the signature **and** that amount/currency match, then marks the payment paid exactly once (the handler never runs twice).
3. **Self-test:** Admin → Support & payments → Payments → **Test a ₹1 payment** (shown only when keys exist; the card also shows which of the three variables are set).
4. **Test payments:** card `4111 1111 1111 1111`, any future expiry, any CVV, OTP `1234`/any; UPI `success@razorpay` (success) or `failure@razorpay` (failure).
5. **Go live:** complete Razorpay KYC → generate *Live* keys → replace the three values → restart. The badge disappears. Do one real ₹1 test, then refund it from the Razorpay dashboard.

**Fallback:** without keys every pay button records an offline payment and opens a call-back for the billing team; staff press *Mark paid* and the plan/session/course activates. Shop checkout offers Cash on Delivery, courses show "our team will call".

**Coverage (all use Razorpay when keys exist):** shop checkout (`orders/actions.ts`), Sky Academy (`learn/actions.ts`), and `PayButton` for plans and billing cycles, expert sessions, lead packs, agent set-up fees, automation services, warehouse bookings, MLM shop orders and the MLM programme bill. Funding and franchise ordering have no payable step yet — when they get one, use `PayButton` with a new purpose.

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
`plan` (one month) · `subscription_cycle` (`<plan_id>:<monthly|halfyearly|yearly>`) · `expert_session` · `course` · `agent_setup` · `lead_pack` · `automation_service` · `warehouse` · `mlm_order` · `mlm_plan`. Add one: extend `PaymentPurpose`, `PURPOSES` (server.ts), `HANDLERS` (fulfil.ts), add `handlers/<purpose>.ts`.

## Tables (`db/migrations/057_payments_support.sql`)
- `sky_payments` — `purpose`+`ref_id` = what, `payer_role`+`payer_id` = who, `amount` (before GST), `gst_percent`, `total`, `mode` razorpay|offline, `status` created|paid|failed|offline_pending|refunded, `fulfilled_at`, `meta`.
- `sky_plan_subscriptions` — Engine plan history: `kind` free|paid|admin, `starts_on`/`ends_on`, `payment_id`.

## Engine plans & cycles (`src/features/engine/billing/plan.ts`)
`CYCLES`: monthly (pay 1×), 6 months (pay 5×), yearly (pay 10×). `cyclePrice()` gives amount, GST (18%), total, per-month, savings. Paying the **same active plan** extends from its current end date; a different plan starts today. Free months (Ignite 2, Ascend 1) start once per plan from `FreePlanButton`. Real plan = `eb_vendor_list.sky_plan`; legacy `subscription_plan` gets `legacyPlanEnum()`.

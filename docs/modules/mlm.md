# MLM network (`/network`, `/admin/mlm`)

Members = `m_vendor_list` (PHP `distributor/`). The PHP counters in that table (`left_id`, `total_left_count`, `available_balance`…) are **not touched**; the new app's tree, legs and wallet live in the `mlm_*` tables below.
Code: `src/features/mlm/*` · routes `src/app/network/*`, `src/app/admin/(panel)/mlm` · payment handler `src/features/payments/handlers/mlm_order.ts`.

## The rule (`payout.ts`, pure — the single source of truth)
**Money legs.** Every MLM product (`sky_product_channels`) defines `mlm_binary_value`, `mlm_direct_income`, `mlm_spill_income` (the old `mlm_commission` / `mlm_direct_bonus` are the fallback and are kept in sync by the admin form). Legs count money, not people.
1. **Binary:** when a counted order is paid, the product's binary value (× qty) is added to the leg of **every upline** on the side the buyer sits (placement; unlimited depth).
2. **First pair 1:2 (or 2:1) by money:** the moment one leg holds at least twice the other, the smaller leg's money is paid and the bigger leg gives up double. After that **every pair is 1:1** by money; leftover carries on the stronger side.
3. **Direct income:** the bought product's direct amount, paid to the member who **recruited** the buyer (sponsor) on the buyer's first counted order — placement is irrelevant.
4. **Spill income:** the product's spill amount, paid to the recruiter for recruits **after their first two directs** (`spill_after_directs`, by sign-up order) and only once the recruiter's first pair exists (released automatically when the pair forms). IDs recruited by someone else pay no spill. The first two directs get direct income only.
5. **Personal purchases** ("buy for myself", `mlm_orders.purpose = personal`) create orders and tracking but **no volume or commission** (`mlm_plan_settings.personal_counts = 0`; staff can switch it on). Joining orders (`purpose = join`) and orders sent to someone else (`team`) count.
Worked example (shown on /network with these numbers): Product 1 ₹2,800 (binary 500 · direct 100 · spill 100), Product 2 ₹4,800 (800 · 200 · 200). Left: two Product 1 (both your directs) = 1,000. Right: two Product 2 + one Product 1 (one Product 2 is your direct) = 2,100 → first pair pays **1,000**, 100 carries right; direct **400**; spill **200** (your third direct) → **1,600**. Proof: `payout.ts` → `workedExample()`; engine: `engine.ts` → `runOrderCommission` (idempotent per order via `mlm_order_runs`, spill released by `settleSpill`).
Plan rules (`mlm_plan_settings`, Admin → MLM network → Plan rules): first pair ratio, **`pay_on`** (`small` default = the first pair pays on the smaller leg's money, same default as mlmbiz; `large` = on the bigger leg's money — in the worked example that pays 2,000 instead of 1,000; staff-editable until the owner confirms), spill-after-N-directs, daily cap + over-cap rule (carry/flush), direct on/off, spill on/off, placement auto|manual, personal-counts, leader-coupon limits. `plan_type` binary is calculated; unilevel/matrix/hybrid are reserved labels. Fork I's mlmbiz template `sky-products-money-legs` implements the same rules for brand-run plans; if the two ever diverge, `payout.ts` is the reference for Sky's own network.

## Flow
1. Sign-up needs a **sponsor referral ID** (only the very first member joins without one). `createNetworkMember` → `ensureNode`: placed under the sponsor on the chosen side at the outermost free seat (spillover). With `placement = manual` the member **waits**; the sponsor drags them onto an open seat in `/network/tree` (dnd-kit; tap a seat is the fallback) → `placeMemberAction` → `placeWaitingMember` (checks: joined with my ID, still unplaced, seat inside my downline, seat free). Unplaced buyers are auto-placed at their first paid order.
2. **Share by product** `/network/share`: pick a product → link + QR `…/signup?as=network&sponsor=<ID>&product=<productId>`. The sign-up form (also reachable without a link) has a product chooser; sign-up creates the joining order (`orders.ts → createJoinOrder`, purpose `join`) and lands on the order page to pay. Binary/direct/spill are worked out when payment is confirmed.
2b. Shop `/network/shop`: **MLM products** only (`channel = mlm_special`, approved; single/combo/kit/service, no MOQ) — the repurchase showcase was removed. Checkout `placeMlmOrderAction` → `orders.ts → createMlmOrder`: deliver to me (= personal purchase) or someone else (= team order), optional coupon; creates `order_list` (`user_type 'network'`, `source 'sky_mlm'`) + `order_items` + `mlm_orders`; services get `mlm_service_tracking` rows. Prices/commission are read from the DB, never the browser. Personal orders are listed at `/network/purchases`, team/join orders at `/network/orders`.
2c. **Services** `/network/services` (`mlm_services`: lead generation, documentation, website, ad management…; price or "quote on request"; requests in `mlm_service_requests`) and **Franchise & inventory** `/network/franchise` (`mlm_franchise_models`, `mlm_inventory_packs`; orders in `mlm_franchise_orders`). Both pay through `src/features/payments` purpose `mlm_order` with refId `s<id>` / `f<id>` (handler `payments/handlers/mlm_order.ts`; order refs are plain numbers).
2d. **Coupons**: `mlm_coupons` (+ `mlm_coupon_uses`). Admin coupons (Admin → MLM → Coupons) work for all members on products, services and franchise (`applies_to`); a **leader** (team size ≥ `leader_min_team`) creates percent, team-only coupons at `/network/coupons` within `leader_coupon_max_percent` / `leader_coupon_max_active` / 90 days / 500 uses. Checked again on the server when the order is created (`coupons.ts → checkCoupon`). Coupons change what the member pays, never the binary/direct/spill amounts.
3. Commission runs **once per order** (`runOrderCommission`, one transaction, guarded by `mlm_order_runs`): when an online payment succeeds (payment purpose `mlm_order`) or staff confirm payment (COD) in Admin.
4. Withdrawals: request holds the amount immediately (wallet − amount + ledger `withdrawal`); staff approve/pay (UTR required)/reject (refund + reason). Needs KYC (`settings.mlm_require_kyc`) and UPI/bank; minimum `settings.mlm_min_withdrawal`.

## Tables (migration 051 / 052)
| Table | Purpose |
|---|---|
| `mlm_nodes` | One row per placed member: sponsor, parent, side `L/R`, depth, state/city (for the states map), status. `uq_slot` = one child per side. |
| `mlm_closure` | Every (ancestor, descendant) pair incl. self; `leg` = side of the ancestor. Whole left team of X = `ancestor_id = X AND leg = 'L'`. |
| `mlm_leg_volume` | Per member: `*_total` (ever credited), `*_carry` (not matched yet), `matched_total`. |
| `mlm_wallets` | `balance` (withdrawable), `total_earned`, `withdrawn`. |
| `mlm_ledger` | Every movement: `leg_credit` (volume only), `match_payout`, `direct_bonus`, `withdrawal`, `withdrawal_refund`, `adjustment` (staff, `created_by`). Source order + buyer for audit. |
| `mlm_order_runs` | Marks an order as commissioned (idempotency) + totals. |
| `mlm_orders` | MLM shop order metadata (kind mlm/repurchase, deliver self/other, expected commission). |
| `mlm_withdrawals` | Requests with bank snapshot, status, UTR, processed_by. |
| `mlm_service_tracking` | Step/status/note for service items; shown on the member's order page. |
| `mlm_plan_settings` | The plan rules above (one active row `sky_binary`): first_pair_ratio, spill_after_directs, personal_counts, leader coupon limits… |
| `mlm_services` / `mlm_service_requests` | Service catalogue (price NULL = quote) and member requests (status, payment, staff note). |
| `mlm_franchise_models` / `mlm_inventory_packs` / `mlm_franchise_orders` | Franchise models, stock packs and their orders (`kind` model|inventory, address, coupon, payment). |
| `mlm_coupons` / `mlm_coupon_uses` | Coupons (percent|flat, max, min order, validity, usage + per-member limits, `applies_to` SET, issued_by admin|leader, `team_only`) and one row per redemption. |
Column additions (migration 064; `pay_on` in 065): `sky_product_channels.mlm_binary_value / mlm_direct_income / mlm_spill_income`; `mlm_leg_volume.first_pair_done / first_pair_at`; `mlm_orders.purpose (join|team|personal) / coupon_code / discount`; `mlm_order_runs.counted / pair_total / spill_total`; `mlm_ledger.kind` gains `spill_income`.
Product channel/commission fields live in `sky_product_channels` (migration 050). Settings keys: `mlm_min_withdrawal`, `mlm_require_kyc`, `mlm_support_phone`, `mlm_support_hours`.

## Pages
`/network` (plan card with the worked example, legs, wallet, states map, newest joins) · `/network/tree` (upside-down pyramid: you at the bottom, levels grow upward; zoom/pan; tap a node; open seats; drag waiting directs in) · `/network/team` (states & cities) · `/network/shop` · `/network/orders[/id]` (tracking + service progress + pay) · `/network/wallet` · `/network/support` (CallbackButton/LiveChatButton topic `mlm`) · `/network/profile`.
Also `/network/share`, `/network/services`, `/network/franchise`, `/network/purchases`, `/network/coupons`.
Staff: `/admin/mlm` (+ `/admin/mlm/catalog`: services, franchise models, inventory packs and their requests; `/admin/mlm/coupons`) — plan rules, per-product binary/direct/spill values, withdrawals, MLM orders (confirm payment → commission), approve seller-listed MLM products, service steps, member lookup + wallet adjustment.

## Demo (`SEED_DEMO=1`)
`db/seeds/078_demo_mlm.sql`: 27 members across states, 10 MLM products (incl. the two example products, ids 9120/9121), 3 MOQ products, 35 paid orders with commissions (paid under the earlier rule), 2 waiting directs. Reference data for services/franchise/packs/coupon: `db/seeds/073_mlm_catalog.sql`. Login `network@skybrand.in` / `demo1234`.

## Not here
Brand-run MLM businesses (`src/features/mlmbiz`), funding, legacy PHP payout reconciliation, unilevel/matrix/hybrid calculation.

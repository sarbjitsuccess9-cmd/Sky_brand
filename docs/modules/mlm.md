# MLM network (`/network`, `/admin/mlm`)

Members = `m_vendor_list` (PHP `distributor/`). The PHP counters in that table (`left_id`, `total_left_count`, `available_balance`…) are **not touched**; the new app's tree, legs and wallet live in the `mlm_*` tables below.
Code: `src/features/mlm/*` · routes `src/app/network/*`, `src/app/admin/(panel)/mlm` · payment handler `src/features/payments/handlers/mlm_order.ts`.

## The rule (`matching.ts`, pure)
Binary, **1:1 matching, unlimited levels**. A purchase of an `mlm_special` product credits its `mlm_commission × qty` to the left or right **leg** of every ancestor (the side the buyer sits on). Per ancestor: `payout = min(leftCarry, rightCarry)` goes to the wallet; the rest stays as carry.
Example: left 800 · right 900 → pays 800, 100 carries right; next left +100 → pays 100. Direct bonus (`mlm_direct_bonus`, optional per product) goes to the buyer's sponsor.
Plan rules (`mlm_plan_settings`, edit in Admin → MLM network → Plan rules): daily cap + over-cap rule (carry/flush), direct payout eligible, spill income eligible (off = an upline earns only from people their own team sponsored), placement `auto` | `manual`. `plan_type` binary is calculated; unilevel/matrix/hybrid are reserved labels.

## Flow
1. Sign-up needs a **sponsor referral ID** (only the very first member joins without one). `createNetworkMember` → `ensureNode`: placed under the sponsor on the chosen side at the outermost free seat (spillover). With `placement = manual` the member **waits**; the sponsor drags them onto an open seat in `/network/tree` (dnd-kit; tap a seat is the fallback) → `placeMemberAction` → `placeWaitingMember` (checks: joined with my ID, still unplaced, seat inside my downline, seat free). Unplaced buyers are auto-placed at their first paid order.
2. Shop `/network/shop`: **MLM products** (`channel = mlm_special`, approved; single/combo/kit/service, no MOQ) and **Repurchase** (`b2b` channel, bought in MOQ quantities). Checkout `placeMlmOrderAction`: deliver to me or someone else; creates `order_list` (`user_type 'network'`, `source 'sky_mlm'`) + `order_items` + `mlm_orders`; services get `mlm_service_tracking` rows. Prices/MOQ/commission are read from the DB, never the browser.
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
| `mlm_plan_settings` | The plan rules above (one active row `sky_binary`). |
Product channel/commission fields live in `sky_product_channels` (migration 050). Settings keys: `mlm_min_withdrawal`, `mlm_require_kyc`, `mlm_support_phone`, `mlm_support_hours`.

## Pages
`/network` (plan card, legs, wallet, states map, newest joins) · `/network/tree` (upside-down pyramid: you at the bottom, levels grow upward; zoom/pan; tap a node; open seats; drag waiting directs in) · `/network/team` (states & cities) · `/network/shop` · `/network/orders[/id]` (tracking + service progress + pay) · `/network/wallet` · `/network/support` (CallbackButton/LiveChatButton topic `mlm`) · `/network/profile`.
Staff: `/admin/mlm` — plan rules, withdrawals, MLM orders (confirm payment → commission), approve seller-listed MLM products, service steps, member lookup + wallet adjustment.

## Demo (`SEED_DEMO=1`)
`db/seeds/078_demo_mlm.sql`: 27 members across states, 8 MLM products, 3 MOQ products, 35 paid orders with commissions, 2 waiting directs. Login `network@skybrand.in` / `demo1234`.

## Not here
Brand-run MLM businesses (`src/features/mlmbiz`), funding, legacy PHP payout reconciliation, unilevel/matrix/hybrid calculation.

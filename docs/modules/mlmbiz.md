# MLM Business Builder (`mlmbiz`)

An entrepreneur (brand, **Summit or higher**: `planAtLeast(plan, "summit")`) designs, pays for and runs **their own**
network-marketing programme on Sky. Not to be confused with `docs/modules/mlm.md` (Sky's own platform MLM, `mlm_*` tables).
Lower plans see a preview (gallery with real examples) + upgrade / call CTA.

## Routes
| Route | What |
|---|---|
| `/engine/mlm` | Builder (9 colourful steps) until live, then the brand dashboard. Tabs `?tab=overview|members|orders|payouts|products|suppliers|plan` |
| `/m/[slug]` · `/m/[slug]/login` · `/m/[slug]/panel?tab=overview|team|shop|orders|wallet` | Member site for one programme (own cookie `mlmbiz_member`, path `/m`) |
| `/admin/mlm-programs` | All programmes, bills, status override |

Builder steps (UI in `src/features/mlmbiz/ui/` + `components/`): ① your business model (paid joining pack / subscription / buy products / free joining / mix → offers with price + PV, minimum join amount, expected members, payout settings) ② how it grows (16 building blocks + ready plans ranked by model) ③ set the earnings (presets, colour-coded Earn/Qualify/Limits controls from `PARAM_DEFS`, per-pack payouts, worked examples from `workedExamples`) ④ qualify ⑤ limits & ranks ⑥ custom bonuses ⑦ try it (dnd-kit simulator) ⑧ compliance ⑨ bill + `PayButton` (`purpose "mlm_plan"`, `refId` = `mlmbiz_bills.id`). Support topic `mlm-business` (`CallbackButton` + `LiveChatButton`). Known gap: the chosen business model + expected members live in localStorage (`mlmbiz:intake:<id>`); offers and rules are saved in `plan_json`.
- **Ready-plan demo** (`components/TemplateDemo.tsx`, opened by tapping a plan in step 2 or in the upgrade preview): a big genealogy tree (`ui/genealogy.tsx`: blue left / orange right, each node shows name, package + price, earnings, carry bars; collapse/zoom/pan) that fills member by member with Play/Next. Each step lists the payouts that appeared with the engine's own `note` ("Matched 2500 PV at 10%"). Uses the template's own offers, else the owner's. Pure helpers in `ui/bench.ts`.
- **Test bench** (`components/TestBench.tsx`, step 7): add demo members under any member/side, pick offer + quantity + "invited by", quick-fills (full pair, +10, renewal, clear), undo/redo. Results come from `simulate()` instantly (100+ nodes fine). Click a node for every payout line (or why it earns nothing). "Does this look right?" compares an expected amount and hints at the cap/carry/qualification/ratio; automatic checks warn on payouts % of sales, caps never reached, components that never pay, spill never happening, inactive members, flushed points.

## Code
- `engine/` **pure** (no server imports; runs in the browser simulator, server and plain Node): `types.ts`, `params.ts` (parameter catalogue = builder forms + defaults), `evaluate.ts` (tree, `evaluateEvent`, `closeCycle`, `simulate`), `templates.ts` (source of seed 079), `describe.ts` (plain-language sentences + worked examples computed by the engine), `bill.ts` (resource-based quote). `persist.ts` = SQL side over a tiny `Q` interface (used by `runtime.ts` in Next and by `scripts/mlmbiz-cycle.mjs`).
- `actions.ts` (brand, `mine()` = signed-in brand's own programme + Summit check, zod in `schema.ts`), `adminActions.ts`, `member/actions.ts` + `member/session.ts`, `queries.ts`, `components/*`.
- `src/features/payments/handlers/mlm_plan.ts`: `quote()` = stored bill; `fulfil()` = bill paid → `ensureRoot` → programme `live`.

## v2 additions (migration 062, seeds 082)
- **Contract for the wizard:** `engine/intake.ts` — `Intake`, `Offer`, `intakeToPlan(intake)`, `workedExamples(plan, intake)`, `plainSentence(component, params, plan?)`, `defaultsFor(type, intake)`, `unitPV(intake)`. The parameter catalogue (`PARAM_DEFS`) has `showIf` hints for editors.
- **Binary cycle mode** (`mode: "cycle"`, `cycleRatio` 1:1 | 1:2 | 1:3 | 2:3, `pairUnit` = PV of one ID, `fixed` ₹ per cycle or `pct` of cycle volume): every cycle takes a IDs from one leg and b from the other (either leg may be bigger), repeats for ever, leftovers carry (or flush with `carry: none|limited`). Matched cycles are counted per member (`mlmbiz_volume.cycles_total`).
- **Spill** (`spill`): pays placement ancestors for each ID recruited by someone else, fixed ₹ or %, `startLeft/startRight` members that must already be on each leg, `depth` levels (99 = all above). Per-pack override `spillPayout` (0 = this pack earns no spill).
- **Ranks** can use `minCycles`, `minLegDirects`, `minActiveMonths` besides group/personal PV and directs; rewards `rewardCash` (one-time, idempotent key `rank:<member>:<rank>`), `boostPct` (on every bonus), `capLift` (added to caps). Rank is evaluated in `evaluateEvent` callers (`rankUps`) and persisted in `mlmbiz_members.rank_no`.
- **Offers** (`plan.offers`, mirrored in `mlmbiz_offers`): joining pack / subscription / product / free join, each with price, PV, renewal cycle and `payouts` overrides — `pairPayout`, `spillPayout`, `levelPcts`, `repurchasePct` belong to the EARNER's pack, `directBonus` to the pack that was BOUGHT. Orders carry `offer_code` and `kind` (`join` | `renewal` | `product`); renewals/products are repeat events (feed levels/legs when `repurchaseCounts`). `rules.minJoinAmount` (first purchase must reach it, else the member stays un-activated and nothing is paid), `rules.requireAutoship` (earners need a running subscription: `autoship_until`), `rules.capDailyAll / capWeeklyAll` (plan-wide per member), `rules.payout` (admin charge %, TDS % — written as separate negative ledger rows, `minWithdrawal`, `payoutDay` is informational).
- New components: `spill`, `retail` (seller margin on customer purchases), `slab` (turnover slabs at cycle close). Existing: leadership/royalty pool = `pool` with rank `poolShares`; fast-start = `direct` with `fastDays`; retail margin = `retail`.
- **Scale (50,000 members per plan):** one event touches only the buyer's ancestors — placement ancestors from `mlmbiz_closure`, sponsor line from a recursive CTE (≤ 100 levels), stored per-member stats (`gpv_cycle`, `directs*`, `legs_*`, `direct_idx`, `child_count`, `cycles_total`, `active_months`) maintained incrementally; free-slot search uses closure + `child_count`. Only the cycle close reads everyone. Checked with `scripts/mlmbiz-scale.mjs` (`--members=50000 --events=800 --joins=200`; builds the tree in bulk, then uses the real `processOrder` / `placeMember` / `closeCycleRun`, then deletes everything): 50,000 members + 734,497 closure rows built in 36 s; paying a joining order at that size averages **9.5 ms** (p50 5, p95 22, max 200) incl. binary cycles, spill and ranks; placing a new member averages 31 ms (p50 13, p95 100); replaying 200 orders changes nothing (ledger identical, wallets = ledger); cycle close over all 50,000 takes 0.6 s.
- Proof of the reference plan: `node scripts/mlmbiz-prove.mjs` (template `cycle-binary-spill-ranks`).

## Plan model
`plan_json = { components:[{id,type,params}], ranks:[], rules:{spillEligible,activePV,placement,cycle,repurchaseCounts} }`. Component types (v2 adds `spill`, `retail`, `slab`): `binary` (opening 1:1/1:2/2:1, % or fixed per pair, caps, carry/flush, qualification), `trinary`, `unilevel` (compression, width-unlock, infinity), `repurchase`, `matrix` (spill, cycle bonus, re-entry %), `direct` (fast-start), `matching`, `stairstep` (+breakaway override), `generation`, `passup` (x-up), `monoline`, `board`, `pool` (global turnover pool), `rank_cap`, `extra` (custom bonus: trigger, payee, %/₹, condition, caps). Every earning component also takes `capDaily/capWeekly/capCycle/capTotal`.
`evaluateEvent(plan, tree, state, event)` pays one order; `closeCycle` shares pools and flushes carry. The simulator plays the same functions over a sample tree, so the preview equals the payout. Binary check: left 800 / right 900 pays 800, carries right 100; next left +100 pays 100.

## Tables (migration `059_mlm_builder.sql`, seed `079_mlm_plan_templates.sql`)
- `mlmbiz_plan_templates` reference gallery (slug, family, goal, `plan_json`).
- `mlmbiz_programs` one per brand: identity (`eb_vendor_id`, `slug`, `name`, `tagline`, `goal`), lifecycle (`status` draft → awaiting_payment → pending_review → live ⇄ paused → closed, `builder_step`, `live_at`, `staff_note`), rule book (`plan_json`, `template_slug`, `pv_ratio`, `min_withdraw`), commercial (`member_capacity`, `features`, `compliance_ack*`), cycle state (`cycle_key`, `cycle_started_at` – ledger rows after it count toward cycle caps).
- `mlmbiz_products` programme product list: own (`product_list.eb_vendor_id`) or B2B (`sky_product_channels.channel='b2b'`, `moq`), `sell_price`, `pv`.
- `mlmbiz_members` people (root = brand, `is_root=1`, never paid). Tree: `sponsor_id` (recruiter), `parent_id` + `side` (placement; NULL parent + `status='waiting'` = not yet placed), `seq` (placement order: monoline/board), `rank_no` (held from last closed cycle), `pv_cycle`/`pv_total`, `code` (referral), `bank_snapshot`, `reentries`.
- `mlmbiz_closure` placement ancestry with leg (`L/M/R`) – for team counts/queries. `mlmbiz_volume` per member leg totals, **carry**, opening-pair flag, matched/flushed totals.
- `mlmbiz_ledger` the money trail: `kind` (= component type, `flush`, `withdrawal`, `withdrawal_refund`, `wallet_spend`, `adjustment`), `component`, `amount` (₹, negative = debit), `volume`, `order_id`, `source_member_id`, **`idem_key` UNIQUE per programme**. `mlmbiz_wallets` (balance, total_earned, withdrawn) is only moved through `post()` in `persist.ts`.
- `mlmbiz_withdrawals` (pending/approved/paid/rejected, bank snapshot, reference). `mlmbiz_orders` member orders = the **brand's** orders only (items JSON, `pv`, payment cod|wallet, `commission_run_at` = plan applied). `mlmbiz_bills` (`line_items` JSON, `raw_total`, `subtotal`, GST, `status` quote|paid|waived|cancelled, `payment_id`). `mlmbiz_cycles` UNIQUE (programme, cycle key).

## Money rules
- An order is applied once: programme row locked `FOR UPDATE`, order `commission_run_at` checked, ledger `idem_key` UNIQUE. Orders paid by a member who is still waiting run when they are placed.
- Wallet = ledger sum. Withdrawal holds money immediately; rejection refunds (`wdr:<id>`).
- Caps/active status/ranks are derived from the ledger and `pv_cycle`; nothing needs resetting except at cycle close.
- Bill: `quoteBill()` is recomputed on the server in `createBillAction`; the payment `quote()` reads the stored bill. Bands: normal ₹9,000–15,000, powerful ₹20,000–25,000, above that “talk to us”; GST 18%.

## Cycle close
`node --env-file-if-exists=.env.local scripts/mlmbiz-cycle.mjs [--program=ID] [--key=2026-12]` — shares pools, flushes carry (`carry: none|limited`), snapshots ranks, resets `pv_cycle`. Idempotent per (programme, key). Not scheduled by the app; run it when a period ends (cron or the “Sky team runs your cycle close” add-on). Requires Node ≥ 22.18 (type stripping; `scripts/mlmbiz-ts-hook.mjs` resolves the extensionless imports).

## Not built yet / notes
- Matrix auto re-entry only withholds the % and counts `reentries`; no new position is created. Board re-entry likewise counts only.
- Online (Razorpay) payment of member orders is not wired: members pay the brand (UPI/COD, brand marks “Payment received”) or from wallet.
- Plan is locked once live (staff can set the programme back to draft in `/admin/mlm-programs`).
- Sponsor lines deeper than 100 levels earn nothing from a single event (bounded query). Free-slot search for a sponsor with a very large subtree scans that subtree level by level.

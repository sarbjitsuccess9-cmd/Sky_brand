// English text for every user-facing string the MLM engine produces. Keys are STABLE: other languages translate the values.
//
// How it works: engine code builds a Msg = { k: key, p?: params } (see M()). renderMsg(msg, dict) looks the key up in `dict`
// (falling back to English), replaces {param} placeholders (numbers are formatted en-IN; a param may itself be a Msg) and returns text.
// Special keys: "seq" joins its params (in key order) with spaces, "list" joins them with ", ".
//
// KEY GROUPS (params in braces)
//   comp.<type>                        component names (binary, trinary, unilevel, repurchase, upline_levels, matrix, stairstep, generation,
//                                      matching, passup, monoline, board, direct, retail, extra, spill, pool, slab, rank_cap)
//   note.*                             ledger / payout notes (also stored in mlmbiz_ledger.note_key + note_params)
//   desc.* / plan.* / cycle.*          "your plan in words" sentences
//   ex.*                               one-line worked examples          wex.*  worked-example stories, titles and table rows
//   dia.*                              diagram labels                    val.* / warn.*  validation errors and sustainability warnings
//   bill.*                             bill line labels / details        led.*  non-plan ledger notes (wallet, withdrawal, flush, admin, TDS)
import type { Msg } from "../types";

export type { Msg } from "../types";
export type Dict = Record<string, string>;

export const M = (k: string, p?: Msg["p"]): Msg => (p ? { k, p } : { k });

const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-IN") : (Math.round(n * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 }));

export function renderMsg(msg: Msg, dict: Dict = en): string {
  const p = msg.p ?? {};
  const val = (v: string | number | Msg | undefined) => (v === undefined ? "" : typeof v === "number" ? fmt(v) : typeof v === "string" ? v : renderMsg(v, dict));
  if (msg.k === "seq") return Object.keys(p).sort().map((k) => val(p[k])).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  if (msg.k === "list") return Object.keys(p).sort().map((k) => val(p[k])).filter(Boolean).join(", ");
  const t = dict[msg.k] ?? en[msg.k] ?? msg.k;
  return t.replace(/\{(\w+)\}/g, (_, n: string) => val(p[n])).replace(/\s+/g, " ").trim();
}
/** Render several messages joined by a space. */
export const renderAll = (ms: Msg[], dict: Dict = en) => ms.map((m) => renderMsg(m, dict)).join(" ");

export const en: Dict = {
  // component names
  "comp.binary": "Binary", "comp.trinary": "Trinary", "comp.unilevel": "Unilevel", "comp.repurchase": "Repurchase levels", "comp.upline_levels": "Upline levels",
  "comp.matrix": "Forced matrix", "comp.stairstep": "Stair-step ranks", "comp.generation": "Generation bonus", "comp.matching": "Matching bonus", "comp.passup": "Pass-up (x-up)",
  "comp.monoline": "Single line", "comp.board": "Board / revolving", "comp.direct": "Direct / fast-start bonus", "comp.retail": "Retail margin", "comp.extra": "Custom bonus",
  "comp.spill": "Spill income", "comp.pool": "Global / leadership pool", "comp.slab": "Turnover slabs", "comp.rank_cap": "Rank-based income cap",

  // payout notes (shown in wallet histories)
  "note.opening": "Opening pair {a}:{b} matched ({lo} + {hi} PV)",
  "note.matched_pairs": "Matched {vol} PV ({pairs} pairs)",
  "note.matched_pct": "Matched {vol} PV at {pct}%",
  "note.cycles": "{n} cycle(s) × ₹{amt} ({ids} IDs, {a}:{b})",
  "note.trinary": "Matched {vol} PV across three legs at {pct}%",
  "note.infinity": "Infinity bonus {pct}% on {who}",
  "note.level": "Level {lvl}: {pct}% of {pv} PV ({who})",
  "note.upline_pct": "Level {lvl}: {v}% ({who})",
  "note.upline_fixed": "Level {lvl}: ₹{v} ({who})",
  "note.matrix_level": "Matrix level {d}: {pct}% ({who})",
  "note.matrix_cycle": "Matrix cycle {n} completed",
  "note.matrix_cycle_reentry": "Matrix cycle {n} completed ({keep}% kept for re-entry)",
  "note.override": "Breakaway override {pct}% ({who})",
  "note.differential": "{rank} differential {pct}% ({who})",
  "note.generation": "Generation {gen}: {pct}% ({who})",
  "note.matching": "Matching {pct}% of ₹{amt} earned by {who}",
  "note.passup_up": "Passed-up sale #{idx} from {who}",
  "note.passup_keep": "Sale #{idx} from {who}",
  "note.line": "Line bonus {pct}% ({who})",
  "note.board": "Board {n} completed",
  "note.direct_pct": "Direct bonus {pct}% on {who}",
  "note.direct_fixed": "Direct bonus ₹{fixed} on {who}",
  "note.direct_both": "Direct bonus {pct}% + ₹{fixed} on {who}",
  "note.retail": "Retail margin {pct}% on {who}",
  "note.extra": "{name} ({who})",
  "note.spill_own": "Spill: direct recruit #{n} ({who})",
  "note.spill_placed": "Spill ID: {who} (recruited by {sponsor}) placed under you",
  "note.pool": "Pool: {shares} of {total} shares of ₹{pool}",
  "note.slab": "Turnover slab {tier}: {pct}% of {pv} PV",
  "note.rank_reward": "{rank} rank reward",
  "note.suffix_capped": "(capped)", "note.suffix_released": "(released)",
  // other ledger notes
  "led.wallet_spend": "Order {code}", "led.withdrawal": "Withdrawal #{id} requested", "led.withdrawal_refund": "Withdrawal #{id} rejected",
  "led.flush": "Carry flushed at cycle {key}: L {l} / M {m} / R {r}", "led.admin_charge": "Admin charge {pct}%", "led.tds": "TDS {pct}%",

  // descriptions
  "desc.unknown": "{type}",
  "desc.cap_day": "Capped at ₹{amt} a day.", "desc.cap_week": "Capped at ₹{amt} a week.", "desc.cap_cycle": "Capped at ₹{amt} a cycle.",
  "desc.gate_pair": "Paid only once the member has made a pair (the opening pair is done).",
  "desc.gate_legs": "Paid only with {n} direct member(s) on each leg.", "desc.gate_rank": "Paid only from rank {rank}.",
  "desc.gate_hold": "What they earn before qualifying is kept and paid the moment they qualify.", "desc.gate_lose": "What they earn before qualifying is lost.",
  "desc.carry_none": "are flushed at the cycle close", "desc.carry_limited": "Up to {max} PV per leg is carried forward.", "desc.carry_all": "carry forward",
  "desc.either": " or {a}:{b}",
  "desc.pay_cycle_fixed": "₹{amt} per cycle", "desc.pay_cycle_pct": "{pct}% of the cycle's volume",
  "desc.pay_pair_fixed": "₹{amt} for every {unit} PV pair", "desc.pay_pair_pct": "{pct}% of the matched volume",
  "desc.binary_cycle": "Binary cycles: every {ids} IDs of {unit} PV ({a}:{b}{either} on the two legs, either leg may be the bigger) make one cycle and pay {pay}. Every later cycle pays again; leftovers {carry}.",
  "desc.binary_pairs": "Binary: members with a left and a right team earn {pay}.",
  "desc.binary_opening_none": "The first pair pays nothing — it only qualifies the member; bonus starts from the second pair.", "desc.binary_opening_custom": "The first pair pays ₹{amt}.", "wex.opening.2n": "The first pair needs {ratio} — whichever leg is the double. It pays nothing, it only qualifies you, and those IDs are used up for good; bonus starts from the second pair (every later pair is 1:1).",
  "desc.binary_opening": "The first pair needs {ratio} — whichever leg has the double — and every later pair is 1:1.",
  "desc.binary_req": "Needs {l} direct on the left and {r} on the right.",
  "desc.trinary": "Trinary: with three legs, members earn {pct}% on the volume matched across all three.",
  "desc.unilevel": "Unilevel: {n} levels pay {list} of every order.", "desc.repurchase": "Repurchase: repeat orders pay {list} up {n} levels.",
  "desc.compress": "Inactive members are skipped.", "desc.unlock": "Deeper levels unlock as you recruit directs.", "desc.infinity": "{pct}% infinity bonus beyond the last level.",
  "desc.upline_levels": "Upline levels: {n} level rows pay {list} up the {line}.", "desc.line_placement": "placement line (position in the tree)", "desc.line_sponsor": "sponsor line (who recruited whom)",
  "desc.upline_repeat": "The last level ({last}) repeats for ever, so depth is unlimited.", "desc.upline_no_direct": "Level 1 (direct income) is switched off.", "desc.upline_gates": "Some levels carry their own condition.",
  "desc.matrix": "{w}×{d} matrix: spillover fills {w} wide rows; {list} per level{bonus}.", "desc.matrix_bonus": ", and ₹{amt} when the matrix fills",
  "desc.stairstep": "Stair-step: {list} — you earn the difference to the rank below.", "desc.stairstep_break": "Leaders at rank {rank} break away and pay a {pct}% override.",
  "desc.generation": "Generation bonus: {list} from each generation of leaders (rank {rank}+) you build.",
  "desc.matching": "Matching bonus: {list} of what the team earns, {n} generations deep.",
  "desc.passup": "{x}-up: a member's first {x} sales pass up to their sponsor; after that they keep {keep}.",
  "desc.pct": "{pct}%", "desc.amt": "₹{amt}", "desc.amount": "₹{amt}",
  "desc.monoline": "Single line: everyone is ordered by joining date and each order pays {pct}% to the {n} members before them.",
  "desc.board": "Board: every {size} joiners fill a board and its owner earns ₹{amt}{extra}.", "desc.board_pct": " + {pct}% of the volume",
  "desc.direct": "Direct bonus: the sponsor earns {pct}% {when}{fast}{fixed}.", "desc.direct_every": "of every order", "desc.direct_first": "on a recruit's first order",
  "desc.direct_fast": "; {pct}% in the first {days} days", "desc.direct_plus": ", plus ₹{amt}",
  "desc.retail": "Retail margin: the seller earns {pct}% on product purchases by the customers and members they brought{ren}.", "desc.retail_ren": ", including subscription renewals",
  "desc.extra": "{name}: {val} to the {to} when {when}.", "desc.to_buyer": "member who ordered", "desc.to_parent": "placement parent", "desc.to_sponsor": "sponsor",
  "desc.when_first_order": "a new member orders for the first time", "desc.when_repurchase": "a repeat order comes in", "desc.when_milestone": "a member's volume reaches {pv} PV", "desc.when_any_order": "any order comes in",
  "desc.extra_min": "Orders of {pv} PV or more.",
  "desc.pct_of_volume": "{pct}% of the new ID's volume", "desc.amt_per_id": "₹{amt} per spill ID", "desc.depth_up": " ({n} level(s) up)",
  "desc.spill_own": "Spill income: after a member's first {n} direct recruits, every further ID the member recruited directly pays {pay}. IDs recruited by someone else pay no spill.",
  "desc.spill_placed": "Spill income: when someone recruited by another member is placed under you, you earn {pay}{depth}. It starts once {l} left and {r} right member(s) have joined; every spill ID after that pays.",
  "desc.pool": "Global pool: {pct}% of the company's volume is shared each cycle by rank {rank} and above, by shares.",
  "desc.slab": "Turnover slabs: {list} of {basis} turnover, paid at each cycle close.", "desc.personal": "personal", "desc.group": "group",
  "desc.rank_cap": "Rank cap: daily income is limited by rank ({list}).",
  // whole-plan sentences
  "plan.none": "Nothing chosen yet. Pick a structure and we will describe it here in plain words.",
  "plan.ranks": "Ranks: {list}.", "plan.rank": "{name}{at}{reward}{boost}", "plan.rank_at": " at {n} matched cycles", "plan.rank_reward": " (₹{amt} reward)", "plan.rank_boost": " (+{pct}% on all bonuses)",
  "plan.min_join": "A member joins the plan with a first purchase of at least ₹{amt}.",
  "plan.admin": "{pct}% admin charge", "plan.tds": "{pct}% TDS", "plan.min_withdraw": "; minimum withdrawal ₹{amt}", "plan.payout": "{ded} is deducted from payouts{min}.",
  "plan.active": "A member is active with ₹{pv} of personal PV per {cycle}. {spill}", "plan.spill_yes": "Members placed under you by others' recruiting also earn you income.", "plan.spill_no": "You earn only from members you recruited yourself.",
  "cycle.daily": "day", "cycle.weekly": "week", "cycle.monthly": "month", "cycle.quarterly": "quarter", "cycle.yearly": "year",

  // one-line examples
  "ex.chain": "A ₹1,000 order pays {list} up the line — ₹{total} in all ({pct}% of the order).",
  "ex.legs": "{vols} → pays ₹{pays}, {carry}.", "ex.vols2": "Left {l} PV, right {r} PV", "ex.vols3": "Left {l}, middle {m}, right {r} PV",
  "ex.carries": "carries {c} PV", "ex.carries_none": "carries nothing",
  "ex.board": "Every {n}th joiner completes a board and the owner earns ₹{amt}.", "ex.extra_fixed": "Pays ₹{amt} each time it triggers.", "ex.extra_pct": "{pct}% of a ₹1,000 order = ₹{amt}.",
  "ex.spill_own": "A member's first {n} recruits pay no spill; recruit #{next} onwards pays {amt}.", "ex.spill_placed": "Someone recruited by another member lands under you → you earn {amt}.",
  "ex.pool": "If the company does {pv} PV in a cycle, ₹{amt} goes into the pool and is split by rank shares.", "ex.slab": "A member whose turnover reaches {pv} PV earns {pct}% = ₹{amt}.",

  // worked-example stories
  "wex.row": "{name} — {kind}", "wex.rank_reward": "rank reward", "wex.carry_row": "Carry left / right",
  "wex.join.title": "A new member joins",
  "wex.join.1": "Ravi joins with \"{name}\" — he pays ₹{price} and {pv} PV is counted.",
  "wex.join.2": "Dev recruited him and he is placed under Dev. Above Dev sit Bhavna and Asha.",
  "wex.join.3_legs": "His {pv} PV goes up the left leg of his 3 uplines (Dev, Bhavna, Asha) and waits there until it pairs with the other side.",
  "wex.join.3_line": "His purchase now flows up his sponsor line.",
  "wex.join.4_paid": "Right away this pays ₹{total} in total — {pct}% of his ₹{price}.", "wex.join.4_free": "Right away this pays ₹{total} in total.",
  "wex.join.4_none": "No bonus is paid yet on this joining — income starts when volume pairs, renews or is re-ordered.",
  "wex.cycles.title": "Cycles of {ids} IDs", "wex.opening.title": "The opening pair ({ratio}), then every pair", "wex.pairs.title": "Matching the two legs",
  "wex.legs.1": "Asha recruits {nL} ID(s) on the left and {nR} on the right, each {pv} PV.",
  "wex.cycles.2": "One cycle is {ids} IDs: {a} on one leg and {b} on the other (either leg may be the bigger one). That is {vol} PV.",
  "wex.opening.2": "The first pair needs {ratio} — whichever leg is the double. It pays ₹{amt} and those IDs are used up for good; every later pair is 1:1.",
  "wex.pairs.2": "Whatever can be paired is paid; the stronger side keeps the rest.",
  "wex.legs.3": "She completes {n} pair(s)/cycle(s) and earns ₹{amt} from the legs.", "wex.legs.4": "Left over and carried: left {l} PV, right {r} PV{flush}.", "wex.flush_suffix": " — flushed at the cycle close",
  "wex.legs.5": "Her direct and spill income on those {n} IDs adds ₹{amt}.",
  "wex.spill.title": "Spill income",
  "wex.spill.1": "Asha recruited Bhavna (left) and Chirag (right). Bhavna then recruits Dev, who lands under Bhavna — in Asha's team, but not recruited by Asha.",
  "wex.spill.2": "That is a spill ID for Asha. Because she already has {l} left and {r} right member(s), she earns ₹{amt}.", "wex.spill.3": "Every spill ID after the start rule is met pays the same.",
  "wex.spillown.title": "Spill on your own recruits",
  "wex.spillown.1": "Asha recruits {n} IDs herself. The first {after} pay no spill; every further one does.", "wex.spillown.2": "Her direct and spill income from them: ₹{amt}.", "wex.spillown.3": "IDs recruited by someone else never pay her spill.",
  "wex.renew.title": "A {cycle} renewal", "wex.renew.1": "Ravi renews \"{name}\" for ₹{price} ({pv} PV).",
  "wex.renew.2_counts": "Renewals count as repeat volume: they feed the levels and the legs of his uplines.", "wex.renew.2_not": "Renewals keep him active but do not pay his uplines.", "wex.renew.3": "This renewal pays ₹{total} in total.",
  "wex.product.title": "A customer buys a product", "wex.product.1": "A customer Asha brought buys \"{name}\" for ₹{price}.", "wex.product.2": "Asha earns ₹{amt} as her margin.",
  "wex.ranks.title": "Ranks and rewards", "wex.rank_item": "{i}. {name}: {cond}{perks}.", "wex.rank_row": "Rank {i} · {name}", "wex.perk_arrow": " → {list}",
  "wex.cond.none": "no conditions", "wex.cond.cycles": "{n} matched cycles", "wex.cond.directs": "{n} directs", "wex.cond.legs": "{n} directs on each leg", "wex.cond.group": "{n} group PV", "wex.cond.personal": "{n} personal PV", "wex.cond.months": "{n} active months",
  "wex.perk.reward": "₹{amt} reward", "wex.perk.boost": "+{pct}% on all bonuses", "wex.perk.caplift": "caps raised by ₹{amt}",

  // diagrams
  "dia.you": "You", "dia.level": "Level {n}", "dia.left": "Left", "dia.right": "Right", "dia.middle": "Middle", "dia.pair": "pair", "dia.pct_each": "% of each order", "dia.repeat_orders": "repeat orders",
  "dia.per_level": "per level", "dia.slot": "Slot {n}", "dia.rank_diff": "rank difference", "dia.generation": "per generation", "dia.matching": "% of their earnings", "dia.passup": "passed up",
  "dia.earlier": "Joined earlier", "dia.newest": "Newest", "dia.board": "Board", "dia.when_full": "when full", "dia.new_member": "New member", "dia.sponsor": "Sponsor", "dia.direct": "direct bonus",
  "dia.customer": "Customer", "dia.seller": "Seller", "dia.margin": "margin", "dia.trigger": "Trigger", "dia.custom": "custom bonus", "dia.direct_n": "Direct #{n}", "dia.spill": "spill",
  "dia.other_member": "Another member", "dia.recruited_by": "recruited by", "dia.company_volume": "Company volume", "dia.pool": "Pool", "dia.pct_of_volume": "% of volume", "dia.by_rank_shares": "by rank shares",
  "dia.slab": "turnover slab", "dia.cap": "Cap", "dia.daily_cap": "daily cap",

  // validation / warnings
  "val.empty": "Pick a structure first — a plan needs at least one way to pay.",
  "val.spill_structure": "Spill income needs a binary, trinary or matrix structure to spill into.",
  "val.leg_both": "Use either a binary or a trinary leg plan, not both.",
  "val.negative": "{type}: {key} can't be negative.", "val.negative_pcts": "{type}: percentages can't be negative.",
  "val.gate_needs_legs": "{type} waits for a pair, so the plan needs a binary or trinary structure.",
  "warn.payout_extreme": "Payouts are {pct}% of sales. That is far beyond what a business can sustain — lower the percentages or add caps.",
  "warn.payout_high": "Payouts are {pct}% of sales. Above about 60% there is little left for product cost, shipping and your own margin.",

  // bill
  "bill.platform": "Programme platform", "bill.platform_d": "Member site, wallets, team tree, orders, payouts and your own support desk",
  "bill.component_d": "Plan component", "bill.levels_d": "{n} levels ({extra} beyond the first five)", "bill.custom_named": "{name}",
  "bill.ranks": "Ranks", "bill.ranks_d": "{n} ranks (first 3 included)", "bill.offers": "Offers", "bill.offers_d": "{n} packs / subscriptions / products (first 2 included)",
  "bill.offer_payouts": "Per-offer payouts", "bill.offer_payouts_d": "{n} offer(s) with their own pair / spill / level values",
  "bill.subscriptions": "Subscriptions & autoship", "bill.subscriptions_d": "Renewal events, autoship eligibility",
  "bill.rank_rules": "Rank rules", "bill.rank_rules_d": "Ranks by matched cycles, directs per leg or active months", "bill.rank_rewards": "Rank rewards", "bill.rank_rewards_d": "Cash rewards, bonus boost or cap lifts",
  "bill.payout_settings": "Payout settings", "bill.payout_settings_d": "Admin charge and TDS deducted at credit", "bill.plan_caps": "Plan-wide caps", "bill.plan_caps_d": "Daily / weekly cap on everything a member earns",
  "bill.gates": "Qualification gates", "bill.gates_d": "Earnings that wait for a pair, directs per leg or a rank",
  "bill.capacity": "Member capacity", "bill.capacity_d": "Up to {n} members", "bill.addon": "Add-on",
  "bill.feature.auto_cycle": "Sky team runs your cycle close", "bill.feature.priority_support": "Priority MLM support desk", "bill.feature.launch_call": "Launch call with a compliance expert",
  "bill.band_normal": "Normal plan band", "bill.band_normal_d": "Normal plans are priced ₹9,000 – ₹15,000", "bill.band_powerful": "Powerful plan band", "bill.band_powerful_d": "Powerful plans are priced ₹20,000 – ₹25,000",

  // SkyPlan v1 files + money legs + custom rules
  "comp.custom_rules": "Custom payout rules",
  "note.rule": "{name} ({who})",
  "note.count_pair": "Pair {n} ({a}:{b} members): ₹{amt} per pair",
  "desc.binary_count": "Binary by member count: every new member counts as one, whatever they buy. Pairs follow {ratios} (either leg may be the double, the last ratio repeats) and pay {pay}. Leftover members {carry}.",
  "note.money_pair": "Pair {n} ({ratio}): ₹{matched} matched at {pct}%",
  "note.money_pair_fixed": "Pair {n} ({ratio}): ₹{amt} per pair (₹{matched} matched)",
  "desc.binary_money": "Binary on money: each leg adds up the binary value of what was bought. Pairs follow {ratios} by money (the first pair may have either leg as the double, the last ratio repeats) and pay {pay}. Leftover money {carry}.",
  "desc.pay_money_pct": "{pct}% of the money matched", "desc.pay_money_fixed": "₹{amt} per pair",
  "desc.custom_rules": "{n} custom payout rule(s): {names}.",
  "dia.rule": "{name}",
  "expr.err.unterminated": "A text in quotes is not closed.", "expr.err.char": "Unexpected character \"{ch}\".", "expr.err.long": "The expression is longer than {max} characters.",
  "expr.err.big": "The expression is too big (more than {max} parts).", "expr.err.expected": "Expected \"{what}\".", "expr.err.deep": "Too many brackets inside each other.",
  "expr.err.fn": "Unknown function \"{fn}\" (use: {list}).", "expr.err.args": "{fn}() takes {min} to {max} values.", "expr.err.var": "Unknown variable \"{name}\" — did you mean \"{near}\"?",
  "expr.err.unexpected": "Unexpected \"{what}\".", "expr.err.steps": "The expression is too slow to evaluate.",
  "pf.err.type": "Expected {expected} here but found {got}.", "pf.fix.type": "Write a value of type {expected}.",
  "pf.err.unknown": "\"{key}\" is not a field of the plan file.", "pf.fix.unknown": "Check the spelling — did you mean \"{near}\"? Comments must start with an underscore (_note).",
  "pf.err.enum": "This value is not allowed.", "pf.fix.enum": "Use one of: {values}.",
  "pf.err.min": "This is too small.", "pf.fix.min": "Use {min} or more.", "pf.err.max": "This is too big.", "pf.fix.max": "Use {max} or less.",
  "pf.err.union": "This doesn't match any of the allowed shapes.", "pf.fix.union": "Compare it with the examples in the template file.",
  "pf.err.invalid": "{why}", "pf.fix.invalid": "Compare it with the template file.",
  "pf.err.dup": "The id \"{id}\" is used twice (first at {first}).", "pf.fix.dup": "Give every offer, payout and rule its own id.",
  "pf.err.plugin": "\"{use}\" is not a known payout component.", "pf.fix.plugin": "Use one of the component names, for example {list}.",
  "pf.err.amount": "A rule's amount needs exactly one of fixed, pct, table, levels or expr (found {n}).", "pf.fix.amount": "Keep one of them and remove the others.",
  "pf.err.offer": "No offer with the id \"{id}\".", "pf.fix.offer": "Use one of your offer ids: {list}.",
  "pf.err.need": "\"{key}\" is required when {why}.", "pf.fix.need": "Add \"{key}\" to this rule.",
  "pf.err.volume_legs": "\"volume\" describes the legs of a binary, but the structure has a different number of legs.", "pf.fix.volume_legs": "Set structure.legs to 2, or remove \"volume\".",
  "pf.err.binary_twice": "The binary is defined twice: in \"volume\" and as a payouts entry.", "pf.fix.binary_twice": "Keep only one of them.",
  "pf.err.width": "legWidth lists {n} values but the structure has {legs} leg(s).", "pf.fix.width": "Give exactly {legs} value(s), e.g. [\"unlimited\", 1].",
  "pf.err.expr": "The expression is not valid: {why} (at character {at}).", "pf.fix.expr": "Variables you can use include: {vars} …",
  "pf.err.json": "The file is not valid JSON ({why}) — line {line}, column {col}.", "pf.fix.json": "Check for a missing comma, quote or bracket near that spot.",
  "pf.err.version": "This is not a SkyPlan v1 file.", "pf.fix.version": "Start the file with \"skyplan\": 1.",
  "pf.fix.plan": "Fix this in the sections above.",
};

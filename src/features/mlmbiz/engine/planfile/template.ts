// The downloadable annotated template (every field explained in "_help" keys — comments, ignored when the file is read)
// and six example files. Generated into public/mlm/ by scripts/mlmbiz-planfile-gen.mjs.
import type { SkyPlan } from "./schema";

export const SKYPLAN_TEMPLATE = {
  _help: "SkyPlan v1 — one file that describes a whole MLM plan. Keys that start with an underscore (like this one) are comments and are ignored. Delete any section you don't need; every section except \"skyplan\" is optional.",
  skyplan: 1,
  _help_skyplan: "File format version. Always 1.",
  name: "My plan",
  structure: {
    _help: "THE SHAPE OF THE TREE.",
    legs: 2,
    _help_legs: "How many legs each member has: 1 = a single line, 2 = binary, 3 = three legs, \"none\" = no tree at all (a pool).",
    legWidth: ["unlimited", 1],
    _help_legWidth: "How many people fit directly under a member in each leg — a number, or \"unlimited\". One value per leg, e.g. [\"unlimited\", 1] = the first leg takes any number, the second leg only one. Default 1 per leg.",
    maxDepth: "unlimited",
    _help_maxDepth: "How many levels deep the tree may grow (a number or \"unlimited\").",
    placement: "breadth",
    _help_placement: "Where new members go: \"extreme\" = straight down the chosen side, \"breadth\" = the nearest free slot, \"balance\" = the lighter leg first, \"manual\" = the sponsor drags them in, \"custom\" = manual with your own order.",
    overflow: "spill",
    _help_overflow: "When the wanted slot is full: \"spill\" = place them in the next free slot, \"reject\" = refuse.",
    visibility: { _help: "What a member can see of their team.", levelsDown: 5, levelsUp: 1, showNames: true, showVolumes: false },
    display: { _help: "Hints for how the tree is drawn.", orientation: "down", legColors: ["#1463ff", "#16a34a"], nodeLabel: "{name} · {volume}" },
  },
  volume: {
    _help: "WHAT COUNTS AS LEG VOLUME AND HOW LEGS ARE PAIRED (a binary on money).",
    basis: "binaryValue",
    _help_basis: "What a purchase adds to a leg: \"pv\" (point value), \"price\", \"binaryValue\" (the money value you give each product below) \"count\" (the NUMBER OF MEMBERS: every new member is exactly 1, whatever they buy — pairs then follow pairRatios by head-count, e.g. 1:2 = one member on one leg and two on the other, either leg may be the double) or \"expr\" (your own formula in \"expr\").",
    expr: "order.bv * 2",
    _help_expr: "Only with basis \"expr\": a formula. Variables: order.price, order.pv, order.bv, product.binaryValue, member.directs … numbers, + - * / %, comparisons, and/or/not, min/max/floor/ceil/round/abs/if(c,a,b).",
    legMin: [0, 0],
    _help_legMin: "Minimum value each leg (left, right) needs before anything pays.",
    requireDirects: { left: 0, right: 0 },
    _help_requireDirects: "Directly recruited members needed on each leg before the legs pay.",
    pairRatios: ["1:2", "1:1"],
    _help_pairRatios: "The ratio of each pair (BY MONEY, or by head-count when basis is \"count\"): the first entry is the first pair (1:2 = one leg double the other, either one), the next entry the second pair … the LAST ratio repeats for ever.",
    firstPairDouble: "stronger",
    _help_firstPairDouble: "In the first pair, which leg is the double: \"stronger\" (the bigger leg) or \"weaker\".",
    pay: { pct: 100, fixed: 0, on: "small" },
    _help_pay: "What a pair pays: pct = % of the matched money, or fixed = ₹ per pair (fixed wins when above 0). on = pay on the money of the \"small\" or \"large\" side of the ratio.",
    carry: "forever",
    _help_carry: "Unmatched money: \"forever\" (carry forward), \"limited\" (keep up to carryMax per leg) or \"none\" (flush at the cycle close).",
    carryMax: 0,
    capFlush: "carry",
    _help_capFlush: "Money above a cap: \"carry\" (stays) or \"flush\" (lost).",
    caps: { daily: 0, weekly: 80000, cycle: 0 },
    _help_caps: "Most one member can earn from the legs per day / week / cycle. 0 or missing = no cap.",
  },
  offers: [
    {
      _help: "PRODUCTS / PACKS. Each one has its own numbers.",
      id: "p1", name: "Product 1", kind: "product",
      _help_kind: "joining_pack | subscription | product | free_join",
      price: 2800, pv: 2800, binaryValue: 500,
      _help_binaryValue: "The money this product adds to a leg (when volume.basis is binaryValue).",
      directIncome: 100, spillIncome: 100,
      _help_directIncome: "₹ the sponsor earns when someone buys this product.",
      repurchasePct: 0, levelPcts: [], pairPayout: 0, cycle: "monthly", minAmount: 0,
      _help_levelPcts: "Replaces the level percentages of unilevel / repurchase payouts for members who hold this product.",
      incomes: [{ name: "Welcome bonus", amount: 50, to: "sponsor" }],
      _help_incomes: "Extra named incomes paid when this product is bought.",
    },
  ],
  payouts: [
    {
      _help: "READY-MADE PAYOUT COMPONENTS (plugins). \"use\" is the component name; \"params\" are its settings (see the builder for the list).",
      use: "unilevel", id: "levels", params: { levels: 3, pcts: [10, 5, 3] },
    },
  ],
  rules: [
    {
      _help: "YOUR OWN PAYOUT RULES — an ordered list, each one says WHEN it pays, WHO gets it, HOW MUCH, and under what CONDITIONS.",
      id: "direct-bonus", name: "Direct bonus",
      on: "join",
      _help_on: "join | order | renewal | repeat | cycle_close | rank_up | milestone",
      who: "sponsor",
      _help_who: "\"sponsor\", \"self\", \"placement_parent\", { \"line\": \"sponsor\" | \"placement\", \"levels\": 3 | \"all\" | [2,5], \"nth\": 2 }, { \"leg\": \"left\" | \"middle\" | \"right\" } (uplines in that leg) or { \"rank\": 2 } (rank holders).",
      amount: { fixed: 100 },
      _help_amount: "ONE of: { fixed: ₹ } · { pct: %, of: \"price\" | \"pv\" | \"binaryValue\" | \"cycle_pv\" | \"group_pv\" | <expression> } · { table: { productId: ₹ } } · { levels: [{pct|fixed}, …], repeatLast: true, of: … } · { expr: \"formula\" }.",
      if: "member.directs >= 2",
      _help_if: "Optional condition (formula). True = pays.",
      gate: { requires: "pair_made", directs: 1, rank: 1, hold: true },
      _help_gate: "Qualification: requires = none | pair_made | legs_directs | rank. hold true = what they earn before qualifying is kept and paid when they qualify.",
      directOnly: true, products: ["p1"], nthDirect: { atLeast: 3 },
      _help_directOnly: "Only for people the earner recruited directly. products = only these product ids. nthDirect = only the 3rd, 4th … direct recruit.",
      caps: { daily: 0, weekly: 0, cycle: 0, total: 0 }, once: false,
      _help_once: "true = pay each person at most once (idempotent per rule).",
    },
  ],
  ranks: [
    { _help: "RANKS. A member reaches the highest rank whose conditions are all met.", name: "Silver", minCycles: 3, minGroupPV: 0, minDirects: 0, minPersonalPV: 0, minLegDirects: 0, minActiveMonths: 0, pct: 0, poolShares: 1, capDaily: 0, rewardCash: 500, boostPct: 0, capLift: 0 },
  ],
  settings: {
    _help: "PLAN-WIDE SETTINGS.",
    activePV: 0, cycle: "weekly", placement: "auto", placeBy: "extreme", spillEligible: true, repurchaseCounts: true, minJoinAmount: 0, requireAutoship: false, capDailyAll: 0, capWeeklyAll: 0,
    _help_activePV: "Personal volume per cycle that keeps a member active (0 = everyone is active). minJoinAmount = smallest first purchase that joins the plan. capDailyAll / capWeeklyAll = most one member can earn in total.",
  },
  payout: { _help: "WHAT HAPPENS WHEN MONEY REACHES THE WALLET.", adminChargePct: 5, tdsPct: 5, minWithdrawal: 500, payoutDay: 0 },
  labels: { _help: "Your own wording per language, keyed by message key, e.g. { \"hi\": { \"note.direct_fixed\": \"…\" } }.", en: { "plan.none": "My own words for an empty plan" } },
};

const k = (o: SkyPlan): SkyPlan => o;
const O = (id: string, name: string, price: number, bv: number, direct: number, spill: number): NonNullable<SkyPlan["offers"]>[number] => ({ id, name, kind: "product", price, pv: price, binaryValue: bv, directIncome: direct, spillIncome: spill });
const levels = (pcts: number[]) => pcts.map((pct) => ({ pct }));

export const SKYPLAN_EXAMPLES: { id: string; title: string; file: SkyPlan }[] = [
  { id: "member-count-1-2", title: "Binary by member count: 1 member on one leg + 2 on the other pays ₹300 a pair (either leg may be the double), ₹300 direct per member", file: k({
    skyplan: 1, name: "Member-count binary",
    structure: { legs: 2, placement: "breadth" },
    volume: { basis: "count", pairRatios: ["1:2"], pay: { fixed: 300 }, carry: "forever", caps: { weekly: 80000 } },
    offers: [O("pack", "Joining Pack 2500", 2500, 100, 300, 0)],
    rules: [{ id: "direct", name: "Direct income", on: "join", who: "sponsor", amount: { table: { pack: 300 } } }],
    settings: { activePV: 0, repurchaseCounts: false, cycle: "weekly" },
  }) },
  { id: "binary-money-1-2-then-1-1", title: "Binary on money: first pair 1:2, then 1:1 (with direct and spill by product)", file: k({
    skyplan: 1, name: "Binary on money",
    structure: { legs: 2, placement: "breadth" },
    volume: { basis: "binaryValue", pairRatios: ["1:2", "1:1"], firstPairDouble: "stronger", pay: { pct: 100 }, carry: "forever" },
    offers: [O("p1", "Product 1", 2800, 500, 100, 100), O("p2", "Product 2", 4800, 800, 200, 200)],
    rules: [
      { id: "direct", name: "Direct income", on: "join", who: "sponsor", amount: { table: { p1: 100, p2: 200 } } },
      { id: "spill", name: "Spill income", on: "join", who: "sponsor", directOnly: true, nthDirect: { atLeast: 3 }, amount: { table: { p1: 100, p2: 200 } }, gate: { requires: "pair_made", hold: true } },
    ],
    settings: { activePV: 0, repurchaseCounts: false, cycle: "monthly" },
  }) },
  { id: "three-level-upline", title: "Three-level percentage up the sponsor line", file: k({
    skyplan: 1, name: "3-level upline", structure: { legs: "none" },
    offers: [{ id: "pack", name: "Starter pack", kind: "joining_pack", price: 2500, pv: 2500 }],
    rules: [{ id: "levels", name: "Level income", on: "order", who: { line: "sponsor", levels: 3 }, amount: { levels: levels([10, 5, 3]), of: "price" } }],
    settings: { activePV: 0, cycle: "monthly" },
  }) },
  { id: "single-leg-line", title: "Single-leg line: each order pays the 10 members who joined before", file: k({
    skyplan: 1, name: "Single line", structure: { legs: 1, placement: "breadth" },
    offers: [{ id: "pack", name: "Pack", kind: "joining_pack", price: 1500, pv: 1500 }],
    rules: [{ id: "line", name: "Line bonus", on: "join", who: { line: "placement", levels: [1, 10] }, amount: { pct: 1, of: "price" } }],
    settings: { activePV: 0, cycle: "monthly" },
  }) },
  { id: "unlimited-first-leg-binary", title: "Binary where the first leg takes any number and the second leg one", file: k({
    skyplan: 1, name: "Unlimited first leg",
    structure: { legs: 2, legWidth: ["unlimited", 1], maxDepth: "unlimited", placement: "extreme", overflow: "spill" },
    volume: { basis: "pv", pairRatios: ["1:1"], pay: { pct: 10 }, carry: "forever", caps: { weekly: 50000 } },
    offers: [{ id: "pack", name: "Pack", kind: "joining_pack", price: 2500, pv: 2500 }],
    settings: { activePV: 0, cycle: "weekly" },
  }) },
  { id: "forced-matrix-3x3", title: "3×3 forced matrix with a cycle bonus", file: k({
    skyplan: 1, name: "3×3 matrix", structure: { legs: "none", placement: "breadth" },
    offers: [{ id: "join", name: "Joining pack", kind: "joining_pack", price: 1500, pv: 1500 }],
    payouts: [{ use: "matrix", id: "matrix", params: { width: 3, depth: 3, pcts: [5, 3, 2], cycleBonus: 1500, requireActive: false } }],
    settings: { activePV: 0, cycle: "monthly" },
  }) },
  { id: "nodeless-pool", title: "No tree at all: a turnover pool shared by rank", file: k({
    skyplan: 1, name: "Turnover pool", structure: { legs: "none" },
    offers: [{ id: "product", name: "Product", kind: "product", price: 1200, pv: 1200 }],
    payouts: [{ use: "pool", id: "pool", params: { pct: 3, minRank: 1, requireActive: false } }],
    ranks: [{ name: "Silver", minGroupPV: 10000, poolShares: 1 }, { name: "Gold", minGroupPV: 50000, poolShares: 3 }],
    rules: [{ id: "welcome", name: "Welcome bonus", on: "join", who: "sponsor", amount: { fixed: 100 } }],
    settings: { activePV: 0, cycle: "monthly" },
  }) },
];

export const skyPlanTemplateText = () => JSON.stringify(SKYPLAN_TEMPLATE, null, 2);

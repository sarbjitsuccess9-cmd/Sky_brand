import "server-only";
import { one, query } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { resolveImage } from "@/lib/media";
import { CHANNEL_JOIN, CHANNEL_SQL } from "@/features/catalog/channels";
import { maskMembers } from "@/features/mlm/profile/visibility";

// Read side of the MLM network (/network, /admin/mlm). Every member query takes the member id from the session.
const num = (v: unknown) => Number(v ?? 0) || 0;

export type MemberSummary = {
  id: number;
  code: string;
  name: string;
  city: string | null;
  state: string | null;
  joinedAt: string;
  sponsor: { code: string; name: string } | null;
  side: "L" | "R" | null;
  legs: { leftTotal: number; rightTotal: number; leftCarry: number; rightCarry: number; matched: number; firstPairDone: boolean };
  wallet: { balance: number; earned: number; withdrawn: number };
  team: { left: number; right: number; direct: number };
  kyc: boolean;
  payout: { upi: string | null; bank: string | null };
};

export async function getMemberSummary(memberId: number): Promise<MemberSummary | null> {
  const r = await one<Record<string, unknown>>(
    `SELECT m.id, m.user_id, m.name, m.city, m.state, m.registration_date, m.is_kyc_verified, m.upi_id, m.bank_account_number,
            n.position, n.joined_at, s.user_id AS sponsor_code, s.name AS sponsor_name,
            v.left_total, v.right_total, v.left_carry, v.right_carry, v.matched_total, v.first_pair_done,
            w.balance, w.total_earned, w.withdrawn,
            (SELECT COUNT(*) FROM mlm_closure c WHERE c.ancestor_id = m.id AND c.leg = 'L') AS team_l,
            (SELECT COUNT(*) FROM mlm_closure c WHERE c.ancestor_id = m.id AND c.leg = 'R') AS team_r,
            (SELECT COUNT(*) FROM mlm_nodes d WHERE d.sponsor_member_id = m.id) AS direct
     FROM m_vendor_list m
     LEFT JOIN mlm_nodes n ON n.member_id = m.id
     LEFT JOIN m_vendor_list s ON s.id = n.sponsor_member_id
     LEFT JOIN mlm_leg_volume v ON v.member_id = m.id
     LEFT JOIN mlm_wallets w ON w.member_id = m.id
     WHERE m.id = ?`,
    [memberId],
  );
  if (!r) return null;
  const bank = r.bank_account_number ? `•••• ${String(r.bank_account_number).slice(-4)}` : null;
  return {
    id: num(r.id),
    code: String(r.user_id),
    name: String(r.name ?? ""),
    city: (r.city as string) ?? null,
    state: (r.state as string) ?? null,
    joinedAt: String(r.joined_at ?? r.registration_date ?? ""),
    sponsor: r.sponsor_code ? { code: String(r.sponsor_code), name: String(r.sponsor_name ?? "") } : null,
    side: (r.position as "L" | "R" | null) ?? null,
    legs: { leftTotal: num(r.left_total), rightTotal: num(r.right_total), leftCarry: num(r.left_carry), rightCarry: num(r.right_carry), matched: num(r.matched_total), firstPairDone: Boolean(num(r.first_pair_done)) },
    wallet: { balance: num(r.balance), earned: num(r.total_earned), withdrawn: num(r.withdrawn) },
    team: { left: num(r.team_l), right: num(r.team_r), direct: num(r.direct) },
    kyc: Boolean(r.is_kyc_verified),
    payout: { upi: (r.upi_id as string) || null, bank },
  };
}

/* ── Tree ─────────────────────────────────────────────────────────────────────────────── */
export type TreeNode = {
  id: number;
  code: string;
  name: string;
  city: string | null;
  state: string | null;
  joinedAt: string;
  teamL: number;
  teamR: number;
  matched: number;
  status: string;
  left: TreeNode | null;
  right: TreeNode | null;
};

/** Is `memberId` the viewer or somewhere below them? (Members may only open their own downline.) */
export async function inDownline(viewerId: number, memberId: number): Promise<boolean> {
  return Boolean(await one("SELECT 1 FROM mlm_closure WHERE ancestor_id = ? AND descendant_id = ?", [viewerId, memberId]));
}

/** `levels` levels of the binary tree under `rootId`, as a nested structure. */
export async function getTree(rootId: number, levels = 4): Promise<TreeNode | null> {
  const rows = await query<Record<string, unknown>>(
    `SELECT n.member_id, n.parent_member_id, n.position, n.state, n.status, n.joined_at, m.user_id, m.name, m.city,
            (SELECT COUNT(*) FROM mlm_closure x WHERE x.ancestor_id = n.member_id AND x.leg = 'L') AS team_l,
            (SELECT COUNT(*) FROM mlm_closure x WHERE x.ancestor_id = n.member_id AND x.leg = 'R') AS team_r,
            COALESCE(v.matched_total, 0) AS matched
     FROM mlm_closure c
     JOIN mlm_nodes n ON n.member_id = c.descendant_id
     JOIN m_vendor_list m ON m.id = n.member_id
     LEFT JOIN mlm_leg_volume v ON v.member_id = n.member_id
     WHERE c.ancestor_id = ? AND c.depth <= ?
     ORDER BY c.depth`,
    [rootId, levels],
  );
  const map = new Map<number, TreeNode & { parent: number | null; pos: string | null }>();
  for (const r of rows) {
    map.set(num(r.member_id), {
      id: num(r.member_id),
      code: String(r.user_id),
      name: String(r.name ?? ""),
      city: (r.city as string) ?? null,
      state: (r.state as string) ?? null,
      joinedAt: String(r.joined_at ?? ""),
      teamL: num(r.team_l),
      teamR: num(r.team_r),
      matched: num(r.matched),
      status: String(r.status ?? "active"),
      left: null,
      right: null,
      parent: r.parent_member_id == null ? null : num(r.parent_member_id),
      pos: (r.position as string) ?? null,
    });
  }
  await maskMembers(rootId, [...map.values()]); // privacy choices (name / city / tree visibility) of everyone below the viewer
  for (const n of map.values()) {
    if (n.id === rootId || n.parent == null) continue;
    const p = map.get(n.parent);
    if (p) p[n.pos === "R" ? "right" : "left"] = n;
  }
  const strip = (n: TreeNode | null): TreeNode | null =>
    n ? { id: n.id, code: n.code, name: n.name, city: n.city, state: n.state, joinedAt: n.joinedAt, teamL: n.teamL, teamR: n.teamR, matched: n.matched, status: n.status, left: strip(n.left), right: strip(n.right) } : null;
  return strip(map.get(rootId) ?? null);
}

/* ── Team & states ────────────────────────────────────────────────────────────────────── */
export type StateCount = { state: string | null; members: number; cities: string[] };

export async function statesCovered(memberId: number): Promise<StateCount[]> {
  const rows = await query<{ state: string | null; members: number; cities: string | null }>(
    `SELECT COALESCE(NULLIF(m.state, ''), n.state) AS state, COUNT(*) AS members,
            GROUP_CONCAT(DISTINCT COALESCE(NULLIF(m.city, ''), n.city) ORDER BY 1 SEPARATOR '|') AS cities
     FROM mlm_closure c JOIN mlm_nodes n ON n.member_id = c.descendant_id JOIN m_vendor_list m ON m.id = n.member_id
     WHERE c.ancestor_id = ? AND c.depth > 0
     GROUP BY COALESCE(NULLIF(m.state, ''), n.state) ORDER BY members DESC`,
    [memberId],
  );
  return rows.map((r) => ({ state: r.state, members: num(r.members), cities: (r.cities ?? "").split("|").filter(Boolean) }));
}

export type TeamMember = { id: number; code: string; name: string; city: string | null; state: string | null; side: "L" | "R" | null; joinedAt: string; depth: number };

export async function directTeam(memberId: number, limit = 50): Promise<TeamMember[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT n.member_id, m.user_id, m.name, n.city, n.state, c.leg, n.joined_at, c.depth
     FROM mlm_nodes n JOIN m_vendor_list m ON m.id = n.member_id
     JOIN mlm_closure c ON c.ancestor_id = ? AND c.descendant_id = n.member_id
     WHERE n.sponsor_member_id = ? ORDER BY n.joined_at DESC LIMIT ?`,
    [memberId, memberId, limit],
  );
  return maskMembers(memberId, rows.map(toTeam));
}

export async function recentJoins(memberId: number, limit = 8): Promise<TeamMember[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT n.member_id, m.user_id, m.name, n.city, n.state, c.leg, n.joined_at, c.depth
     FROM mlm_closure c JOIN mlm_nodes n ON n.member_id = c.descendant_id JOIN m_vendor_list m ON m.id = n.member_id
     WHERE c.ancestor_id = ? AND c.depth > 0 ORDER BY n.joined_at DESC LIMIT ?`,
    [memberId, limit],
  );
  return maskMembers(memberId, rows.map(toTeam)); // honours each member's privacy choices
}

const toTeam = (r: Record<string, unknown>): TeamMember => ({
  id: num(r.member_id),
  code: String(r.user_id),
  name: String(r.name ?? ""),
  city: (r.city as string) ?? null,
  state: (r.state as string) ?? null,
  side: (r.leg as "L" | "R" | null) ?? null,
  joinedAt: String(r.joined_at ?? ""),
  depth: num(r.depth),
});

/* ── Shop ─────────────────────────────────────────────────────────────────────────────── */
export type MlmProduct = {
  id: number;
  name: string;
  image: string;
  price: number;
  mrp: number;
  stock: number;
  commission: number; // binary value (money added to uplines' legs)
  directBonus: number; // direct income to the recruiter
  spill: number; // spill income to the recruiter (3rd+ direct, after their first pair)
  kind: string | null;
  moq: number;
  joining: boolean;
};

/** mlm = mlm_special products (approved); repurchase = B2B products bought in MOQ quantities (VISIBLE_IN). */
export async function shopProducts(kind: "mlm" | "repurchase", q = ""): Promise<MlmProduct[]> {
  const where = kind === "mlm" ? "pc.channel = 'mlm_special' AND pc.approved = 1" : `${CHANNEL_SQL} = 'b2b'`;
  const params: unknown[] = [];
  let search = "";
  if (q.trim()) {
    search = " AND p.name LIKE ?";
    params.push(`%${q.trim()}%`);
  }
  const rows = await query<Record<string, unknown>>(
    `SELECT p.id, p.name, p.image_path, p.price, p.reg_price, p.stock, pc.mlm_commission, pc.mlm_direct_bonus, pc.mlm_binary_value, pc.mlm_direct_income, pc.mlm_spill_income, pc.mlm_kind, pc.moq, pc.is_joining_pack
     FROM product_list p ${CHANNEL_JOIN}
     WHERE p.status = 1 AND p.delete_flag = 0 AND ${where}${search}
     ORDER BY pc.is_joining_pack DESC, COALESCE(pc.mlm_binary_value, pc.mlm_commission) DESC, p.id DESC LIMIT 60`,
    params,
  );
  return rows.map(toProduct);
}

const toProduct = (r: Record<string, unknown>): MlmProduct => ({
  id: num(r.id),
  name: String(r.name ?? ""),
  image: resolveImage(r.image_path as string),
  price: toNumber(r.price as string),
  mrp: toNumber(r.reg_price as string),
  stock: toNumber(r.stock as string),
  commission: num(r.mlm_binary_value ?? r.mlm_commission),
  directBonus: num(r.mlm_direct_income ?? r.mlm_direct_bonus),
  spill: num(r.mlm_spill_income),
  kind: (r.mlm_kind as string) ?? null,
  moq: Math.max(1, num(r.moq) || 1),
  joining: Boolean(r.is_joining_pack),
});

/** Prices and rules straight from the DB for checkout (never trust the browser). */
export async function productsForCheckout(ids: number[]) {
  if (!ids.length) return [];
  const rows = await query<Record<string, unknown>>(
    `SELECT p.id, p.name, p.image_path, p.price, p.reg_price, p.stock, pc.mlm_commission, pc.mlm_direct_bonus, pc.mlm_binary_value, pc.mlm_direct_income, pc.mlm_spill_income, pc.mlm_kind, pc.moq, pc.is_joining_pack,
            ${CHANNEL_SQL} AS channel, pc.approved
     FROM product_list p ${CHANNEL_JOIN}
     WHERE p.status = 1 AND p.delete_flag = 0 AND p.id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  return rows.map((r) => ({ ...toProduct(r), channel: String(r.channel), approved: r.approved == null ? 1 : num(r.approved) }));
}

/* ── Orders, wallet ───────────────────────────────────────────────────────────────────── */
export type MlmOrder = { purpose: string; id: number; code: string; total: number; status: number; paymentStatus: string; paymentMethod: string; kind: string; deliverTo: string; recipient: string; createdAt: string; commission: number; commissioned: boolean };

export async function myOrders(memberId: number, scope: "all" | "personal" | "team" = "all"): Promise<MlmOrder[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT o.id, o.code, o.total_amount, o.status, o.payment_status, o.payment_method, o.recipient_name, o.date_created,
            mo.kind, mo.deliver_to, mo.purpose, mo.commission_total, (r.order_id IS NOT NULL) AS commissioned
     FROM mlm_orders mo JOIN order_list o ON o.id = mo.order_id LEFT JOIN mlm_order_runs r ON r.order_id = mo.order_id
     WHERE mo.member_id = ? AND (? = 'all' OR (? = 'personal' AND mo.purpose = 'personal') OR (? = 'team' AND mo.purpose <> 'personal')) ORDER BY o.date_created DESC LIMIT 100`,
    [memberId, scope, scope, scope],
  );
  return rows.map(toOrder);
}

const toOrder = (r: Record<string, unknown>): MlmOrder => ({
  purpose: String(r.purpose ?? "team"),
  id: num(r.id),
  code: String(r.code),
  total: num(r.total_amount),
  status: num(r.status),
  paymentStatus: String(r.payment_status ?? "pending"),
  paymentMethod: String(r.payment_method ?? ""),
  kind: String(r.kind ?? "mlm"),
  deliverTo: String(r.deliver_to ?? "self"),
  recipient: String(r.recipient_name ?? ""),
  createdAt: String(r.date_created ?? ""),
  commission: num(r.commission_total),
  commissioned: Boolean(num(r.commissioned)),
});

export async function myOrder(memberId: number, orderId: number) {
  const r = await one<Record<string, unknown>>(
    `SELECT o.id, o.code, o.total_amount, o.status, o.payment_status, o.payment_method, o.recipient_name, o.recipient_phone, o.delivery_address,
            o.tracking_id, o.date_created, mo.kind, mo.deliver_to, mo.purpose, mo.discount, mo.coupon_code, mo.commission_total, (r.order_id IS NOT NULL) AS commissioned
     FROM mlm_orders mo JOIN order_list o ON o.id = mo.order_id LEFT JOIN mlm_order_runs r ON r.order_id = mo.order_id
     WHERE mo.member_id = ? AND mo.order_id = ?`,
    [memberId, orderId],
  );
  if (!r) return null;
  const [items, log, services] = await Promise.all([
    query<{ id: number; product_id: number; product_name: string; quantity: number; price: string; total: string }>(
      "SELECT id, product_id, product_name, quantity, price, total FROM order_items WHERE order_id = ?",
      [orderId],
    ),
    query<{ status: string; notes: string | null; date_created: string }>("SELECT status, notes, date_created FROM order_status_log WHERE order_id = ? ORDER BY date_created, id", [orderId]),
    query<{ id: number; item_name: string; step: string; status: string; note: string | null; updated_at: string }>(
      "SELECT id, item_name, step, status, note, updated_at FROM mlm_service_tracking WHERE order_id = ? ORDER BY id",
      [orderId],
    ),
  ]);
  return { ...toOrder(r), discount: num(r.discount), couponCode: (r.coupon_code as string) ?? null, phone: String(r.recipient_phone ?? ""), address: String(r.delivery_address ?? ""), tracking: (r.tracking_id as string) ?? null, items, log, services };
}

export type LedgerRow = { id: number; kind: string; leg: string | null; amount: number; note: string | null; order_code: string | null; created_at: string };

export async function myLedger(memberId: number, limit = 100): Promise<LedgerRow[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT l.id, l.kind, l.leg, l.amount, l.note, o.code AS order_code, l.created_at
     FROM mlm_ledger l LEFT JOIN order_list o ON o.id = l.source_order_id
     WHERE l.member_id = ? ORDER BY l.created_at DESC, l.id DESC LIMIT ?`,
    [memberId, limit],
  );
  return rows.map((r) => ({ id: num(r.id), kind: String(r.kind), leg: (r.leg as string) ?? null, amount: num(r.amount), note: (r.note as string) ?? null, order_code: (r.order_code as string) ?? null, created_at: String(r.created_at) }));
}

export type WithdrawalRow = { id: number; member_id: number; amount: number; status: string; reference: string | null; note: string | null; requested_at: string; processed_at: string | null; code?: string; name?: string; bank_snapshot?: string | null };

export async function myWithdrawals(memberId: number): Promise<WithdrawalRow[]> {
  const rows = await query<Record<string, unknown>>("SELECT * FROM mlm_withdrawals WHERE member_id = ? ORDER BY requested_at DESC LIMIT 50", [memberId]);
  return rows.map(toWithdrawal);
}

const toWithdrawal = (r: Record<string, unknown>): WithdrawalRow => ({
  id: num(r.id),
  member_id: num(r.member_id),
  amount: num(r.amount),
  status: String(r.status),
  reference: (r.reference as string) ?? null,
  note: (r.note as string) ?? null,
  requested_at: String(r.requested_at),
  processed_at: (r.processed_at as string) ?? null,
  code: (r.user_id as string) ?? undefined,
  name: (r.name as string) ?? undefined,
  bank_snapshot: (r.bank_snapshot as string) ?? null,
});

/* ── Staff (/admin/mlm) ───────────────────────────────────────────────────────────────── */
export async function adminWithdrawals(): Promise<WithdrawalRow[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT w.*, m.user_id, m.name FROM mlm_withdrawals w JOIN m_vendor_list m ON m.id = w.member_id
     ORDER BY w.status IN ('paid','rejected'), w.requested_at DESC LIMIT 200`,
  );
  return rows.map(toWithdrawal);
}

export async function adminPendingProducts() {
  return query<{ product_id: number; name: string; price: string; binary: string | null; direct: string | null; spill: string | null; mlm_kind: string | null; listed_by_role: string; listed_by_id: number | null; approved: number }>(
    `SELECT pc.product_id, p.name, p.price, COALESCE(pc.mlm_binary_value, pc.mlm_commission) AS \`binary\`, COALESCE(pc.mlm_direct_income, pc.mlm_direct_bonus) AS direct,
            pc.mlm_spill_income AS spill, pc.mlm_kind, pc.listed_by_role, pc.listed_by_id, pc.approved
     FROM sky_product_channels pc JOIN product_list p ON p.id = pc.product_id
     WHERE pc.channel = 'mlm_special' ORDER BY pc.approved, pc.updated_at DESC LIMIT 200`,
  );
}

export async function adminMlmOrders() {
  const rows = await query<Record<string, unknown>>(
    `SELECT o.id, o.code, o.total_amount, o.status, o.payment_status, o.payment_method, o.recipient_name, o.date_created,
            mo.kind, mo.deliver_to, mo.commission_total, (r.order_id IS NOT NULL) AS commissioned, m.user_id, m.name
     FROM mlm_orders mo JOIN order_list o ON o.id = mo.order_id JOIN m_vendor_list m ON m.id = mo.member_id
     LEFT JOIN mlm_order_runs r ON r.order_id = mo.order_id
     ORDER BY (r.order_id IS NOT NULL), o.date_created DESC LIMIT 100`,
  );
  return rows.map((r) => ({ ...toOrder(r), memberCode: String(r.user_id), memberName: String(r.name ?? "") }));
}

export async function adminNetworkStats() {
  return one<{ members: number; paid_out: string; pending: number; pending_amount: string; matched: string }>(
    `SELECT (SELECT COUNT(*) FROM mlm_nodes) AS members,
            (SELECT COALESCE(SUM(withdrawn), 0) FROM mlm_wallets) AS paid_out,
            (SELECT COUNT(*) FROM mlm_withdrawals WHERE status IN ('requested','approved')) AS pending,
            (SELECT COALESCE(SUM(amount), 0) FROM mlm_withdrawals WHERE status IN ('requested','approved')) AS pending_amount,
            (SELECT COALESCE(SUM(matched_total), 0) FROM mlm_leg_volume) AS matched`,
  );
}

export async function findMemberByCode(code: string) {
  return one<{ id: number; user_id: string; name: string }>("SELECT id, user_id, name FROM m_vendor_list WHERE user_id = ? OR email = ? LIMIT 1", [code.trim(), code.trim()]);
}

/** Members who joined with this member's referral ID but haven't been given a seat yet (shown above the tree to drag in). */
export type WaitingMember = { id: number; code: string; name: string; city: string | null };
export async function waitingDirects(memberId: number): Promise<WaitingMember[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT m.id, m.user_id, m.name, m.city FROM m_vendor_list m JOIN m_vendor_list s ON s.id = ?
     WHERE m.sponsor_id = s.user_id AND m.id <> s.id AND NOT EXISTS (SELECT 1 FROM mlm_nodes n WHERE n.member_id = m.id)
     ORDER BY m.registration_date LIMIT 50`,
    [memberId],
  );
  return rows.map((r) => ({ id: num(r.id), code: String(r.user_id), name: String(r.name ?? ""), city: (r.city as string) ?? null }));
}

/* ── Joining products (share links + sign-up chooser) ─────────────────────────────────────────────────────────── */
export type JoinProduct = { id: number; name: string; price: number; image: string; kind: string | null };

/** Approved MLM products someone can join with. Public data only (no commission amounts). */
export async function listJoinProducts(): Promise<JoinProduct[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT p.id, p.name, p.price, p.image_path, pc.mlm_kind FROM product_list p JOIN sky_product_channels pc ON pc.product_id = p.id
     WHERE pc.channel = 'mlm_special' AND pc.approved = 1 AND p.status = 1 AND p.delete_flag = 0
     ORDER BY pc.is_joining_pack DESC, p.price LIMIT 40`,
  );
  return rows.map((r) => ({ id: num(r.id), name: String(r.name ?? ""), price: toNumber(r.price as string), image: resolveImage(r.image_path as string), kind: (r.mlm_kind as string) ?? null }));
}

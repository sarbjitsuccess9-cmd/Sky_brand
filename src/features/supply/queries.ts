import "server-only";
import { one, query } from "@/lib/db";
import { resolveImage } from "@/lib/media";
import { toNumber } from "@/lib/format";
import { CHANNEL_JOIN, CHANNEL_SQL } from "@/features/catalog/channels";
import type { BookingRow, ConnRow, DirRow, MemberRole, Me, Message, PipelineRow, ProductOpt, ReorderRow, ServiceOrderRow, ServiceRow, StepRow, StoreRow } from "./types";

// Read-side SQL for the supply network. Members are (role, id): entrepreneur = eb_vendor_list, vendor = vendor_list
// (B2B), retailer = b_vendor_list. Table/column names below are constants, never user input.

/** Every business on Sky that can be a supplier/partner, as one derived table (role, id, name, category, city, state, image, about). */
const MEMBERS = `(
  SELECT 'entrepreneur' AS role, e.id, e.business_name AS name, COALESCE(e.business_category,'') AS category, COALESCE(e.business_city,'') AS city,
         COALESCE(e.business_state,'') AS state, e.profile_image AS image, e.business_description AS about
    FROM eb_vendor_list e WHERE e.is_active = 1 AND e.business_name <> ''
  UNION ALL
  SELECT 'vendor', v.id, v.shop_name COLLATE utf8mb4_unicode_ci, COALESCE(v.b_type,'') COLLATE utf8mb4_unicode_ci, '', '', v.avatar COLLATE utf8mb4_unicode_ci, NULL
    FROM vendor_list v WHERE v.delete_flag = 0 AND v.status = 1 AND v.shop_type_id <> 9
  UNION ALL
  SELECT 'retailer', b.id, b.company_name, COALESCE(b.business_category,''), COALESCE(b.company_city,''), COALESCE(b.company_state,''), b.profile_image, NULL
    FROM b_vendor_list b WHERE b.is_active = 1 AND b.company_name <> ''
) m`;

const OWNER_COL: Record<MemberRole, string> = { entrepreneur: "eb_vendor_id", vendor: "vendor_id", retailer: "b_vendor_id" };
const OWN_PRODUCTS = `
  (SELECT COUNT(*) FROM product_list p WHERE p.delete_flag = 0 AND p.status = 1 AND (
     (m.role = 'entrepreneur' AND p.eb_vendor_id = m.id) OR (m.role = 'vendor' AND p.vendor_id = m.id) OR (m.role = 'retailer' AND p.b_vendor_id = m.id))) AS products,
  (SELECT COUNT(*) FROM product_list p ${CHANNEL_JOIN} WHERE p.delete_flag = 0 AND p.status = 1 AND ${CHANNEL_SQL} = 'b2b' AND (
     (m.role = 'entrepreneur' AND p.eb_vendor_id = m.id) OR (m.role = 'vendor' AND p.vendor_id = m.id) OR (m.role = 'retailer' AND p.b_vendor_id = m.id))) AS moq_products`;
const SUPPLIER_RATING = `
  (SELECT ROUND(AVG(r.stars), 1) FROM sky_ratings r WHERE r.target_type = 'supplier' AND r.target_role = m.role AND r.target_id = m.id) AS rating_avg,
  (SELECT COUNT(*) FROM sky_ratings r WHERE r.target_type = 'supplier' AND r.target_role = m.role AND r.target_id = m.id) AS rating_n`;

// ── Directory ───────────────────────────────────────────────────────────────────────────────
export type DirFilters = { q?: string; category?: string; city?: string; role?: string; moq?: boolean };

export async function listDirectory(me: Me, f: DirFilters = {}): Promise<DirRow[]> {
  const w: string[] = ["NOT (m.role = ? AND m.id = ?)"];
  const p: unknown[] = [me.role, me.id];
  if (f.q) (w.push("(m.name LIKE ? OR m.category LIKE ? OR m.city LIKE ? OR m.about LIKE ?)"), p.push(...Array(4).fill(`%${f.q}%`)));
  if (f.category) (w.push("m.category LIKE ?"), p.push(`%${f.category}%`));
  if (f.city) (w.push("m.city LIKE ?"), p.push(`%${f.city}%`));
  if (f.role && ["entrepreneur", "vendor", "retailer"].includes(f.role)) (w.push("m.role = ?"), p.push(f.role));
  // Privacy: other businesses appear only if they chose "public", listed B2B products for supply, or are already connected.
  const having = `HAVING (vis = 'public' OR moq_products > 0 OR conn_status IS NOT NULL)${f.moq ? " AND moq_products > 0" : ""}`;
  const rows = await query<Omit<DirRow, "conn_incoming"> & { c_from_role: string | null; c_from_id: number | null; vis?: string }>(
    `SELECT m.role, m.id, m.name, m.category, m.city, m.state, m.image, m.about, ${OWN_PRODUCTS}, ${SUPPLIER_RATING},
            c.id AS conn_id, c.status AS conn_status, c.from_role AS c_from_role, c.from_id AS c_from_id,
            COALESCE((SELECT pp.directory_visibility FROM sky_privacy_prefs pp WHERE pp.user_role = m.role COLLATE utf8mb4_unicode_ci AND pp.user_id = m.id LIMIT 1), 'hidden') AS vis
     FROM ${MEMBERS}
     LEFT JOIN sky_supply_connections c ON
       (c.from_role = ? AND c.from_id = ? AND c.to_role = m.role AND c.to_id = m.id) OR (c.to_role = ? AND c.to_id = ? AND c.from_role = m.role AND c.from_id = m.id)
     WHERE ${w.join(" AND ")} ${having}
     ORDER BY (c.status = 'accepted') DESC, moq_products > 0 DESC, rating_n DESC, m.name LIMIT 60`,
    [me.role, me.id, me.role, me.id, ...p],
  );
  return rows.map(({ c_from_role, c_from_id, vis: _vis, ...r }) => ({
    ...r,
    image: r.image ? resolveImage(r.image) : null,
    rating_avg: r.rating_avg === null ? null : Number(r.rating_avg),
    rating_n: Number(r.rating_n),
    products: Number(r.products),
    moq_products: Number(r.moq_products),
    conn_incoming: r.conn_id !== null && !(c_from_role === me.role && c_from_id === me.id),
  }));
}

export async function directoryFacets(): Promise<{ cities: string[]; categories: string[] }> {
  const rows = await query<{ city: string; category: string }>(`SELECT m.city, m.category FROM ${MEMBERS}`);
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { cities: uniq(rows.map((r) => r.city)), categories: uniq(rows.map((r) => r.category)) };
}

// ── Connections + threads ────────────────────────────────────────────────────────────────────
export async function listConnections(me: Me): Promise<ConnRow[]> {
  const rows = await query<
    Omit<ConnRow, "incoming" | "my_stars" | "unread"> & { from_role: string; from_id: number; unread: number; my_stars: number | null; to_role: string; to_id: number }
  >(
    `SELECT c.id, c.relation, c.note, c.status, c.created_at, c.from_role, c.from_id, c.to_role, c.to_id,
            m.role, m.id AS other_id, m.name, m.category, m.city, m.image,
            (SELECT COUNT(*) FROM biz_messages x JOIN biz_threads bt ON bt.id = x.thread_id WHERE bt.context_type = 'supply' AND bt.context_ref = CAST(c.id AS CHAR) COLLATE utf8mb4_unicode_ci AND x.read_at IS NULL AND NOT (x.sender_role = ? AND x.sender_id = ?)) AS unread,
            (SELECT r.stars FROM sky_ratings r WHERE r.target_type = 'supplier' AND r.target_role = m.role AND r.target_id = m.id AND r.rater_role = ? AND r.rater_id = ?) AS my_stars
     FROM sky_supply_connections c
     JOIN ${MEMBERS} ON m.role = IF(c.from_role = ? AND c.from_id = ?, c.to_role, c.from_role) AND m.id = IF(c.from_role = ? AND c.from_id = ?, c.to_id, c.from_id)
     WHERE (c.from_role = ? AND c.from_id = ?) OR (c.to_role = ? AND c.to_id = ?)
     ORDER BY FIELD(c.status, 'pending', 'accepted', 'declined'), c.created_at DESC`,
    [me.role, me.id, me.role, me.id, me.role, me.id, me.role, me.id, me.role, me.id, me.role, me.id],
  );
  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    other_id: r.other_id,
    name: r.name,
    category: r.category,
    city: r.city,
    image: r.image ? resolveImage(r.image) : null,
    relation: r.relation,
    note: r.note,
    status: r.status,
    incoming: !(r.from_role === me.role && r.from_id === me.id),
    unread: Number(r.unread),
    my_stars: r.my_stars === null ? null : Number(r.my_stars),
    created_at: r.created_at,
  }));
}

/** Is `me` one of the two sides of this connection? */
export async function connectionFor(me: Me, id: number) {
  return one<{ id: number; from_role: string; from_id: number; to_role: string; to_id: number; status: string }>(
    "SELECT id, from_role, from_id, to_role, to_id, status FROM sky_supply_connections WHERE id = ? AND ((from_role = ? AND from_id = ?) OR (to_role = ? AND to_id = ?))",
    [id, me.role, me.id, me.role, me.id],
  );
}

export async function listMessages(me: Me, connId: number): Promise<Message[]> {
  if (!(await connectionFor(me, connId))) return [];
  const rows = await query<{ id: number; sender_role: string; sender_id: number; body: string; created_at: string }>(
    "SELECT m.id, m.sender_role, m.sender_id, m.body, m.created_at FROM biz_messages m JOIN biz_threads t ON t.id = m.thread_id WHERE t.context_type = 'supply' AND t.context_ref = ? ORDER BY m.id DESC LIMIT 100",
    [String(connId)],
  );
  return rows.reverse().map((r) => ({ id: r.id, mine: r.sender_role === me.role && r.sender_id === me.id, body: r.body, created_at: r.created_at }));
}

// ── Brand suppliers (also used by the MLM business builder) ───────────────────────────────────
export type BrandSupplier = {
  role: MemberRole;
  id: number;
  name: string;
  city: string;
  category: string;
  image: string | null;
  rating_avg: number | null;
  rating_n: number;
  connected: boolean; // accepted connection with this brand owner
  products: { id: number; name: string; price: number; moq: number | null; image: string }[];
};

/**
 * Suppliers a brand owner (eb_vendor_list.id) can source from: B2B sellers and businesses with MOQ (B2B-channel) products,
 * each with those products, plus whether the brand is already connected. Retail-only sellers are not suppliers.
 */
export async function listSuppliersForBrand(ebVendorId: number): Promise<BrandSupplier[]> {
  const prods = await query<{ id: number; name: string; price: string; moq: number | null; image_path: string; role: MemberRole; owner_id: number }>(
    `SELECT p.id, p.name, p.price, pc.moq, p.image_path,
            CASE WHEN p.vendor_id > 0 THEN 'vendor' WHEN p.eb_vendor_id IS NOT NULL THEN 'entrepreneur' END AS role,
            CASE WHEN p.vendor_id > 0 THEN p.vendor_id ELSE p.eb_vendor_id END AS owner_id
     FROM product_list p ${CHANNEL_JOIN}
     WHERE p.delete_flag = 0 AND p.status = 1 AND ${CHANNEL_SQL} = 'b2b' AND COALESCE(pc.approved, 1) = 1
       AND (p.vendor_id > 0 OR (p.eb_vendor_id IS NOT NULL AND p.eb_vendor_id <> ?))
     ORDER BY p.id DESC LIMIT 400`,
    [ebVendorId],
  );
  if (!prods.length) return [];
  const keys = [...new Map(prods.map((r) => [`${r.role}:${r.owner_id}`, r])).values()];
  const cond = keys.map(() => "(m.role = ? AND m.id = ?)").join(" OR ");
  const members = await query<{ role: MemberRole; id: number; name: string; category: string; city: string; image: string | null; rating_avg: number | null; rating_n: number }>(
    `SELECT m.role, m.id, m.name, m.category, m.city, m.image, ${SUPPLIER_RATING} FROM ${MEMBERS} WHERE ${cond}`,
    keys.flatMap((k) => [k.role, k.owner_id]),
  );
  const links = await query<{ role: string; id: number }>(
    `SELECT IF(from_role = 'entrepreneur' AND from_id = ?, to_role, from_role) AS role, IF(from_role = 'entrepreneur' AND from_id = ?, to_id, from_id) AS id
     FROM sky_supply_connections WHERE status = 'accepted' AND ((from_role = 'entrepreneur' AND from_id = ?) OR (to_role = 'entrepreneur' AND to_id = ?))`,
    [ebVendorId, ebVendorId, ebVendorId, ebVendorId],
  );
  const linked = new Set(links.map((l) => `${l.role}:${l.id}`));
  return members
    .map((m) => ({
      role: m.role,
      id: m.id,
      name: m.name,
      city: m.city,
      category: m.category,
      image: m.image ? resolveImage(m.image) : null,
      rating_avg: m.rating_avg === null ? null : Number(m.rating_avg),
      rating_n: Number(m.rating_n),
      connected: linked.has(`${m.role}:${m.id}`),
      products: prods
        .filter((p) => p.role === m.role && p.owner_id === m.id)
        .map((p) => ({ id: p.id, name: p.name, price: toNumber(p.price), moq: p.moq === null ? null : Number(p.moq), image: resolveImage(p.image_path) })),
    }))
    .sort((a, b) => Number(b.connected) - Number(a.connected) || b.products.length - a.products.length);
}

// ── Pipelines ───────────────────────────────────────────────────────────────────────────────
export async function listPipelines(me: Me): Promise<PipelineRow[]> {
  const rows = await query<{ id: number; name: string; description: string | null; status: PipelineRow["status"] }>(
    "SELECT id, name, description, status FROM sky_pipelines WHERE owner_role = ? AND owner_id = ? ORDER BY updated_at DESC",
    [me.role, me.id],
  );
  if (!rows.length) return [];
  const steps = await query<{ id: number; pipeline_id: number; kind: StepRow["kind"]; label: string; ref_type: string | null; ref_id: string | null; config: string | null }>(
    `SELECT id, pipeline_id, kind, label, ref_type, ref_id, config FROM sky_pipeline_steps WHERE pipeline_id IN (${rows.map(() => "?").join(",")}) ORDER BY position, id`,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({
    ...r,
    steps: steps
      .filter((s) => s.pipeline_id === r.id)
      .map((s) => {
        let config: Record<string, unknown> = {};
        try {
          config = s.config ? (JSON.parse(s.config) as Record<string, unknown>) : {};
        } catch {}
        return { id: s.id, kind: s.kind, label: s.label, ref_type: s.ref_type, ref_id: s.ref_id, config };
      }),
  }));
}

/** The member's own products (for reorder rules). */
export async function myProducts(me: Me): Promise<ProductOpt[]> {
  const rows = await query<{ id: number; name: string; stock: string | null }>(
    `SELECT id, name, stock FROM product_list WHERE delete_flag = 0 AND ${OWNER_COL[me.role]} = ? ORDER BY name LIMIT 300`,
    [me.id],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, stock: toNumber(r.stock) }));
}

export async function listReorderRules(me: Me): Promise<ReorderRow[]> {
  const rows = await query<Omit<ReorderRow, "stock" | "is_active"> & { stock: string | null; is_active: number }>(
    `SELECT r.id, r.product_id, p.name AS product_name, p.stock, r.reorder_point, r.reorder_qty, r.supplier_connection_id, r.is_active,
            (SELECT m.name FROM sky_supply_connections c JOIN ${MEMBERS} ON m.role = IF(c.from_role = ? AND c.from_id = ?, c.to_role, c.from_role)
               AND m.id = IF(c.from_role = ? AND c.from_id = ?, c.to_id, c.from_id) WHERE c.id = r.supplier_connection_id) AS supplier_name
     FROM sky_reorder_rules r JOIN product_list p ON p.id = r.product_id
     WHERE r.owner_role = ? AND r.owner_id = ? ORDER BY p.name`,
    [me.role, me.id, me.role, me.id, me.role, me.id],
  );
  return rows.map((r) => ({ ...r, stock: toNumber(r.stock), is_active: Boolean(r.is_active) }));
}

// ── Services ────────────────────────────────────────────────────────────────────────────────
const PROVIDER_NAME = `COALESCE(IF(s.provider_type = 'sky', 'Sky Brand', (SELECT m.name FROM ${MEMBERS} WHERE m.role = s.provider_role AND m.id = s.provider_id)), 'Member')`;

export async function listServices(me: Me): Promise<ServiceRow[]> {
  const rows = await query<Omit<ServiceRow, "mine" | "price"> & { price: string | number; mine: number }>(
    `SELECT s.id, s.slug, s.provider_type, ${PROVIDER_NAME} AS provider_name,
            (s.provider_type = 'member' AND s.provider_role = ? AND s.provider_id = ?) AS mine,
            s.name, s.category, s.description, s.price, s.unit, s.payment_timing, s.turnaround, s.status,
            (SELECT ROUND(AVG(r.stars), 1) FROM sky_ratings r WHERE r.target_type = 'service' AND r.target_id = s.id) AS rating_avg,
            (SELECT COUNT(*) FROM sky_ratings r WHERE r.target_type = 'service' AND r.target_id = s.id) AS rating_n,
            (SELECT r.stars FROM sky_ratings r WHERE r.target_type = 'service' AND r.target_id = s.id AND r.rater_role = ? AND r.rater_id = ?) AS my_stars
     FROM sky_automation_services s
     WHERE s.status = 'live' OR (s.provider_type = 'member' AND s.provider_role = ? AND s.provider_id = ?)
     ORDER BY s.provider_type = 'sky' DESC, s.sort_order, s.name`,
    [me.role, me.id, me.role, me.id, me.role, me.id],
  );
  return rows.map((r) => ({
    ...r,
    mine: Boolean(r.mine),
    price: Number(r.price),
    rating_avg: r.rating_avg === null ? null : Number(r.rating_avg),
    rating_n: Number(r.rating_n),
    my_stars: r.my_stars === null ? null : Number(r.my_stars),
  }));
}

type OrderBase = Omit<ServiceOrderRow, "amount" | "qty"> & { amount: string | number; qty: number };
const orderOut = (r: OrderBase): ServiceOrderRow => ({ ...r, amount: Number(r.amount), qty: Number(r.qty) });

/** Services I ordered. */
export async function listMyServiceOrders(me: Me): Promise<ServiceOrderRow[]> {
  const rows = await query<OrderBase>(
    `SELECT o.id, o.service_id, s.name AS service_name, ${PROVIDER_NAME} AS provider_name, ${PROVIDER_NAME} AS counterparty,
            o.qty, o.amount, o.payment_timing, o.payment_status, o.status, o.brief, o.created_at
     FROM sky_service_orders o JOIN sky_automation_services s ON s.id = o.service_id
     WHERE o.buyer_role = ? AND o.buyer_id = ? ORDER BY o.id DESC LIMIT 50`,
    [me.role, me.id],
  );
  return rows.map(orderOut);
}

/** Orders other members placed for services I list. */
export async function listIncomingServiceOrders(me: Me): Promise<ServiceOrderRow[]> {
  const rows = await query<OrderBase>(
    `SELECT o.id, o.service_id, s.name AS service_name, 'You' AS provider_name,
            COALESCE((SELECT m.name FROM ${MEMBERS} WHERE m.role = o.buyer_role AND m.id = o.buyer_id), 'Member') AS counterparty,
            o.qty, o.amount, o.payment_timing, o.payment_status, o.status, o.brief, o.created_at
     FROM sky_service_orders o JOIN sky_automation_services s ON s.id = o.service_id
     WHERE s.provider_type = 'member' AND s.provider_role = ? AND s.provider_id = ? ORDER BY o.id DESC LIMIT 50`,
    [me.role, me.id],
  );
  return rows.map(orderOut);
}

// ── Stores & warehousing ────────────────────────────────────────────────────────────────────
const parseList = (s: string | null): string[] => {
  try {
    const v: unknown = s ? JSON.parse(s) : [];
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};

export async function listStores(me?: Pick<Me, "city" | "pincode"> | null): Promise<StoreRow[]> {
  const rows = await query<Omit<StoreRow, "services" | "contacts" | "nearby" | "lat" | "lng" | "rate_per_sqft"> & { services: string | null; lat: string | null; lng: string | null; rate_per_sqft: string | null }>(
    "SELECT id, slug, name, kind, address_line, area, city, state, pincode, lat, lng, services, hours, capacity_sqft, rate_per_sqft, image FROM sky_stores WHERE is_active = 1 ORDER BY sort_order, name",
  );
  if (!rows.length) return [];
  const contacts = await query<{ store_id: number; name: string; role: string; phone: string | null; email: string | null; is_primary: number }>(
    `SELECT store_id, name, role, phone, email, is_primary FROM sky_store_contacts WHERE store_id IN (${rows.map(() => "?").join(",")}) ORDER BY is_primary DESC, sort_order`,
    rows.map((r) => r.id),
  );
  const city = (me?.city ?? "").trim().toLowerCase();
  const pin3 = (me?.pincode ?? "").trim().slice(0, 3);
  return rows.map((r) => ({
    ...r,
    lat: r.lat === null ? null : Number(r.lat),
    lng: r.lng === null ? null : Number(r.lng),
    rate_per_sqft: r.rate_per_sqft === null ? null : Number(r.rate_per_sqft),
    services: parseList(r.services),
    image: r.image ? resolveImage(r.image) : null,
    contacts: contacts.filter((c) => c.store_id === r.id).map((c) => ({ name: c.name, role: c.role, phone: c.phone, email: c.email, is_primary: Boolean(c.is_primary) })),
    nearby: (!!city && (r.city.toLowerCase() === city || (city === "delhi" && r.state.toLowerCase() === "delhi"))) || (!!pin3 && r.pincode.startsWith(pin3)),
  }));
}

export async function listMyBookings(me: Me): Promise<BookingRow[]> {
  const rows = await query<Omit<BookingRow, "est_amount"> & { est_amount: string | null }>(
    `SELECT b.id, b.store_id, s.name AS store_name, b.space_sqft, b.duration_months, b.goods_type, b.start_date, b.est_amount, b.payment_status, b.status, b.created_at
     FROM sky_warehouse_bookings b JOIN sky_stores s ON s.id = b.store_id WHERE b.member_role = ? AND b.member_id = ? ORDER BY b.id DESC LIMIT 30`,
    [me.role, me.id],
  );
  return rows.map((r) => ({ ...r, est_amount: r.est_amount === null ? null : Number(r.est_amount) }));
}

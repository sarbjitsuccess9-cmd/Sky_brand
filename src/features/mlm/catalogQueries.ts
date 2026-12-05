import "server-only";
import { query } from "@/lib/db";
import { resolveImage } from "@/lib/media";

// Read side for the services / franchise / inventory pages (member and admin).
const num = (v: unknown) => Number(v ?? 0) || 0;
const list = (v: unknown): string[] => {
  try {
    const a: unknown = JSON.parse(String(v ?? "[]"));
    return Array.isArray(a) ? a.map(String) : [];
  } catch {
    return [];
  }
};

export type MlmService = { id: number; slug: string; name: string; tagline: string | null; description: string | null; image: string; category: string; price: number | null; unit: string | null; is_active: number };
export async function listServices(all = false): Promise<MlmService[]> {
  const rows = await query<Record<string, unknown>>(`SELECT * FROM mlm_services ${all ? "" : "WHERE is_active = 1"} ORDER BY sort_order, id`);
  return rows.map((r) => ({ id: num(r.id), slug: String(r.slug), name: String(r.name), tagline: (r.tagline as string) ?? null, description: (r.description as string) ?? null, image: resolveImage(r.image as string), category: String(r.category), price: r.price == null ? null : num(r.price), unit: (r.unit as string) ?? null, is_active: num(r.is_active) }));
}

export type FranchiseModel = { id: number; slug: string; name: string; tier: string; tagline: string | null; description: string | null; image: string; investment: number; inventory_value: number; territory: string | null; margin: string | null; includes: string[]; is_active: number };
export async function listFranchiseModels(all = false): Promise<FranchiseModel[]> {
  const rows = await query<Record<string, unknown>>(`SELECT * FROM mlm_franchise_models ${all ? "" : "WHERE is_active = 1"} ORDER BY sort_order, id`);
  return rows.map((r) => ({ id: num(r.id), slug: String(r.slug), name: String(r.name), tier: String(r.tier), tagline: (r.tagline as string) ?? null, description: (r.description as string) ?? null, image: resolveImage(r.image as string), investment: num(r.investment), inventory_value: num(r.inventory_value), territory: (r.territory as string) ?? null, margin: (r.margin as string) ?? null, includes: list(r.includes), is_active: num(r.is_active) }));
}

export type InventoryPack = { id: number; slug: string; name: string; description: string | null; image: string; price: number; mrp: number; contents: string[]; is_active: number };
export async function listInventoryPacks(all = false): Promise<InventoryPack[]> {
  const rows = await query<Record<string, unknown>>(`SELECT * FROM mlm_inventory_packs ${all ? "" : "WHERE is_active = 1"} ORDER BY sort_order, id`);
  return rows.map((r) => ({ id: num(r.id), slug: String(r.slug), name: String(r.name), description: (r.description as string) ?? null, image: resolveImage(r.image as string), price: num(r.price), mrp: num(r.mrp), contents: list(r.contents), is_active: num(r.is_active) }));
}

export type MyRequest = { id: number; ref: string; title: string; amount: number; status: string; payment_status: string; created_at: string; note?: string | null; kind: "service" | "franchise" };
export async function myRequests(memberId: number, kind: "service" | "franchise"): Promise<MyRequest[]> {
  const rows =
    kind === "service"
      ? await query<Record<string, unknown>>(
          "SELECT r.id, s.name AS title, r.amount, r.status, r.payment_status, r.created_at, r.staff_note FROM mlm_service_requests r JOIN mlm_services s ON s.id = r.service_id WHERE r.member_id = ? ORDER BY r.id DESC LIMIT 30", [memberId])
      : await query<Record<string, unknown>>("SELECT id, title, amount, status, payment_status, created_at, staff_note FROM mlm_franchise_orders WHERE member_id = ? ORDER BY id DESC LIMIT 30", [memberId]);
  return rows.map((r) => ({ id: num(r.id), ref: `${kind === "service" ? "s" : "f"}${num(r.id)}`, title: String(r.title), amount: num(r.amount), status: String(r.status), payment_status: String(r.payment_status), created_at: String(r.created_at), note: (r.staff_note as string) ?? null, kind }));
}

export async function adminRequests() {
  const svc = await query<Record<string, unknown>>(
    `SELECT r.id, m.user_id, m.name AS member, s.name AS title, r.amount, r.status, r.payment_status, r.phone, r.note, r.created_at FROM mlm_service_requests r
     JOIN mlm_services s ON s.id = r.service_id JOIN m_vendor_list m ON m.id = r.member_id ORDER BY r.status IN ('done','cancelled'), r.id DESC LIMIT 100`);
  const fr = await query<Record<string, unknown>>(
    `SELECT o.id, m.user_id, m.name AS member, o.title, o.qty, o.amount, o.status, o.payment_status, o.phone, o.city, o.state, o.created_at FROM mlm_franchise_orders o
     JOIN m_vendor_list m ON m.id = o.member_id ORDER BY o.status IN ('active','cancelled'), o.id DESC LIMIT 100`);
  return { services: svc, franchise: fr };
}

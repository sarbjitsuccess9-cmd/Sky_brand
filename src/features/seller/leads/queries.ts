import "server-only";
import { one, query } from "@/lib/db";
import { resolveImage } from "@/lib/media";
import type { Seller } from "../identity";

export type LeadStatus = "new" | "contacted" | "quoted" | "won" | "lost";
export const LEAD_STATUSES: { value: LeadStatus; label: string; tone: "primary" | "info" | "warning" | "success" | "secondary" }[] = [
  { value: "new", label: "New", tone: "primary" },
  { value: "contacted", label: "Contacted", tone: "info" },
  { value: "quoted", label: "Quoted", tone: "warning" },
  { value: "won", label: "Won", tone: "success" },
  { value: "lost", label: "Lost", tone: "secondary" },
];
export const LEAD_SOURCES = ["marketplace", "ad", "storefront", "lead_finder", "referral", "whatsapp", "manual"] as const;

export type LeadRow = {
  id: number;
  product_id: number | null;
  product_name: string | null;
  product_image: string;
  buyer_name: string;
  buyer_phone: string | null;
  buyer_email: string | null;
  requirement: string | null;
  quantity: string | null;
  city: string | null;
  source: (typeof LEAD_SOURCES)[number];
  status: LeadStatus;
  quote_amount: number | null;
  last_message_at: string | null;
  created_at: string;
  messages: number;
  last_body: string | null;
};

export async function listLeads(seller: Pick<Seller, "role" | "id">, status?: LeadStatus | null): Promise<LeadRow[]> {
  const rows = await query<Omit<LeadRow, "product_image"> & { product_image: string | null }>(
    `SELECT l.id, l.product_id, p.name AS product_name, p.image_path AS product_image, l.buyer_name, l.buyer_phone, l.buyer_email,
            l.requirement, l.quantity, l.city, l.source, l.status, l.quote_amount, l.last_message_at, l.created_at,
            (SELECT COUNT(*) FROM seller_lead_messages m WHERE m.lead_id = l.id) AS messages,
            (SELECT m.body FROM seller_lead_messages m WHERE m.lead_id = l.id ORDER BY m.id DESC LIMIT 1) AS last_body
     FROM seller_leads l LEFT JOIN product_list p ON p.id = l.product_id
     WHERE l.seller_role = ? AND l.seller_id = ? ${status ? "AND l.status = ?" : ""}
     ORDER BY COALESCE(l.last_message_at, l.created_at) DESC LIMIT 200`,
    status ? [seller.role, seller.id, status] : [seller.role, seller.id],
  );
  // Privacy: contact details the seller typed themselves (manual / referral / phone) stay; leads that came through Sky (marketplace, storefront,
  // ads, lead finder) never expose the buyer's phone or email to the seller — they reply in the lead chat.
  const OWN = new Set(["manual", "referral", "whatsapp"]);
  return rows.map((r) => ({
    ...r,
    buyer_phone: OWN.has(r.source) ? r.buyer_phone : null,
    buyer_email: OWN.has(r.source) ? r.buyer_email : null,
    product_image: resolveImage(r.product_image),
    messages: Number(r.messages),
    quote_amount: r.quote_amount === null ? null : Number(r.quote_amount),
  }));
}

export async function leadCounts(seller: Pick<Seller, "role" | "id">): Promise<Record<LeadStatus | "all", number>> {
  const rows = await query<{ status: LeadStatus; n: number }>(
    "SELECT status, COUNT(*) AS n FROM seller_leads WHERE seller_role = ? AND seller_id = ? GROUP BY status",
    [seller.role, seller.id],
  );
  const out = { all: 0, new: 0, contacted: 0, quoted: 0, won: 0, lost: 0 } as Record<LeadStatus | "all", number>;
  for (const r of rows) {
    out[r.status] = Number(r.n);
    out.all += Number(r.n);
  }
  return out;
}

export type LeadMessage = { id: number; sender: "seller" | "buyer" | "system"; body: string; created_at: string };

export async function leadThread(seller: Pick<Seller, "role" | "id">, leadId: number): Promise<LeadMessage[]> {
  return query<LeadMessage>(
    `SELECT m.id, m.sender, m.body, m.created_at FROM seller_lead_messages m JOIN seller_leads l ON l.id = m.lead_id
     WHERE m.lead_id = ? AND l.seller_role = ? AND l.seller_id = ? ORDER BY m.id`,
    [leadId, seller.role, seller.id],
  );
}

export async function getLead(seller: Pick<Seller, "role" | "id">, leadId: number) {
  return one<{ id: number; status: LeadStatus; buyer_name: string }>(
    "SELECT id, status, buyer_name FROM seller_leads WHERE id = ? AND seller_role = ? AND seller_id = ?",
    [leadId, seller.role, seller.id],
  );
}

export type BuyerRequest = {
  id: number;
  title: string;
  description: string | null;
  category: string;
  quantity: string | null;
  budget_min: number | null;
  budget_max: number | null;
  city: string | null;
  state: string | null;
  buyer_label: string;
  buyer_type: string;
  expires_at: string | null;
  created_at: string;
  quoted: number;
};

/** Open buyer requirements for the Lead Finder, with whether this seller already quoted. */
export async function findBuyerRequests(
  seller: Pick<Seller, "role" | "id">,
  { q, category, city }: { q?: string; category?: string; city?: string },
): Promise<BuyerRequest[]> {
  const where = ["r.status = 'open'", "(r.expires_at IS NULL OR r.expires_at >= CURDATE())"];
  const params: unknown[] = [seller.role, seller.id];
  if (q) {
    where.push("(r.title LIKE ? OR r.description LIKE ? OR r.category LIKE ?)");
    const like = `%${q.replace(/[%_]/g, (m) => `\\${m}`)}%`;
    params.push(like, like, like);
  }
  if (category) {
    where.push("r.category = ?");
    params.push(category);
  }
  if (city) {
    where.push("(r.city LIKE ? OR r.state LIKE ?)");
    params.push(`%${city}%`, `%${city}%`);
  }
  const rows = await query<BuyerRequest>(
    `SELECT r.id, r.title, r.description, r.category, r.quantity, r.budget_min, r.budget_max, r.city, r.state, r.buyer_label, r.buyer_type,
            r.expires_at, r.created_at, IF(l.id IS NULL, 0, 1) AS quoted
     FROM buyer_requests r
     LEFT JOIN seller_leads l ON l.buyer_request_id = r.id AND l.seller_role = ? AND l.seller_id = ?
     WHERE ${where.join(" AND ")}
     ORDER BY r.created_at DESC LIMIT 60`,
    params,
  );
  return rows.map((r) => ({ ...r, budget_min: r.budget_min === null ? null : Number(r.budget_min), budget_max: r.budget_max === null ? null : Number(r.budget_max), quoted: Number(r.quoted) }));
}

export async function buyerRequestFacets(): Promise<{ categories: string[]; open: number }> {
  const cats = await query<{ category: string }>(
    "SELECT DISTINCT category FROM buyer_requests WHERE status = 'open' AND (expires_at IS NULL OR expires_at >= CURDATE()) ORDER BY category",
  );
  const n = await one<{ n: number }>("SELECT COUNT(*) AS n FROM buyer_requests WHERE status = 'open' AND (expires_at IS NULL OR expires_at >= CURDATE())");
  return { categories: cats.map((c) => c.category), open: Number(n?.n ?? 0) };
}

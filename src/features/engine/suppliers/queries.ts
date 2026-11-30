import "server-only";
import { query } from "@/lib/db";

export type Supplier = {
  id: number;
  kind: "supplier" | "manufacturer" | "wholesaler" | "logistics" | "service";
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  category: string | null;
  payment_terms: string | null;
  rating: number | null;
  status: "active" | "onboarding" | "paused";
  notes: string | null;
  po_count: number;
  po_value: number;
};

export async function listSuppliers(uid: number): Promise<Supplier[]> {
  return query<Supplier>(
    `SELECT s.*, (SELECT COUNT(*) FROM eb_purchase_orders po WHERE po.supplier_id = s.id) AS po_count,
            (SELECT COALESCE(SUM(total), 0) FROM eb_purchase_orders po WHERE po.supplier_id = s.id AND po.status <> 'cancelled') AS po_value
     FROM eb_suppliers s WHERE s.user_id = ? ORDER BY FIELD(s.status, 'active', 'onboarding', 'paused'), s.name`,
    [uid],
  );
}

export type PurchaseOrder = {
  id: number;
  supplier_id: number;
  supplier_name: string;
  reference: string;
  items_json: string | null;
  total: number;
  status: "draft" | "sent" | "acknowledged" | "received" | "cancelled";
  expected_date: string | null;
  created_at: string;
};

export async function listPurchaseOrders(uid: number): Promise<PurchaseOrder[]> {
  return query<PurchaseOrder>(
    `SELECT po.id, po.supplier_id, s.name AS supplier_name, po.reference, po.items_json, po.total, po.status, po.expected_date, po.created_at
     FROM eb_purchase_orders po JOIN eb_suppliers s ON s.id = po.supplier_id
     WHERE po.user_id = ? ORDER BY po.created_at DESC`,
    [uid],
  );
}

export type POLine = { item: string; qty: number; rate: number };
export function parseLines(json: string | null): POLine[] {
  try {
    const v = JSON.parse(json ?? "[]") as POLine[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export const PO_NEXT: Record<PurchaseOrder["status"], PurchaseOrder["status"] | null> = {
  draft: "sent",
  sent: "acknowledged",
  acknowledged: "received",
  received: null,
  cancelled: null,
};

export const SUPPLIER_KINDS = ["supplier", "manufacturer", "wholesaler", "logistics", "service"] as const;

import "server-only";
import { query } from "@/lib/db";

// Admin → Seller desk: "Hire a CA" requests (ca_requests) and compliance documents (seller_documents)
// sent from the Seller Hub (/seller/compliance). Seller = (seller_role, seller_id): vendor_list / b_vendor_list.
const SELLER_NAME = `CASE x.seller_role
  WHEN 'vendor' THEN (SELECT COALESCE(NULLIF(shop_name, ''), shop_owner) FROM vendor_list WHERE id = x.seller_id)
  WHEN 'retailer' THEN (SELECT COALESCE(NULLIF(company_name, ''), name) FROM b_vendor_list WHERE id = x.seller_id)
END`;

export type CaRequestRow = {
  id: number;
  seller_role: string;
  seller_id: number;
  seller_name: string | null;
  service: string;
  business_name: string | null;
  contact_phone: string | null;
  preferred_time: string | null;
  notes: string | null;
  status: string;
  assigned_to: string | null;
  created_at: string;
};

export async function listCaRequests(): Promise<CaRequestRow[]> {
  return query<CaRequestRow>(
    `SELECT x.id, x.seller_role, x.seller_id, ${SELLER_NAME} AS seller_name, x.service, x.business_name, x.contact_phone,
            x.preferred_time, x.notes, x.status, x.assigned_to, x.created_at
     FROM ca_requests x
     ORDER BY x.status IN ('done', 'cancelled'), x.created_at DESC LIMIT 200`,
  );
}

export type SellerDocRow = {
  id: number;
  seller_role: string;
  seller_id: number;
  seller_name: string | null;
  doc_type: string;
  doc_number: string | null;
  file_path: string | null;
  expires_on: string | null;
  status: string;
  notes: string | null;
  created_at: string;
};

export async function listSellerDocuments(): Promise<SellerDocRow[]> {
  return query<SellerDocRow>(
    `SELECT x.id, x.seller_role, x.seller_id, ${SELLER_NAME} AS seller_name, x.doc_type, x.doc_number, x.file_path,
            x.expires_on, x.status, x.notes, x.created_at
     FROM seller_documents x
     ORDER BY x.status <> 'uploaded', x.created_at DESC LIMIT 200`,
  );
}

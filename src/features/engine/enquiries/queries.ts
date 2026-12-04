import "server-only";
import { query } from "@/lib/db";

// Enquiries from the owner's storefront forms (bookings, table reservations, prescriptions, quotes, demos).
export type Enquiry = {
  id: number;
  kind: "booking" | "table" | "prescription" | "quote" | "demo" | "general";
  name: string;
  phone: string | null;
  email: string | null;
  preferred_at: string | null;
  quantity: string | null;
  message: string | null;
  status: "new" | "contacted" | "closed";
  created_at: string;
};

export async function listEnquiries(ownerId: number, status?: string): Promise<Enquiry[]> {
  const ok = ["new", "contacted", "closed"].includes(status ?? "");
  return query<Enquiry>(
    `SELECT id, kind, name, phone, email, preferred_at, quantity, message, status, created_at
     FROM sky_store_enquiries WHERE owner_id = ? ${ok ? "AND status = ?" : ""}
     ORDER BY status = 'new' DESC, created_at DESC LIMIT 300`,
    ok ? [ownerId, status] : [ownerId],
  );
}

export async function enquiryCounts(ownerId: number): Promise<Record<string, number>> {
  const rows = await query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM sky_store_enquiries WHERE owner_id = ? GROUP BY status", [ownerId]);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
}

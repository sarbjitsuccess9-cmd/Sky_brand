import "server-only";
import { resolveOwner } from "./owner";
import { stateName } from "./gst";
import { query } from "@/lib/db";

const esc = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** GET handler body: the signed-in owner's customers as CSV (same columns the importer reads). */
export async function customersCsvResponse(): Promise<Response> {
  let a;
  try {
    a = await resolveOwner();
  } catch {
    return new Response("Please sign in.", { status: 401 });
  }
  const rows = await query<Record<string, unknown>>("SELECT * FROM inv_customers WHERE owner_role = ? AND owner_id = ? AND is_deleted = 0 ORDER BY name", [a.owner.role, a.owner.id]);
  const head = ["name", "business_name", "gstin", "pan", "mobile", "email", "state", "billing_address", "shipping_address", "tags", "notes", "credit_limit", "payment_terms_days", "birthday", "anniversary"];
  const lines = [head.join(",")];
  for (const r of rows)
    lines.push([r.name, r.business_name, r.gstin, r.pan, r.mobile, r.email, stateName(String(r.state_code)), r.billing_address, r.shipping_address, r.tags, r.notes, r.credit_limit, r.payment_terms_days, r.birthday, r.anniversary].map(esc).join(","));
  return new Response(`﻿${lines.join("\r\n")}\r\n`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="customers.csv"', "Cache-Control": "no-store" } });
}

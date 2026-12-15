import "server-only";
import { transaction } from "@/lib/db";

/** Financial-year label for a date given the month the FY starts (April = 4 → "2026-27"). */
export function fyLabel(d: Date, startMonth: number): string {
  const y = d.getFullYear();
  const startYear = d.getMonth() + 1 >= startMonth ? y : y - 1;
  return startMonth === 1 ? String(y) : `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/**
 * Next invoice number for one GSTIN's series, e.g. "SKY/2026-27/000042". Atomic (row lock), so two clerks never get the same number.
 * Invoicing can call this with a `gstin_id` to number a bill by the company/state it is issued from.
 */
export async function nextInvoiceNo(gstinId: number, at = new Date()): Promise<string | null> {
  return transaction(async (tx) => {
    const [rows] = await tx.query("SELECT invoice_prefix, next_invoice_no, fy_start_month FROM sky_company_gstins WHERE id = ? AND is_active = 1 FOR UPDATE", [gstinId]);
    const g = (rows as { invoice_prefix: string | null; next_invoice_no: number; fy_start_month: number }[])[0];
    if (!g) return null;
    await tx.query("UPDATE sky_company_gstins SET next_invoice_no = next_invoice_no + 1 WHERE id = ?", [gstinId]);
    return `${g.invoice_prefix ?? "INV"}/${fyLabel(at, g.fy_start_month || 4)}/${String(g.next_invoice_no).padStart(6, "0")}`;
  });
}

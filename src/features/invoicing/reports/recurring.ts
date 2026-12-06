import "server-only";
import { query } from "@/lib/db";
import type { Owner } from "../types";

export type RecurringRow = {
  id: number; title: string; frequency: "weekly" | "monthly" | "quarterly" | "yearly"; startDate: string; endDate: string | null; nextRun: string; mode: "draft" | "issue";
  dueDays: number; active: boolean; runs: number; lastRunAt: string | null; templateId: number; templateNo: string | null; customer: string; amount: number;
};
type Raw = Record<string, unknown>;

export async function listRecurring(owner: Owner): Promise<RecurringRow[]> {
  const rows = await query<Raw>(
    `SELECT r.*, i.invoice_no tpl_no, i.customer_name cust, i.grand_total amt FROM inv_recurring r LEFT JOIN inv_invoices i ON i.id = r.template_invoice_id
     WHERE r.owner_role = ? AND r.owner_id = ? ORDER BY r.is_active DESC, r.next_run LIMIT 200`,
    [owner.role, owner.id],
  );
  return rows.map((r) => ({
    id: Number(r.id), title: String(r.title), frequency: r.frequency as RecurringRow["frequency"], startDate: String(r.start_date).slice(0, 10), endDate: r.end_date ? String(r.end_date).slice(0, 10) : null,
    nextRun: String(r.next_run).slice(0, 10), mode: r.mode as RecurringRow["mode"], dueDays: Number(r.due_days), active: Boolean(r.is_active), runs: Number(r.runs), lastRunAt: r.last_run_at ? String(r.last_run_at) : null,
    templateId: Number(r.template_invoice_id), templateNo: (r.tpl_no as string | null) ?? null, customer: String(r.cust ?? ""), amount: Number(r.amt ?? 0),
  }));
}

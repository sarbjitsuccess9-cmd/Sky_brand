import "server-only";
import { one, query } from "@/lib/db";

// Case reads for the professional's own panel (every query filters by pro_id) and for the client-side download check.
export type CaseRow = {
  id: number; code: string; pro_id: number; type_key: string; enquiry_id: number | null; category: string | null; category_label: string | null; title: string; first_name: string; need_text: string | null;
  city: string | null; state: string | null; client_role: string | null; client_id: number | null; thread_id: number | null; stage: string; status: "open" | "won" | "closed" | "released";
  fee_amount: number; fee_paid: number; due_at: string | null; notes: string | null; credits: number; created_at: string; updated_at: string; closed_at: string | null;
};
const SEL = `SELECT c.*, ec.label AS category_label FROM sky_pro_cases c LEFT JOIN sky_enquiry_categories ec ON ec.cat_key = c.category`;

export async function listCases(proId: number, status?: string) {
  const w = ["c.pro_id = ?"]; const p: unknown[] = [proId];
  if (status === "open") w.push("c.status = 'open'");
  else if (status === "done") w.push("c.status IN ('won','closed')");
  else if (status === "released") w.push("c.status = 'released'");
  return query<CaseRow>(`${SEL} WHERE ${w.join(" AND ")} ORDER BY c.status = 'open' DESC, c.updated_at DESC LIMIT 300`, p);
}
export const getCase = (proId: number, id: number) => one<CaseRow>(`${SEL} WHERE c.id = ? AND c.pro_id = ?`, [id, proId]);
export const caseTasks = (caseId: number) => query<{ id: number; label: string; done_at: string | null }>("SELECT id, label, done_at FROM sky_pro_case_tasks WHERE case_id = ? ORDER BY sort_order, id", [caseId]);
export const caseDeliverables = (caseId: number) => query<{ id: number; title: string; original_name: string; size_bytes: number; created_at: string }>("SELECT id, title, original_name, size_bytes, created_at FROM sky_pro_deliverables WHERE case_id = ? ORDER BY id DESC", [caseId]);
export const caseQuotes = (caseId: number) => query<{ id: number; number: string; title: string; amount: number; gst_percent: number; note: string | null; status: string; created_at: string }>("SELECT id, number, title, amount, gst_percent, note, status, created_at FROM sky_pro_quotes WHERE case_id = ? ORDER BY id DESC", [caseId]);
export const caseReferrals = (caseId: number) => query<{ id: number; to_type: string; category: string | null; note: string | null; status: string; created_at: string }>("SELECT id, to_type, category, note, status, created_at FROM sky_pro_referrals WHERE case_id = ? ORDER BY id DESC", [caseId]);

export async function proDashboardCounts(proId: number) {
  const [c, q, r] = await Promise.all([
    one<{ open_n: number; won_n: number; done_n: number }>("SELECT SUM(status='open') AS open_n, SUM(status='won') AS won_n, SUM(status IN ('won','closed')) AS done_n FROM sky_pro_cases WHERE pro_id = ?", [proId]),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_pro_quotes WHERE pro_id = ? AND status IN ('sent','accepted','invoiced')", [proId]),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_pro_reviews WHERE pro_id = ? AND reply IS NULL AND status = 'published'", [proId]),
  ]);
  return { open: c?.open_n ?? 0, won: c?.won_n ?? 0, done: c?.done_n ?? 0, quotesOut: q?.n ?? 0, unanswered: r?.n ?? 0 };
}

/** Who may download a deliverable: its professional, or the client the case belongs to. (Staff are checked by the route itself.) */
export async function deliverableAccess(id: number) {
  return one<{ id: number; pro_id: number; stored_path: string; original_name: string; mime: string; client_role: string | null; client_id: number | null }>(
    `SELECT d.id, d.pro_id, d.stored_path, d.original_name, d.mime, c.client_role, c.client_id FROM sky_pro_deliverables d JOIN sky_pro_cases c ON c.id = d.case_id WHERE d.id = ?`, [id]);
}

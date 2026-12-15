import "server-only";
import { one, query } from "@/lib/db";
import type { AppView, DocView, EventView, FundingView, LoanStatus, MsgView, ProductView } from "./types";
import type { FundingMember } from "./core";
import { activeStaffSql } from "@/features/admin/staff/legacy";

// SQL reads for Funding & loans — the member side first, Lender desk (admin) below.

export async function listProducts(all = false): Promise<(ProductView & { is_active: number; sort_order: number })[]> {
  return query(
    `SELECT id, slug, title, blurb, min_amount, max_amount, min_tenure, max_tenure, indicative_rate, badge, is_active, sort_order
     FROM sky_loan_products ${all ? "" : "WHERE is_active = 1"} ORDER BY sort_order, id`,
  );
}

const APP_COLS = `a.id, a.ref, a.status, a.purpose, a.amount_requested, a.tenure_months, a.amount_allotted, a.assigned_agent, a.decision_note,
  a.decided_at, a.reapply_after, a.created_at, a.aadhaar_masked, a.pan_masked, a.contact_phone, l.name AS lender_name, l.logo AS lender_logo`;

type AppRow = Omit<AppView, "lender" | "docs" | "messages" | "events"> & { lender_name: string | null; lender_logo: string | null };

async function loadParts(id: number, forMember: boolean) {
  const [docs, messages, events] = await Promise.all([
    query<DocView>(
      `SELECT id, title, note, requested_by, file_url, status, review_note, source, requested_at, uploaded_at FROM sky_loan_documents WHERE application_id = ? ORDER BY id`,
      [id],
    ),
    query<MsgView>(
      `SELECT id, sender, sender_name, body, created_at, (sender <> 'member' AND member_read_at IS NULL) AS unread FROM sky_loan_messages WHERE application_id = ? ORDER BY id`,
      [id],
    ),
    query<EventView>(
      `SELECT id, event, detail, created_at FROM sky_loan_events WHERE application_id = ? ${forMember ? "AND member_visible = 1" : ""} ORDER BY id DESC LIMIT 40`,
      [id],
    ),
  ]);
  return { docs, messages: messages.map((m) => ({ ...m, unread: !!Number(m.unread) })), events };
}

/** Everything the member's Funding page needs. Always filtered by the signed-in member's (role, id). */
export async function getFundingView(m: FundingMember): Promise<FundingView> {
  const [products, apps, block] = await Promise.all([
    listProducts(),
    query<AppRow>(`SELECT ${APP_COLS} FROM sky_loan_applications a LEFT JOIN sky_lenders l ON l.id = a.lender_id WHERE a.member_role = ? AND a.member_id = ? ORDER BY a.id DESC LIMIT 12`, [m.role, m.id]),
    one<{ d: string }>(
      `SELECT DATE_FORMAT(MAX(reapply_after), '%Y-%m-%d') AS d FROM sky_loan_applications WHERE member_role = ? AND member_id = ? AND reapply_after > CURDATE()`,
      [m.role, m.id],
    ),
  ]);
  const head = apps[0];
  let current: AppView | null = null;
  let unread = 0;
  if (head) {
    const parts = await loadParts(head.id, true);
    unread = parts.messages.filter((x) => x.unread).length;
    const { lender_name, lender_logo, ...rest } = head;
    current = { ...rest, lender: lender_name ? { name: lender_name, logo: lender_logo } : null, ...parts };
  }
  const open = apps.some((a) => !["not_eligible", "rejected", "disbursed", "closed"].includes(a.status));
  return {
    products,
    current,
    past: apps.slice(1).map((a) => ({ id: a.id, ref: a.ref, status: a.status as LoanStatus, amount_requested: a.amount_requested, amount_allotted: a.amount_allotted, created_at: a.created_at })),
    canApply: !open && !block?.d,
    blockedUntil: block?.d ?? null,
    unread,
    prefill: m.prefill,
    turnoverMonths: Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - (i + 1));
      return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    }),
  };
}

// ── Lender desk (admin) ─────────────────────────────────────────────────────────────────────────

export type DeskRow = {
  id: number; ref: string; member_role: string; member_id: number; member_name: string; business_name: string | null; contact_phone: string;
  purpose: string; amount_requested: number; amount_allotted: number | null; status: LoanStatus; eligibility: "untagged" | "eligible" | "not_eligible";
  assigned_agent: string | null; lender_name: string | null; created_at: string; reapply_after: string | null; unread: number; open_docs: number;
};

export type DeskFilter = { status?: string; eligibility?: string; role?: string; q?: string; agent?: string };

function where(f: DeskFilter) {
  const w: string[] = [];
  const p: unknown[] = [];
  if (f.status === "open") w.push("a.is_open = 1");
  else if (f.status) { w.push("a.status = ?"); p.push(f.status); }
  if (f.eligibility) { w.push("a.eligibility = ?"); p.push(f.eligibility); }
  if (f.role) { w.push("a.member_role = ?"); p.push(f.role); }
  if (f.agent) { w.push("a.assigned_agent = ?"); p.push(f.agent); }
  if (f.q) {
    w.push("(a.member_name LIKE ? OR a.business_name LIKE ? OR a.ref LIKE ? OR a.contact_phone LIKE ? OR a.contact_email LIKE ?)");
    const like = `%${f.q.replace(/[%_]/g, "")}%`;
    p.push(like, like, like, like, like);
  }
  return { sql: w.length ? `WHERE ${w.join(" AND ")}` : "", params: p };
}

export async function listDeskApplications(f: DeskFilter, limit = 100): Promise<DeskRow[]> {
  const w = where(f);
  return query<DeskRow>(
    `SELECT a.id, a.ref, a.member_role, a.member_id, a.member_name, a.business_name, a.contact_phone, a.purpose, a.amount_requested, a.amount_allotted,
       a.status, a.eligibility, a.assigned_agent, l.name AS lender_name, a.created_at, a.reapply_after,
       (SELECT COUNT(*) FROM sky_loan_messages m WHERE m.application_id = a.id AND m.sender = 'member' AND m.staff_read_at IS NULL) AS unread,
       (SELECT COUNT(*) FROM sky_loan_documents d WHERE d.application_id = a.id AND d.status = 'uploaded') AS open_docs
     FROM sky_loan_applications a LEFT JOIN sky_lenders l ON l.id = a.lender_id ${w.sql} ORDER BY a.is_open DESC, a.id DESC LIMIT ?`,
    [...w.params, limit],
  );
}

export async function deskCounts() {
  const r = await one<{ open_n: number; unread: number; elig: number; total: number; allotted: number }>(
    `SELECT SUM(is_open = 1) AS open_n, (SELECT COUNT(*) FROM sky_loan_messages WHERE sender = 'member' AND staff_read_at IS NULL) AS unread,
       SUM(eligibility = 'eligible') AS elig, COUNT(*) AS total, COALESCE(SUM(amount_allotted), 0) AS allotted FROM sky_loan_applications`,
  );
  return { open: Number(r?.open_n ?? 0), unread: Number(r?.unread ?? 0), eligible: Number(r?.elig ?? 0), total: Number(r?.total ?? 0), allotted: Number(r?.allotted ?? 0) };
}

export type DeskDetail = DeskRow & {
  business_type: string | null; years_in_business: number | null; city: string | null; tenure_months: number; contact_email: string;
  aadhaar_masked: string; pan_masked: string; turnover_json: string | null; lender_id: number | null; decision_note: string | null; decided_at: string | null;
  assigned_staff_id: number | null; consent_at: string; product_title: string | null;
  docs: DocView[]; messages: MsgView[]; events: EventView[];
};
export async function getDeskApplication(id: number): Promise<DeskDetail | null> {
  const a = await one<Omit<DeskDetail, "docs" | "messages" | "events">>(
    `SELECT a.id, a.ref, a.member_role, a.member_id, a.member_name, a.business_name, a.business_type, a.years_in_business, a.city, a.contact_phone, a.contact_email,
       a.purpose, a.amount_requested, a.amount_allotted, a.tenure_months, a.status, a.eligibility, a.assigned_agent, a.assigned_staff_id, a.lender_id,
       a.aadhaar_masked, a.pan_masked, a.turnover_json, a.decision_note, a.decided_at, a.consent_at, a.created_at, a.reapply_after, l.name AS lender_name, p.title AS product_title, 0 AS unread, 0 AS open_docs
     FROM sky_loan_applications a LEFT JOIN sky_lenders l ON l.id = a.lender_id LEFT JOIN sky_loan_products p ON p.id = a.product_id WHERE a.id = ?`,
    [id],
  );
  if (!a) return null;
  return { ...a, ...(await loadParts(id, false)) };
}

export type LeadRow = DeskRow & { lead_id: number; shared_at: string | null; city: string | null; contact_email: string; lead_note: string | null; aadhaar_masked: string; pan_masked: string; tenure_months: number };
export async function listLeads(eligibility?: string): Promise<LeadRow[]> {
  return query<LeadRow>(
    `SELECT ld.id AS lead_id, ld.shared_at, ld.note AS lead_note, a.id, a.ref, a.member_role, a.member_id, a.member_name, a.business_name, a.contact_phone, a.contact_email, a.city, a.aadhaar_masked, a.pan_masked, a.tenure_months,
       a.purpose, a.amount_requested, a.amount_allotted, a.status, ld.eligibility, a.assigned_agent, l.name AS lender_name, a.created_at, a.reapply_after, 0 AS unread, 0 AS open_docs
     FROM sky_loan_leads ld JOIN sky_loan_applications a ON a.id = ld.application_id LEFT JOIN sky_lenders l ON l.id = ld.shared_lender_id
     ${eligibility ? "WHERE ld.eligibility = ?" : ""} ORDER BY a.id DESC LIMIT 500`,
    eligibility ? [eligibility] : [],
  );
}

export type LenderRow = { id: number; name: string; contact_name: string | null; phone: string | null; email: string | null; logo: string | null; notes: string | null; is_active: number; apps: number };
export async function listLenders(activeOnly = false): Promise<LenderRow[]> {
  return query<LenderRow>(
    `SELECT l.id, l.name, l.contact_name, l.phone, l.email, l.logo, l.notes, l.is_active, (SELECT COUNT(*) FROM sky_loan_applications a WHERE a.lender_id = l.id) AS apps
     FROM sky_lenders l ${activeOnly ? "WHERE l.is_active = 1" : ""} ORDER BY l.is_active DESC, l.name`,
  );
}

export async function listStaff(): Promise<{ id: number; name: string }[]> {
  return query<{ id: number; name: string }>(`SELECT id, TRIM(CONCAT(COALESCE(firstname, ''), ' ', COALESCE(lastname, ''))) AS name FROM users WHERE ${activeStaffSql("")} ORDER BY firstname LIMIT 100`);
}

/** Rows for the leads CSV. Only masked ID numbers are ever exported. */
export async function leadsForCsv(eligibility?: string) {
  const rows = await listLeads(eligibility);
  const turn = await query<{ id: number; t: string | null }>(`SELECT id, turnover_json AS t FROM sky_loan_applications WHERE id IN (${rows.length ? rows.map(() => "?").join(",") : "0"})`, rows.map((r) => r.id));
  const avg = new Map<number, number>();
  for (const t of turn) {
    try {
      const xs = (JSON.parse(t.t ?? "[]") as { amount: number }[]).map((x) => Number(x.amount)).filter((n) => n > 0);
      if (xs.length) avg.set(t.id, Math.round(xs.reduce((a, b) => a + b, 0) / xs.length));
    } catch { /* ignore bad json */ }
  }
  return rows.map((r) => ({ ...r, avg_turnover: avg.get(r.id) ?? null }));
}

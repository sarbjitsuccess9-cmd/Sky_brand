import "server-only";
import { one, query } from "@/lib/db";
import { OWNER_COLUMN, ROLE_DEFS, type UserRole } from "./roles";

// "Everything we hold about this person" — for a data-access request. Passwords, tokens and encrypted blobs are never included;
// ID numbers and bank accounts are masked to their last 4 characters. Other people's contact details are not part of it.
const SECRET = /^(password|google_id|.*_enc|.*_hash|token|razorpay_signature|signature_path)$/i;
const MASK = /(aadhaar|adhaar|pan|gst|bank_account|account_number|upi|ifsc)/i;
const maskTail = (v: unknown) => {
  const s = String(v ?? "");
  return s.length <= 4 ? "••••" : `${"•".repeat(s.length - 4)}${s.slice(-4)}`;
};
function clean(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((r) => {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) {
      if (SECRET.test(k)) continue;
      o[k] = v !== null && v !== "" && MASK.test(k) && !/image|certificate|_at$|status|verified/i.test(k) ? maskTail(v) : v;
    }
    return o;
  });
}
const safe = (sql: string, params: unknown[]) => query<Record<string, unknown>>(sql, params).catch(() => []);

export type ExportData = { exportedAt: string; account: { role: UserRole; id: number }; note: string; sections: Record<string, Record<string, unknown>[]> };

export async function buildExport(role: UserRole, id: number): Promise<ExportData | null> {
  const d = ROLE_DEFS[role];
  const base = await one<Record<string, unknown>>(`SELECT * FROM ${d.table} WHERE id = ?`, [id]);
  if (!base) return null;
  const s: Record<string, Record<string, unknown>[]> = { profile: clean([base]) };
  const add = async (name: string, sql: string, params: unknown[]) => {
    const rows = await safe(sql, params);
    if (rows.length) s[name] = clean(rows);
  };
  const oc = OWNER_COLUMN[role];
  if (role === "customer") {
    await add("orders", "SELECT id, code, total_amount, status, payment_status, payment_method, delivery_address, date_created FROM order_list WHERE client_id = ? AND user_type = 'customer'", [id]);
    await add("order_items", "SELECT oi.order_id, oi.product_name, oi.quantity, oi.price, oi.total FROM order_items oi JOIN order_list o ON o.id = oi.order_id WHERE o.client_id = ? AND o.user_type = 'customer'", [id]);
    await add("returns", "SELECT * FROM seller_returns WHERE client_id = ?", [id]);
    await add("wishlist", "SELECT * FROM wishlist WHERE client_id = ?", [id]);
  }
  if (oc) {
    await add("products", `SELECT id, name, sku, price, stock, status, date_created FROM product_list WHERE ${oc} = ? AND delete_flag = 0`, [id]);
    await add("orders_with_their_products", `SELECT o.id, o.code, o.status, o.date_created, SUM(oi.total) AS their_total FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id WHERE p.${oc} = ? GROUP BY o.id`, [id]);
    await add("stock_movements", "SELECT * FROM sky_stock_movements WHERE owner_role = ? AND owner_id = ?", [role, id]);
  }
  if (role === "entrepreneur") {
    await add("plan_history", "SELECT * FROM sky_plan_subscriptions WHERE entrepreneur_id = ?", [id]);
    await add("documents", "SELECT id, registration_type_id, registration_number, status, submitted_at, notes FROM user_registrations WHERE user_id = ?", [id]);
    await add("meetings", "SELECT * FROM eb_meetings WHERE user_id = ?", [id]);
    await add("messages_with_team", "SELECT id, sender, body, created_at FROM eb_messages WHERE user_id = ?", [id]);
  }
  if (role === "network") {
    await add("wallet_ledger", "SELECT * FROM mlm_ledger WHERE member_id = ?", [id]);
    await add("withdrawals", "SELECT * FROM mlm_withdrawals WHERE member_id = ?", [id]);
    await add("tree_position", "SELECT * FROM mlm_nodes WHERE member_id = ?", [id]);
  }
  if (role === "vendor" || role === "retailer") await add("documents", "SELECT id, doc_type, doc_number, status, expires_on, created_at FROM seller_documents WHERE seller_role = ? AND seller_id = ?", [role, id]);
  await add("payments", "SELECT id, purpose, description, total, mode, status, created_at, paid_at FROM sky_payments WHERE payer_role = ? AND payer_id = ?", [role, id]);
  await add("live_chats", "SELECT id, topic, status, team, created_at, closed_at FROM sky_chat_threads WHERE member_role = ? AND member_id = ?", [role, id]);
  await add("requests", "SELECT id, kind, topic, status, details, created_at FROM sky_requests WHERE requester_role = ? AND requester_id = ?", [role, id]);
  await add("callbacks", "SELECT id, topic, status, note, created_at FROM sky_callback_requests WHERE member_role = ? AND member_id = ?", [role, id]);
  await add("business_chat_threads", "SELECT id, a_role, a_id, b_role, b_id, context_label, created_at FROM biz_threads WHERE (a_role = ? AND a_id = ?) OR (b_role = ? AND b_id = ?)", [role, id, role, id]);
  await add("business_chat_messages_sent", "SELECT m.id, m.thread_id, m.body, m.created_at FROM biz_messages m WHERE m.sender_role = ? AND m.sender_id = ?", [role, id]);
  await add("loan_applications", "SELECT id, ref, amount_requested, purpose, status, created_at FROM sky_loan_applications WHERE member_role = ? AND member_id = ?", [role, id]);
  await add("course_enrolments", "SELECT * FROM course_enrollments WHERE user_role = ? AND user_id = ?", [role, id]);
  await add("webinar_registrations", "SELECT id, webinar_id, status, attended, created_at FROM webinar_registrations WHERE user_role = ? AND user_id = ?", [role, id]);
  await add("notifications", "SELECT id, topic, title, body, created_at, read_at FROM sky_notifications WHERE user_role = ? AND user_id = ?", [role, id]);
  await add("sessions", "SELECT id, first_seen, last_seen, device, browser, os, country, region, city, referrer, landing, page_count, total_ms FROM sky_sessions WHERE user_role = ? AND user_id = ?", [role, id]);
  await add("page_views", "SELECT session_id, path, entity_type, entity_id, viewed_at, duration_ms FROM sky_page_views WHERE user_role = ? AND user_id = ?", [role, id]);
  await add("contact_reveals_about_you", "SELECT id, channel, reason, context, created_at FROM sky_contact_reveals WHERE target_role = ? AND target_id = ?", [role, id]);
  await add("admin_trail", "SELECT id, staff_name, action, field, reason, created_at FROM sky_user_admin_log WHERE target_role = ? AND target_id = ?", [role, id]);
  return { exportedAt: new Date().toISOString(), account: { role, id }, note: "Secrets and passwords are never exported. ID, PAN, GST, bank and UPI values are masked to their last 4 characters. Internal staff notes are not part of this export.", sections: s };
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCsv(data: ExportData): string {
  const out: string[] = [`# Sky Brand data export for ${data.account.role} #${data.account.id} — ${data.exportedAt}`, `# ${data.note}`];
  for (const [name, rows] of Object.entries(data.sections)) {
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    out.push("", `# ${name}`, cols.map(cell).join(","));
    for (const r of rows) out.push(cols.map((c) => cell(r[c])).join(","));
  }
  return out.join("\n");
}

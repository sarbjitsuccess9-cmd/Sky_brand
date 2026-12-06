import { getSession } from "@/lib/session";
import { adminRegistrations, getWebinarById } from "@/features/webinars/queries";

// CSV of every registration for one event (staff only).
const cell = (v: unknown) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.role !== "admin") return new Response("Forbidden", { status: 403 });
  const id = Number((await params).id);
  const w = id ? await getWebinarById(id) : null;
  if (!w) return new Response("Not found", { status: 404 });
  const regs = await adminRegistrations(id);
  const head = ["id", "name", "email", "phone", "member", "seats", "status", "amount", "pay_status", "attended", "attended_via", "attended_at_utc", "rating", "feedback", "registered_at_utc", "certificate_no"];
  const rows = regs.map((r) => [r.id, r.name, r.email, r.phone, r.user_role ? `${r.user_role}#${r.user_id}` : "guest", 1 + r.guests, r.status, r.amount, r.pay_status, r.attended ? "yes" : "no", r.attend_via, r.attended_at, r.rating, r.feedback, r.created_at, r.certificate_no]);
  const csv = [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response("﻿" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${w.slug}-registrations.csv"`, "Cache-Control": "no-store" } });
}

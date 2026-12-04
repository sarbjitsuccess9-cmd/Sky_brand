import "server-only";
import { listLeads } from "./queries";
import type { Member } from "./member";

const cell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
};

/** CSV of the member's leads (their own rows only). */
export async function leadsCsv(m: Member): Promise<string> {
  const rows = await listLeads(m, 5000);
  const head = ["Date", "Name", "Phone", "Email", "City", "Interest", "Source", "Campaign", "Status", "Notes"];
  return [head, ...rows.map((l) => [String(l.created_at).slice(0, 10), l.name, l.phone, l.email, l.city, l.interest, l.platform, l.campaign, l.status, l.notes])].map((r) => r.map(cell).join(",")).join("\r\n");
}

export async function csvResponse(m: Member | null, surface: Member["surface"]): Promise<Response> {
  if (!m || m.surface !== surface) return new Response("Sign in to download your leads.", { status: 401 });
  return new Response(await leadsCsv(m), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}

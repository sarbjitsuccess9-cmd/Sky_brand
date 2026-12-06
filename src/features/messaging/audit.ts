import "server-only";
import { one, query } from "@/lib/db";
import { decryptSecret } from "@/features/gateways/crypto";
import { partyInfo, partyKey } from "@/features/privacy/parties";

// Staff-only reads for Admin → Message audit. Originals (what people typed before contact details were hidden) are decrypted here.
export type AuditThread = {
  id: number; a: string; b: string; context_type: string; context_label: string | null; status: string; staff_joined: boolean; flags: number;
  messages: number; last_message_at: string | null; preview: string | null;
};
const PAGE = 30;

async function matchingParties(q: string): Promise<{ role: string; id: number }[]> {
  const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const sets = await Promise.all([
    query<{ id: number }>("SELECT id FROM eb_vendor_list WHERE business_name LIKE ? OR name LIKE ? LIMIT 25", [like, like]).then((r) => r.map((x) => ({ role: "entrepreneur", id: x.id }))),
    query<{ id: number }>("SELECT id FROM vendor_list WHERE shop_name LIKE ? LIMIT 25", [like]).then((r) => r.map((x) => ({ role: "vendor", id: x.id }))),
    query<{ id: number }>("SELECT id FROM b_vendor_list WHERE company_name LIKE ? OR name LIKE ? LIMIT 25", [like, like]).then((r) => r.map((x) => ({ role: "retailer", id: x.id }))),
    query<{ id: number }>("SELECT id FROM client_list WHERE firstname LIKE ? OR lastname LIKE ? LIMIT 25", [like, like]).then((r) => r.map((x) => ({ role: "customer", id: x.id }))),
  ]);
  return sets.flat();
}

export async function listAuditThreads(o: { q?: string; flagged?: boolean; page?: number }): Promise<{ rows: AuditThread[]; total: number }> {
  const where: string[] = [];
  const p: unknown[] = [];
  if (o.flagged) where.push("t.flags > 0");
  if (o.q?.trim()) {
    const q = o.q.trim();
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    const parties = await matchingParties(q);
    const partySql = parties.map(() => "(t.a_role = ? AND t.a_id = ?) OR (t.b_role = ? AND t.b_id = ?)").join(" OR ");
    where.push(`(t.context_label LIKE ? OR t.id = ? OR EXISTS (SELECT 1 FROM biz_messages m WHERE m.thread_id = t.id AND m.body LIKE ?)${partySql ? ` OR ${partySql}` : ""})`);
    p.push(like, Number(q) || 0, like, ...parties.flatMap((x) => [x.role, x.id, x.role, x.id]));
  }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM biz_threads t ${w}`, p))?.n ?? 0);
  const page = Math.max(1, o.page ?? 1);
  const rows = await query<{ id: number; a_role: string; a_id: number; b_role: string; b_id: number; context_type: string; context_label: string | null; status: string; staff_joined: number; flags: number; messages: number; last_message_at: string | null; last_message_preview: string | null }>(
    `SELECT t.id, t.a_role, t.a_id, t.b_role, t.b_id, t.context_type, t.context_label, t.status, t.staff_joined, t.flags, t.last_message_at, t.last_message_preview,
            (SELECT COUNT(*) FROM biz_messages m WHERE m.thread_id = t.id) AS messages
     FROM biz_threads t ${w} ORDER BY COALESCE(t.last_message_at, t.created_at) DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`,
    p,
  );
  const names = await partyInfo(rows.flatMap((r) => [{ role: r.a_role, id: r.a_id }, { role: r.b_role, id: r.b_id }]));
  const label = (r: string, i: number) => `${names.get(partyKey(r, i))?.name ?? "?"} (${r} #${i})`;
  return {
    total,
    rows: rows.map((r) => ({ id: r.id, a: label(r.a_role, r.a_id), b: label(r.b_role, r.b_id), context_type: r.context_type, context_label: r.context_label, status: r.status, staff_joined: !!r.staff_joined, flags: r.flags, messages: Number(r.messages), last_message_at: r.last_message_at, preview: r.last_message_preview })),
  };
}

export type AuditMessage = { id: number; sender: string; sender_role: string; body: string; original: string | null; flagged: boolean; reason: string | null; attachments: { url: string; name: string }[]; created_at: string; read_at: string | null };

export async function auditTranscript(threadId: number) {
  const t = await one<{ id: number; a_role: string; a_id: number; b_role: string; b_id: number; context_type: string; context_label: string | null; status: string; staff_joined: number; flags: number }>("SELECT * FROM biz_threads WHERE id = ?", [threadId]);
  if (!t) return null;
  const rows = await query<{ id: number; sender_role: string; sender_id: number; body: string; original_enc: string | null; flagged: number; flag_reason: string | null; attachments: string | null; created_at: string; read_at: string | null }>(
    "SELECT id, sender_role, sender_id, body, original_enc, flagged, flag_reason, attachments, created_at, read_at FROM biz_messages WHERE thread_id = ? ORDER BY id",
    [threadId],
  );
  const names = await partyInfo([{ role: t.a_role, id: t.a_id }, { role: t.b_role, id: t.b_id }, ...rows.map((r) => ({ role: r.sender_role, id: r.sender_id }))]);
  const nm = (r: string, i: number) => `${names.get(partyKey(r, i))?.name ?? "?"} (${r} #${i})`;
  const messages: AuditMessage[] = rows.map((r) => ({
    id: r.id, sender: r.sender_role === "admin" ? "Sky staff" : nm(r.sender_role, r.sender_id), sender_role: r.sender_role, body: r.body,
    original: r.original_enc ? decryptSecret(r.original_enc) : null, flagged: !!r.flagged, reason: r.flag_reason,
    attachments: (() => { try { return JSON.parse(r.attachments ?? "[]") as { url: string; name: string }[]; } catch { return []; } })(), created_at: r.created_at, read_at: r.read_at,
  }));
  const reports = await query<{ id: number; reason: string; status: string; created_at: string; reporter_role: string; reporter_id: number }>("SELECT id, reason, status, created_at, reporter_role, reporter_id FROM biz_reports WHERE thread_id = ? ORDER BY id DESC", [threadId]);
  return { thread: { ...t, a: nm(t.a_role, t.a_id), b: nm(t.b_role, t.b_id) }, messages, reports: reports.map((r) => ({ ...r, reporter: nm(r.reporter_role, r.reporter_id) })) };
}

export async function listFlaggedMessages(limit = 100) {
  const rows = await query<{ id: number; thread_id: number; sender_role: string; sender_id: number; body: string; original_enc: string | null; flag_reason: string | null; created_at: string }>(
    "SELECT id, thread_id, sender_role, sender_id, body, original_enc, flag_reason, created_at FROM biz_messages WHERE flagged = 1 ORDER BY id DESC LIMIT ?",
    [limit],
  );
  const names = await partyInfo(rows.map((r) => ({ role: r.sender_role, id: r.sender_id })));
  return rows.map((r) => ({ id: r.id, thread_id: r.thread_id, sender: `${names.get(partyKey(r.sender_role, r.sender_id))?.name ?? "?"} (${r.sender_role} #${r.sender_id})`, body: r.body, original: r.original_enc ? decryptSecret(r.original_enc) : null, reason: r.flag_reason, created_at: r.created_at }));
}

export async function listReports() {
  const rows = await query<{ id: number; thread_id: number; message_id: number | null; reporter_role: string; reporter_id: number; reason: string; status: string; created_at: string }>(
    "SELECT * FROM biz_reports ORDER BY status = 'open' DESC, id DESC LIMIT 100",
  );
  const names = await partyInfo(rows.map((r) => ({ role: r.reporter_role, id: r.reporter_id })));
  return rows.map((r) => ({ ...r, reporter: `${names.get(partyKey(r.reporter_role, r.reporter_id))?.name ?? "?"} (${r.reporter_role} #${r.reporter_id})` }));
}

export async function listBlocks() {
  const rows = await query<{ id: number; blocker_role: string; blocker_id: number; blocked_role: string; blocked_id: number; reason: string | null; created_at: string }>("SELECT * FROM biz_blocks ORDER BY id DESC LIMIT 200");
  const names = await partyInfo(rows.flatMap((r) => [{ role: r.blocker_role, id: r.blocker_id }, { role: r.blocked_role, id: r.blocked_id }]));
  const nm = (r: string, i: number) => `${names.get(partyKey(r, i))?.name ?? "?"} (${r} #${i})`;
  return rows.map((r) => ({ id: r.id, blocker: nm(r.blocker_role, r.blocker_id), blocked: nm(r.blocked_role, r.blocked_id), reason: r.reason, created_at: r.created_at }));
}

export async function listReveals() {
  const rows = await query<{ id: number; viewer_id: number; target_role: string; target_id: number; channel: string; reason: string; ip: string | null; created_at: string }>(
    "SELECT id, viewer_id, target_role, target_id, channel, reason, ip, created_at FROM sky_contact_reveals ORDER BY id DESC LIMIT 100",
  );
  const names = await partyInfo(rows.flatMap((r) => [{ role: "customer", id: r.viewer_id }, { role: r.target_role, id: r.target_id }]));
  return rows.map((r) => ({ ...r, viewer: names.get(partyKey("customer", r.viewer_id))?.name ?? `#${r.viewer_id}`, target: `${names.get(partyKey(r.target_role, r.target_id))?.name ?? "?"} (${r.target_role} #${r.target_id})` }));
}

/** CSV of every message (with originals) matching the filter — for audits and disputes. */
export async function exportTranscriptsCsv(o: { q?: string; flagged?: boolean; threadId?: number }): Promise<string> {
  const ids = o.threadId ? [o.threadId] : (await listAuditThreads({ q: o.q, flagged: o.flagged, page: 1 })).rows.map((r) => r.id);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  const lines = ["thread_id,message_id,time,sender,body_shown,original_typed,flagged,reason,attachments"];
  for (const id of ids) {
    const tr = await auditTranscript(id);
    for (const m of tr?.messages ?? []) lines.push([id, m.id, m.created_at, m.sender, m.body, m.original ?? "", m.flagged ? 1 : 0, m.reason ?? "", m.attachments.map((a) => a.url).join(" ")].map(esc).join(","));
  }
  return lines.join("\n");
}

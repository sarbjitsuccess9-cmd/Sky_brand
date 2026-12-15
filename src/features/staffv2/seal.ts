import "server-only";
import { createHash } from "node:crypto";
import { exec, one, query } from "@/lib/db";

/**
 * Tamper evidence for the audit trail without touching audit.ts: every so often we "seal" the rows added since the last seal —
 * a hash of the rows, chained to the previous seal. Editing or deleting any sealed row (or a seal) breaks the chain, and verify() says where.
 */
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const ROW_SQL = `SELECT id, CONCAT_WS('|', id, COALESCE(staff_id,''), COALESCE(action,''), COALESCE(module,''), COALESCE(target_type,''), COALESCE(target_id,''), COALESCE(detail,''), DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s')) AS line FROM sky_audit_log`;
const GENESIS = "0".repeat(64);

async function hashRange(from: number, to: number) {
  const rows = await query<{ id: number; line: string }>(`${ROW_SQL} WHERE id BETWEEN ? AND ? ORDER BY id`, [from, to]);
  const h = createHash("sha256");
  for (const r of rows) h.update(r.line + "\n");
  return { count: rows.length, hash: h.digest("hex") };
}

/** Seal everything since the last seal (up to 20 000 rows at a time). Returns how many rows were sealed. */
export async function sealAudit(): Promise<number> {
  const last = await one<{ to_id: number; seal_hash: string }>("SELECT to_id, seal_hash FROM sky_audit_seals ORDER BY id DESC LIMIT 1").catch(() => null);
  const from = Number(last?.to_id ?? 0) + 1;
  const edge = await one<{ hi: number | null }>("SELECT MAX(id) AS hi FROM (SELECT id FROM sky_audit_log WHERE id >= ? ORDER BY id LIMIT 20000) x", [from]);
  const to = Number(edge?.hi ?? 0);
  if (!to) return 0;
  const { count, hash } = await hashRange(from, to);
  if (!count) return 0;
  const prev = last?.seal_hash ?? GENESIS;
  await exec("INSERT INTO sky_audit_seals (from_id, to_id, row_count, rows_hash, prev_hash, seal_hash) VALUES (?,?,?,?,?,?)", [from, to, count, hash, prev, sha(`${prev}|${from}|${to}|${count}|${hash}`)]);
  return count;
}

export type SealCheck = { seals: number; sealedRows: number; unsealed: number; ok: boolean; brokenAt: number | null; reason: string | null };
export async function verifyAudit(): Promise<SealCheck> {
  const seals = await query<{ id: number; from_id: number; to_id: number; row_count: number; rows_hash: string; prev_hash: string; seal_hash: string }>("SELECT * FROM sky_audit_seals ORDER BY id").catch(() => []);
  let prev = GENESIS;
  let sealedRows = 0;
  for (const s of seals) {
    const { count, hash } = await hashRange(Number(s.from_id), Number(s.to_id));
    if (s.prev_hash !== prev) return { seals: seals.length, sealedRows, unsealed: 0, ok: false, brokenAt: s.id, reason: `Seal #${s.id} does not follow the one before it.` };
    if (count !== s.row_count || hash !== s.rows_hash) return { seals: seals.length, sealedRows, unsealed: 0, ok: false, brokenAt: s.id, reason: `Rows ${s.from_id}–${s.to_id} no longer match seal #${s.id} (${count} of ${s.row_count} rows, or an entry changed).` };
    if (sha(`${s.prev_hash}|${s.from_id}|${s.to_id}|${s.row_count}|${s.rows_hash}`) !== s.seal_hash) return { seals: seals.length, sealedRows, unsealed: 0, ok: false, brokenAt: s.id, reason: `Seal #${s.id} itself was altered.` };
    prev = s.seal_hash;
    sealedRows += count;
  }
  const lastTo = Number(seals[seals.length - 1]?.to_id ?? 0);
  const un = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_audit_log WHERE id > ?", [lastTo]).catch(() => null);
  return { seals: seals.length, sealedRows, unsealed: Number(un?.n ?? 0), ok: true, brokenAt: null, reason: null };
}

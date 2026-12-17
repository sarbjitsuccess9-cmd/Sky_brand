import "server-only";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, stat, unlink } from "node:fs/promises";
import { createGunzip, createGzip } from "node:zlib";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createInterface } from "node:readline";
import path from "node:path";
import { exec, one, query } from "@/lib/db";
import { env } from "@/lib/env";
import { privateRoot } from "@/lib/storage";
import { settingNum } from "./settings";

/**
 * RETENTION & BACKUP.
 * Each class below lists the *non-needed* data that can be purged after N days (configurable per class in sky_retention_classes).
 * Before anything is deleted the rows are written to a gzip NDJSON file in storage/private/backups (never a public path).
 * Legal, financial and audit data is NOT in any class — see EXCLUDED, which the page lists in plain words.
 */
export type Target = { table: string; dateCol: string; where?: string; mode?: "delete" | "null"; nullCol?: string; note?: string };
export type ClassDef = { key: string; label: string; description: string; targets: Target[] };

export const CLASSES: ClassDef[] = [
  { key: "chat_media", label: "Chat attachments", description: "Photos and files shared in customer chats. The conversation text itself is kept as the record; only the attachment links are cleared.",
    targets: [{ table: "biz_messages", dateCol: "created_at", where: "attachments IS NOT NULL AND attachments <> '' AND attachments <> '[]'", mode: "null", nullCol: "attachments" }] },
  { key: "drafts", label: "AI reply drafts", description: "Suggested replies that were never needed or already used.", targets: [{ table: "sky_ai_drafts", dateCol: "created_at" }] },
  { key: "sessions", label: "Visit sessions & one-time codes", description: "Anonymous visit sessions, page views, expired e-mail codes and used password-reset links.",
    targets: [{ table: "sky_page_views", dateCol: "viewed_at" }, { table: "sky_sessions", dateCol: "last_seen" }, { table: "sky_email_otps", dateCol: "created_at" }, { table: "sky_password_resets", dateCol: "created_at", where: "(used_at IS NOT NULL OR expires_at < NOW())" }] },
  { key: "delivery_logs", label: "Delivery & run logs", description: "Webhook attempts, notification delivery rows, scheduler and automation run logs.",
    targets: [{ table: "sky_webhook_deliveries", dateCol: "created_at", where: "status <> 'pending'" }, { table: "sky_notification_log", dateCol: "created_at" }, { table: "sky_job_runs", dateCol: "started_at" }, { table: "sky_automation_runs", dateCol: "created_at" }] },
  { key: "tracking", label: "Tracking counters", description: "Raw view hits and site-search logs (the daily totals are kept elsewhere).", targets: [{ table: "sky_view_hits", dateCol: "created_at" }, { table: "sky_search_log", dateCol: "created_at" }] },
  { key: "temp_resolved", label: "Finished temporary items", description: "Processed automation events, completed follow-ups, sent or cancelled scheduled messages, used download approvals.",
    targets: [{ table: "sky_auto_events", dateCol: "created_at", where: "status = 'processed'" }, { table: "sky_followups", dateCol: "created_at", where: "status <> 'open'" }, { table: "sky_scheduled_messages", dateCol: "created_at", where: "status <> 'pending'" }, { table: "sky_export_requests", dateCol: "created_at", where: "status <> 'pending'" }] },
];

/** Never purged by this tool, whatever the settings say. Shown on the Backups page. */
export const EXCLUDED: { label: string; why: string }[] = [
  { label: "Orders, payments, refunds, invoices and GST records", why: "Financial and tax law: kept for at least 8 years." },
  { label: "Loan applications, lender decisions and loan documents", why: "Financial and regulatory records." },
  { label: "KYC and identity documents (customers and staff)", why: "Regulatory; also encrypted and access-logged." },
  { label: "Audit trail, audit seals and staff sign-in history", why: "Evidence of who did what. Never deleted, only sealed against tampering." },
  { label: "Customer chat text, staff chat, case notes and ratings", why: "The recorded conversation is the record of what was promised." },
  { label: "Consents, legal acceptances and privacy requests", why: "Legal proof." },
  { label: "Commissions, warnings, reviews and staff changes", why: "Pay and accountability records." },
];

const DIR = privateRoot("backups");
const exists = new Map<string, { at: number; cols: string[] | null }>();
async function columns(table: string): Promise<string[] | null> {
  const hit = exists.get(table);
  if (hit && Date.now() - hit.at < 60_000) return hit.cols;
  const r = await query<{ c: string }>("SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION", [table]).catch(() => []);
  const cols = r.length ? r.map((x) => x.c) : null;
  exists.set(table, { at: Date.now(), cols });
  return cols;
}
const ident = (s: string) => `\`${s.replace(/[^A-Za-z0-9_]/g, "")}\``;
const condOf = (t: Target, days: number | null) => [days === null ? "" : `${ident(t.dateCol)} < DATE_SUB(NOW(), INTERVAL ${Math.max(1, Math.floor(days))} DAY)`, t.where ?? ""].filter(Boolean).join(" AND ") || "1=1";

export type ClassRow = { class_key: string; days: number; enabled: number; backup_first: number; last_run_at: string | null; last_rows: number | null };
export const classRows = () => query<ClassRow>("SELECT class_key, days, enabled, backup_first, last_run_at, last_rows FROM sky_retention_classes").catch(() => []);

export type Preview = { key: string; label: string; days: number; enabled: boolean; backupFirst: boolean; rows: number; oldest: string | null; tables: { table: string; rows: number; oldest: string | null; missing?: boolean }[] };
/** What a purge would remove right now. Read-only. */
export async function previewRetention(): Promise<Preview[]> {
  const cfg = new Map((await classRows()).map((r) => [r.class_key, r]));
  const out: Preview[] = [];
  for (const c of CLASSES) {
    const days = cfg.get(c.key)?.days ?? 30;
    const tables: Preview["tables"] = [];
    for (const t of c.targets) {
      if (!(await columns(t.table))) { tables.push({ table: t.table, rows: 0, oldest: null, missing: true }); continue; }
      const r = await one<{ n: number; o: string | null }>(`SELECT COUNT(*) AS n, MIN(${ident(t.dateCol)}) AS o FROM ${ident(t.table)} WHERE ${condOf(t, days)}`).catch(() => null);
      tables.push({ table: t.table, rows: Number(r?.n ?? 0), oldest: r?.o ? String(r.o) : null });
    }
    const dates = tables.map((t) => t.oldest).filter(Boolean).sort();
    out.push({ key: c.key, label: c.label, days, enabled: cfg.get(c.key)?.enabled === 1, backupFirst: cfg.get(c.key)?.backup_first !== 0, rows: tables.reduce((a, t) => a + t.rows, 0), oldest: dates[0] ?? null, tables });
  }
  return out;
}

/* ── backup writer ─────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
async function* ndjson(c: ClassDef, days: number | null, cap: { n: number }) {
  for (const t of c.targets) {
    const cols = await columns(t.table);
    if (!cols) continue;
    const order = cols.includes("id") ? "id" : cols[0]!;
    const cond = condOf(t, days);
    let offset = 0;
    for (;;) {
      const rows = await query<Record<string, unknown>>(`SELECT * FROM ${ident(t.table)} WHERE ${cond} ORDER BY ${ident(order)} LIMIT 1000 OFFSET ${offset}`);
      if (!rows.length) break;
      for (const r of rows) { cap.n++; yield JSON.stringify({ table: t.table, row: r }) + "\n"; }
      offset += rows.length;
      if (rows.length < 1000) break;
    }
  }
}

export async function writeBackup(c: ClassDef, days: number | null, kind: "pre_purge" | "manual", by: number | null, runId: number | null): Promise<{ id: number; rows: number; bytes: number } | null> {
  await mkdir(DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  const file = `${c.key}-${stamp}-${Math.random().toString(36).slice(2, 7)}.ndjson.gz`;
  const cap = { n: 0 };
  await pipeline(Readable.from(ndjson(c, days, cap)), createGzip({ level: 9 }), createWriteStream(path.join(DIR, file)));
  const st = await stat(path.join(DIR, file));
  const sha = createHash("sha256");
  await pipeline(createReadStream(path.join(DIR, file)), sha);
  const keep = await settingNum("backup_keep_days");
  const r = await exec(
    "INSERT INTO sky_backups (class_key, kind, file_name, bytes, row_count, tables_json, sha256, run_id, created_by, expires_at) VALUES (?,?,?,?,?,?,?,?,?, DATE_ADD(NOW(), INTERVAL ? DAY))",
    [c.key, kind, file, st.size, cap.n, JSON.stringify(c.targets.map((t) => t.table)).slice(0, 600), sha.digest("hex"), runId, by, Math.max(7, keep)],
  );
  return { id: r.insertId, rows: cap.n, bytes: st.size };
}

/* ── purge ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export type RunResult = Record<string, { rows: number; backup_id?: number; bytes?: number; error?: string; skipped?: string }>;
export async function runRetention(opts: { mode: "dry" | "live"; trigger: "manual" | "job"; by: number | null; only?: string }): Promise<{ runId: number; result: RunResult }> {
  const run = await exec("INSERT INTO sky_retention_runs (mode, trigger_kind, by_staff) VALUES (?,?,?)", [opts.mode, opts.trigger, opts.by]);
  const runId = run.insertId;
  const result: RunResult = {};
  const cfg = new Map((await classRows()).map((r) => [r.class_key, r]));
  const preview = await previewRetention();
  for (const c of CLASSES) {
    if (opts.only && opts.only !== c.key) continue;
    const conf = cfg.get(c.key);
    const pv = preview.find((p) => p.key === c.key)!;
    if (!conf || (!conf.enabled && opts.trigger === "job")) { result[c.key] = { rows: 0, skipped: "switched off" }; continue; }
    if (opts.mode === "dry") { result[c.key] = { rows: pv.rows }; continue; }
    if (pv.rows === 0) { result[c.key] = { rows: 0 }; continue; }
    try {
      let backup: { id: number; bytes: number } | null = null;
      if (conf.backup_first) {
        backup = await writeBackup(c, conf.days, "pre_purge", opts.by, runId);
        if (!backup) throw new Error("Backup could not be written — nothing was deleted.");
      }
      let total = 0;
      for (const t of c.targets) {
        if (!(await columns(t.table))) continue;
        const cond = condOf(t, conf.days);
        for (;;) {
          const r = t.mode === "null"
            ? await exec(`UPDATE ${ident(t.table)} SET ${ident(t.nullCol!)} = NULL WHERE ${cond} LIMIT 5000`)
            : await exec(`DELETE FROM ${ident(t.table)} WHERE ${cond} LIMIT 5000`);
          total += r.affectedRows;
          if (r.affectedRows < 5000) break;
        }
      }
      result[c.key] = { rows: total, backup_id: backup?.id, bytes: backup?.bytes };
      await exec("UPDATE sky_retention_classes SET last_run_at = NOW(), last_rows = ? WHERE class_key = ?", [total, c.key]);
    } catch (e) {
      result[c.key] = { rows: 0, error: (e instanceof Error ? e.message : "failed").slice(0, 200) };
    }
  }
  if (opts.mode === "live") await purgeExpiredBackups().catch(() => undefined);
  await exec("UPDATE sky_retention_runs SET result = ?, finished_at = NOW() WHERE id = ?", [JSON.stringify(result).slice(0, 60_000), runId]);
  return { runId, result };
}

/** Backups are not kept forever either: files past `expires_at` are removed (the row stays as a record). */
export async function purgeExpiredBackups(): Promise<number> {
  const old = await query<{ id: number; file_name: string }>("SELECT id, file_name FROM sky_backups WHERE deleted_at IS NULL AND expires_at IS NOT NULL AND expires_at < NOW()");
  for (const b of old) {
    await unlink(path.join(DIR, path.basename(b.file_name))).catch(() => undefined);
    await exec("UPDATE sky_backups SET deleted_at = NOW() WHERE id = ?", [b.id]);
  }
  return old.length;
}

/* ── reading a backup (viewer + download) ─────────────────────────────────────────────────────────────────────────────────────── */
export const backupPath = (file: string) => path.join(DIR, path.basename(file));
export async function readBackup(file: string, table: string | null, offset: number, limit: number): Promise<{ tables: Record<string, number>; rows: Record<string, unknown>[]; more: boolean }> {
  const tables: Record<string, number> = {};
  const rows: Record<string, unknown>[] = [];
  let seen = 0;
  let more = false;
  const rl = createInterface({ input: createReadStream(backupPath(file)).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    let o: { table: string; row: Record<string, unknown> };
    try { o = JSON.parse(line); } catch { continue; }
    tables[o.table] = (tables[o.table] ?? 0) + 1;
    if (table && o.table !== table) continue;
    if (seen >= offset && rows.length < limit) rows.push(o.row);
    else if (seen >= offset + limit) more = true;
    seen++;
  }
  return { tables, rows, more };
}

/* ── signed, short-lived download links bound to one person ───────────────────────────────────────────────────────────────────── */
const secret = () => env.sessionSecret || "dev-only-insecure-secret-change-me";
export function signDownload(backupId: number, uid: number, ttlSec = 600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const body = `${backupId}.${uid}.${exp}`;
  return `${body}.${createHmac("sha256", secret()).update(`backup:${body}`).digest("base64url")}`;
}
export function verifyDownload(token: string, uid: number): number | null {
  const [id, u, exp, sig] = token.split(".");
  if (!id || !u || !exp || !sig) return null;
  const want = createHmac("sha256", secret()).update(`backup:${id}.${u}.${exp}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(want);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(u) !== uid || Number(exp) < Date.now() / 1000) return null;
  return Number(id);
}

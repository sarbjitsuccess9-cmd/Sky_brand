import "server-only";
import { exec, one, query } from "@/lib/db";
import { BooksError, accountMap, need, postJournal, reverseJournal } from "./core";
import { fyLabel, fyRange, r2, type Owner } from "./types";

export type CloseRow = { fy: number; status: string; net_profit: number; closed_by: string; closed_at: string; reopened_at: string | null; note: string };

export async function closes(owner: Owner): Promise<CloseRow[]> {
  return query<CloseRow>("SELECT fy, status, net_profit, closed_by, closed_at, reopened_at, note FROM sky_books_fy_close WHERE owner_role = ? AND owner_id = ? ORDER BY fy DESC", [owner.role, owner.id]);
}

/** Profit / loss of a financial year that is not yet closed, plus the account lines the closing entry will clear. */
export async function closePreview(owner: Owner, fy: number) {
  const r = fyRange(fy);
  const rows = await query<{ account_id: number; code: string; name: string; type: string; bal: number }>(
    `SELECT a.id AS account_id, a.code, a.name, a.type, SUM(l.credit - l.debit) AS bal FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id JOIN sky_books_accounts a ON a.id = l.account_id
     WHERE j.owner_role = ? AND j.owner_id = ? AND j.entry_date BETWEEN ? AND ? AND j.is_closing = 0 AND a.type IN ('income','expense') GROUP BY a.id, a.code, a.name, a.type HAVING ABS(bal) > 0.004 ORDER BY a.code`,
    [owner.role, owner.id, r.from, r.to]);
  const net = r2(rows.reduce((s, x) => s + Number(x.bal), 0));
  return { rows, net, range: r };
}

export async function closeYear(owner: Owner, fy: number, by: string, note: string) {
  const ex = await one<{ status: string }>("SELECT status FROM sky_books_fy_close WHERE owner_role = ? AND owner_id = ? AND fy = ?", [owner.role, owner.id, fy]);
  if (ex?.status === "closed") throw new BooksError(`${fyLabel(fy)} is already closed.`);
  const earlier = await one<{ fy: number }>("SELECT fy FROM sky_books_fy_close WHERE owner_role = ? AND owner_id = ? AND status = 'closed' AND fy > ? LIMIT 1", [owner.role, owner.id, fy]);
  if (earlier) throw new BooksError(`${fyLabel(earlier.fy)} is already closed - reopen it first.`);
  const p = await closePreview(owner, fy);
  const m = await accountMap(owner);
  const retained = need(m, "retained");
  const lines: { accountId: number; debit?: number; credit?: number; note?: string }[] = p.rows.map((x) => (Number(x.bal) > 0 ? { accountId: x.account_id, debit: r2(Number(x.bal)), note: "Close to retained earnings" } : { accountId: x.account_id, credit: r2(-Number(x.bal)), note: "Close to retained earnings" }));
  if (p.net > 0) lines.push({ accountId: retained.id, credit: p.net, note: `Profit ${fyLabel(fy)}` });
  else if (p.net < 0) lines.push({ accountId: retained.id, debit: -p.net, note: `Loss ${fyLabel(fy)}` });
  let journalId: number | null = null;
  if (lines.length >= 2) journalId = (await postJournal(owner, { date: p.range.to, memo: `Closing entry ${fyLabel(fy)} - profit moved to retained earnings`, source: "closing", postKey: `close:${fy}:${Date.now()}`, isClosing: true, skipLock: true, by, lines })).id;
  await exec(
    `INSERT INTO sky_books_fy_close (owner_role, owner_id, fy, status, net_profit, journal_id, closed_by, note) VALUES (?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE status = 'closed', net_profit = VALUES(net_profit), journal_id = VALUES(journal_id), closed_by = VALUES(closed_by), closed_at = NOW(), reopened_at = NULL, note = VALUES(note)`,
    [owner.role, owner.id, fy, "closed", p.net, journalId, by.slice(0, 40), note.slice(0, 255)],
  );
  await exec("UPDATE sky_books_settings SET lock_date = GREATEST(COALESCE(lock_date, '2000-01-01'), ?) WHERE owner_role = ? AND owner_id = ?", [p.range.to, owner.role, owner.id]);
  return { net: p.net };
}

export async function reopenYear(owner: Owner, fy: number, by: string) {
  const row = await one<{ status: string; journal_id: number | null }>("SELECT status, journal_id FROM sky_books_fy_close WHERE owner_role = ? AND owner_id = ? AND fy = ?", [owner.role, owner.id, fy]);
  if (!row || row.status !== "closed") throw new BooksError("That year isn't closed.");
  const later = await one<{ fy: number }>("SELECT fy FROM sky_books_fy_close WHERE owner_role = ? AND owner_id = ? AND status = 'closed' AND fy > ? LIMIT 1", [owner.role, owner.id, fy]);
  if (later) throw new BooksError(`Reopen ${fyLabel(later.fy)} first - years are reopened newest first.`);
  if (row.journal_id) await reverseJournal(owner, row.journal_id, { by, memo: `Reopened ${fyLabel(fy)}`, date: fyRange(fy).to });
  await exec("UPDATE sky_books_fy_close SET status = 'reopened', reopened_at = NOW() WHERE owner_role = ? AND owner_id = ? AND fy = ?", [owner.role, owner.id, fy]);
  const prev = await one<{ fy: number }>("SELECT fy FROM sky_books_fy_close WHERE owner_role = ? AND owner_id = ? AND status = 'closed' ORDER BY fy DESC LIMIT 1", [owner.role, owner.id]);
  await exec("UPDATE sky_books_settings SET lock_date = ? WHERE owner_role = ? AND owner_id = ?", [prev ? fyRange(prev.fy).to : null, owner.role, owner.id]);
}

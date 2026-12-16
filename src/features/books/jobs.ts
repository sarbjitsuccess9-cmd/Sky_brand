import "server-only";
import { query } from "@/lib/db";
import { syncBooks } from "./autopost";
import { remindersSweep } from "./filings";
import type { Owner } from "./types";

/** Scheduler handlers (registered in automation/jobs.ts): books.sync posts new invoices/payments/payouts for every set-up book; books.reminders nudges before due dates. */
export async function runBooksSync(): Promise<string> {
  const rows = await query<{ owner_role: string; owner_id: number }>("SELECT owner_role, owner_id FROM sky_books_settings WHERE seeded = 1");
  let posted = 0, failed = 0;
  for (const r of rows) {
    try {
      const s = await syncBooks({ role: r.owner_role as Owner["role"], id: r.owner_id });
      posted += s.invoices + s.payments + s.reversals + s.platform + s.payouts;
    } catch { failed++; }
  }
  return `${rows.length} book(s) synced, ${posted} entr${posted === 1 ? "y" : "ies"} posted${failed ? `, ${failed} failed` : ""}`;
}
export const runBooksReminders = () => remindersSweep();

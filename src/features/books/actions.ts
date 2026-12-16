"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one } from "@/lib/db";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { emitEvent } from "@/features/automation/emit";
import { BooksAuthError, resolveBooks, type BooksAccess, type BooksNeed } from "./owner";
import { BooksError, bankById, ensureBooks, listParties } from "./core";
import {
  addAccount, addBank, addTdsReceived, archiveParty, createBill, createEntry, depositTds, gstSettle, manualJournal, payBill, recordReturn, reverseEntryJournal, saveParty, saveSettings,
  setLockDate, setOpeningBalances, settleReturn, voidBill, voidEntry, voidReturn,
} from "./ops";
import { syncBooks } from "./autopost";
import { closeYear, reopenYear } from "./close";
import {
  addItem, createFiling, event, getFiling, requestCaCase, saveBooksFile, setDeadlineStatus, setItemStatus, updateFiling, type Filing,
} from "./filings";
import { buildReport } from "./reports";
import { loadTaxRates, addRate, tdsRates } from "./tax";
import { computeTax, BLANK_INPUT, type TaxInput } from "./taxCalc";
import { setConfig } from "./config";
import { booksBase, currentFy, fyLabel, isDate, isReportId, num, r2, todayISO, type EntryKind, type ReturnKind } from "./types";

// Server actions for the finance books. Owner is always derived from the session (never from the form): Sky staff act on ('admin',0), entrepreneurs on their own id.

const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const n = (fd: FormData, k: string) => num(fd.get(k));
const id = (fd: FormData, k: string) => { const v = Math.trunc(num(fd.get(k))); return v > 0 ? v : null; };
const flagOn = (fd: FormData, k: string) => ["1", "on", "true", "yes"].includes(s(fd, k));

function isRedirect(e: unknown) {
  return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}

/** Resolves access, runs the handler, turns BooksError into a friendly toast, refreshes pages and (for staff) writes the audit trail. */
async function run(need: BooksNeed, handler: (a: BooksAccess) => Promise<string | { message: string; after?: () => never }>, audited?: { action: string; target?: string }): Promise<ActionResult> {
  let a: BooksAccess;
  try {
    a = await resolveBooks(need);
  } catch (e) {
    if (isRedirect(e)) throw e;
    return res(false, e instanceof BooksAuthError ? e.message : "You don't have access to these books.");
  }
  if (need !== "view" && !a.perms[need === "edit" ? "edit" : need === "delete" ? "delete" : "export"]) return res(false, "Your role can view finance but not change it.");
  let out: string | { message: string; after?: () => never };
  try {
    await ensureBooks(a.owner);
    out = await handler(a);
  } catch (e) {
    if (isRedirect(e)) throw e;
    if (e instanceof BooksError) return res(false, e.message);
    console.error("[books]", e);
    return res(false, "That didn't save. Please check the details and try again.");
  }
  revalidatePath(booksBase(a.owner), "layout");
  if (a.isStaff) {
    revalidatePath("/admin/finance", "layout");
    if (audited) await audit({ action: audited.action, module: "finance", targetType: "books", targetId: audited.target ?? "admin:0", detail: typeof out === "string" ? out : out.message });
  }
  if (typeof out !== "string") {
    const msg = out.message;
    if (out.after) out.after();
    return res(true, msg);
  }
  return res(true, out);
}

type Act = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

// ── sync + settings ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export const syncNowAction: Act = async () =>
  run("edit", async (a) => {
    const r = await syncBooks(a.owner);
    const total = r.invoices + r.payments + r.reversals + r.platform + r.payouts;
    return total ? `Posted ${total} new entr${total === 1 ? "y" : "ies"} to your books.` : "Your books are already up to date.";
  });

export const saveSettingsAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    await saveSettings(a.owner, {
      businessName: s(fd, "businessName"), entityType: s(fd, "entityType"), pan: s(fd, "pan"), gstin: s(fd, "gstin"), gstRegistered: flagOn(fd, "gstRegistered"), gstFiling: s(fd, "gstFiling"),
      stateCode: s(fd, "stateCode"), tdsDeductor: flagOn(fd, "tdsDeductor"), auditApplicable: flagOn(fd, "auditApplicable"), presumptive: s(fd, "presumptive"), taxRegime: s(fd, "taxRegime"),
    });
    return "Tax profile saved. Your returns calendar will follow it.";
  }, { action: "books.settings" });

export const lockDateAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const d = s(fd, "lockDate");
    await setLockDate(a.owner, d || null);
    return d ? `Books locked up to ${d}. Nothing can be posted on or before it.` : "Lock removed.";
  }, { action: "books.lock" });

// ── day book ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const saveEntryAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const kind = s(fd, "kind") as EntryKind;
    await createEntry(a.owner, {
      kind, date: s(fd, "date") || todayISO(), partyId: id(fd, "partyId"), accountId: id(fd, "accountId"), bankId: id(fd, "bankId"), toBankId: id(fd, "toBankId"), amount: n(fd, "amount"),
      gstRate: n(fd, "gstRate"), gstMode: s(fd, "gstMode") === "incl" ? "incl" : "excl", intra: s(fd, "intra") !== "0", itc: fd.has("itc"), ref: s(fd, "ref"), note: s(fd, "note"), billId: id(fd, "billId"),
    }, a.actor.tag);
    return "Saved to your day book.";
  }, { action: "books.entry.create" });

export const voidEntryAction: Act = async (_p, fd) =>
  run("delete", async (a) => {
    const eid = id(fd, "id");
    if (!eid) throw new BooksError("Pick an entry.");
    await voidEntry(a.owner, eid, a.actor.tag);
    return "Entry cancelled. A reversing entry keeps your trail intact.";
  }, { action: "books.entry.void" });

// ── bills ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const saveBillAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const date = s(fd, "date") || todayISO();
    const section = s(fd, "tdsSection") || null;
    let tdsRate = n(fd, "tdsRate");
    if (section && !(tdsRate > 0)) tdsRate = (await tdsRates(date)).find((t) => t.section === section)?.rate ?? 0;
    await createBill(a.owner, {
      partyId: id(fd, "partyId") ?? 0, billNo: s(fd, "billNo"), date, dueDate: s(fd, "dueDate") || null, accountId: id(fd, "accountId") ?? 0, amount: n(fd, "amount"),
      gstRate: n(fd, "gstRate"), gstMode: s(fd, "gstMode") === "incl" ? "incl" : "excl", intra: s(fd, "intra") !== "0", itc: fd.has("itc"), tdsSection: section, tdsRate, note: s(fd, "note"),
    }, a.actor.tag);
    return "Bill saved. It shows under what you owe.";
  }, { action: "books.bill.create" });

export const payBillAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const bid = id(fd, "id");
    if (!bid) throw new BooksError("Pick a bill.");
    await payBill(a.owner, bid, { date: s(fd, "date") || todayISO(), bankId: id(fd, "bankId") ?? 0, amount: n(fd, "amount"), ref: s(fd, "ref") }, a.actor.tag);
    return "Payment recorded.";
  }, { action: "books.bill.pay" });

export const voidBillAction: Act = async (_p, fd) =>
  run("delete", async (a) => {
    const bid = id(fd, "id");
    if (!bid) throw new BooksError("Pick a bill.");
    await voidBill(a.owner, bid, a.actor.tag);
    return "Bill cancelled.";
  }, { action: "books.bill.void" });

// ── parties, banks, accounts ───────────────────────────────────────────────────────────────────────────────────────────────
export const savePartyAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    await saveParty(a.owner, { id: id(fd, "id") ?? undefined, kind: s(fd, "kind"), name: s(fd, "name"), gstin: s(fd, "gstin"), pan: s(fd, "pan"), mobile: s(fd, "mobile"), email: s(fd, "email"), stateCode: s(fd, "stateCode"), tdsSection: s(fd, "tdsSection"), notes: s(fd, "notes") });
    return "Party saved.";
  });
export const archivePartyAction: Act = async (_p, fd) =>
  run("delete", async (a) => {
    const pid = id(fd, "id");
    if (!pid) throw new BooksError("Pick a party.");
    await archiveParty(a.owner, pid);
    return "Party removed.";
  });
export const addBankAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    await addBank(a.owner, { name: s(fd, "name"), kind: s(fd, "kind"), last4: s(fd, "last4") });
    return "Account added.";
  }, { action: "books.bank.add" });
export const addAccountAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    await addAccount(a.owner, { code: s(fd, "code"), name: s(fd, "name"), type: s(fd, "type"), subtype: s(fd, "subtype") });
    return "Account added to your chart.";
  }, { action: "books.account.add" });

export const openingBalancesAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const rows: { accountId: number; amount: number }[] = [];
    for (const [k, v] of fd.entries()) {
      const m = /^bal_(\d+)$/.exec(k);
      if (m && String(v).trim() !== "") rows.push({ accountId: Number(m[1]), amount: num(v) });
    }
    await setOpeningBalances(a.owner, s(fd, "date") || todayISO(), rows, a.actor.tag);
    return "Opening balances saved. The remainder goes to opening balance equity so your books balance.";
  }, { action: "books.opening" });

export const manualJournalAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const acc = fd.getAll("acc").map(String), dr = fd.getAll("dr").map(String), cr = fd.getAll("cr").map(String);
    const lines = acc.map((x, i) => ({ accountId: Number(x) || 0, debit: r2(num(dr[i])), credit: r2(num(cr[i])) })).filter((l) => l.accountId && (l.debit > 0 || l.credit > 0));
    if (lines.length < 2) throw new BooksError("Add at least two lines.");
    await manualJournal(a.owner, { date: s(fd, "date") || todayISO(), memo: s(fd, "memo"), lines }, a.actor.tag);
    return "Journal entry posted.";
  }, { action: "books.journal.manual" });

export const reverseJournalAction: Act = async (_p, fd) =>
  run("delete", async (a) => {
    const jid = id(fd, "id");
    if (!jid) throw new BooksError("Pick an entry.");
    await reverseEntryJournal(a.owner, jid, a.actor.tag);
    return "Reversed. The original stays in your journal for the trail.";
  }, { action: "books.journal.reverse" });

// ── returns, TDS, GST ──────────────────────────────────────────────────────────────────────────────────────────────────────
export const recordReturnAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const kind = s(fd, "kind") as ReturnKind;
    let partyId = id(fd, "partyId");
    const typed = s(fd, "partyName");
    if (!partyId && typed.length >= 2) {
      // a name typed instead of picked becomes a party, so the dues show on its ledger
      const supplierSide = kind === "purchase_return" || kind === "debit_note";
      const same = (await listParties(a.owner)).find((p) => p.name.toLowerCase() === typed.toLowerCase());
      partyId = same?.id ?? (await saveParty(a.owner, { kind: supplierSide ? "supplier" : "customer", name: typed }));
    }
    await recordReturn(a.owner, {
      kind, date: s(fd, "date") || todayISO(), partyId, partyName: typed, refText: s(fd, "refText"), amount: n(fd, "amount"), gstRate: n(fd, "gstRate"),
      gstMode: s(fd, "gstMode") === "incl" ? "incl" : "excl", intra: s(fd, "intra") !== "0", reason: s(fd, "reason"), bankId: id(fd, "bankId"),
    }, a.actor.tag);
    return "Return recorded and posted to your books.";
  }, { action: "books.return.create" });

/** Records a marketplace return (seller_returns) in the books, so its refund shows in the P&L. */
export const recordMarketplaceReturnAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const rid = id(fd, "id");
    if (!rid) throw new BooksError("Pick a return.");
    const r = await one<{ id: number; customer_name: string | null; order_id: number; refund_amount: number; reason: string | null; created_at: string; seller_role: string; seller_id: number }>(
      "SELECT id, customer_name, order_id, refund_amount, reason, created_at, seller_role, seller_id FROM seller_returns WHERE id = ?", [rid]);
    if (!r) throw new BooksError("That return wasn't found.");
    if (!a.isStaff && !(r.seller_role === "entrepreneur" && r.seller_id === a.owner.id)) throw new BooksError("That return isn't in your shop.");
    if (!(Number(r.refund_amount) > 0)) throw new BooksError("This return has no refund amount yet.");
    await recordReturn(a.owner, {
      kind: "sale_return", date: String(r.created_at).slice(0, 10), partyName: r.customer_name ?? "Shopper", refText: `Order #${r.order_id}`, amount: Number(r.refund_amount), gstRate: 0, reason: r.reason ?? "Marketplace return",
      source: "seller_return", sourceId: r.id,
    }, a.actor.tag);
    return "Return added to your books.";
  }, { action: "books.return.marketplace" });

export const settleReturnAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const rid = id(fd, "id");
    if (!rid) throw new BooksError("Pick a return.");
    await settleReturn(a.owner, rid, { date: s(fd, "date") || todayISO(), bankId: id(fd, "bankId") ?? 0, mode: s(fd, "mode") === "adjusted" ? "adjusted" : "refunded" }, a.actor.tag);
    return s(fd, "mode") === "adjusted" ? "Marked as adjusted against dues." : "Refund recorded.";
  }, { action: "books.return.settle" });

export const voidReturnAction: Act = async (_p, fd) =>
  run("delete", async (a) => {
    const rid = id(fd, "id");
    if (!rid) throw new BooksError("Pick a return.");
    await voidReturn(a.owner, rid, a.actor.tag);
    return "Return cancelled.";
  }, { action: "books.return.void" });

export const addTdsReceivedAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    await addTdsReceived(a.owner, { partyName: s(fd, "partyName"), pan: s(fd, "pan"), section: s(fd, "section"), date: s(fd, "date") || todayISO(), amountPaid: n(fd, "amountPaid"), rate: n(fd, "rate"), certNo: s(fd, "certNo"), note: s(fd, "note") });
    return "TDS deducted by a customer saved - it counts as credit in your return.";
  });
export const depositTdsAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const ids = fd.getAll("id").map((x) => Number(x)).filter((x) => x > 0);
    await depositTds(a.owner, ids, { date: s(fd, "date") || todayISO(), bankId: id(fd, "bankId") ?? 0, challan: s(fd, "challan") }, a.actor.tag);
    return "TDS deposit recorded.";
  }, { action: "books.tds.deposit" });

export const gstSettleAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    await gstSettle(a.owner, { date: s(fd, "date") || todayISO(), bankId: id(fd, "bankId"), memo: s(fd, "memo") }, a.actor.tag);
    return "GST set-off posted: output tax cleared against input credit, balance paid from the bank.";
  }, { action: "books.gst.settle" });

// ── calendar + filings ─────────────────────────────────────────────────────────────────────────────────────────────────────
export const deadlineStatusAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const did = id(fd, "id");
    const st = s(fd, "status");
    if (!did || !["pending", "filed", "skipped"].includes(st)) throw new BooksError("Pick a due date.");
    await setDeadlineStatus(a.owner, did, st as "pending" | "filed" | "skipped");
    return st === "filed" ? "Marked as filed." : st === "skipped" ? "Marked as not applicable." : "Back on your list.";
  });

/** A staff member may act on any filing (oversight); an entrepreneur only on their own. */
async function mine(a: BooksAccess, fid: number | null): Promise<Filing> {
  if (!fid) throw new BooksError("Pick a filing.");
  const f = await getFiling(fid);
  if (!f || (!a.isStaff && !(f.owner_role === a.owner.role && f.owner_id === a.owner.id))) throw new BooksError("That filing wasn't found.");
  return f;
}

export const createFilingAction: Act = async (_p, fd) => {
  let to = "";
  const r = await run("edit", async (a) => {
    const f = await createFiling(a.owner, {
      kind: s(fd, "kind"), clientName: s(fd, "clientName"), clientPan: s(fd, "clientPan"), clientType: s(fd, "clientType") || undefined, fy: Math.trunc(n(fd, "fy")) || currentFy(), periodLabel: s(fd, "periodLabel") || undefined,
      formType: s(fd, "formType") || undefined, regime: s(fd, "regime") || undefined, dueDate: s(fd, "dueDate") || null, deadlineId: id(fd, "deadlineId"), notes: s(fd, "notes"),
    }, a.actor.tag);
    to = `${booksBase(a.owner)}/filings/${f.id}`;
    return `Filing created (${f.code}). Your document checklist is ready.`;
  }, { action: "books.filing.create" });
  if (r?.ok && to) redirect(to);
  return r;
};

export const updateFilingAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const f = await mine(a, id(fd, "id"));
    const num0 = (k: string) => (s(fd, k) === "" ? undefined : n(fd, k));
    await updateFiling(f, {
      status: s(fd, "status") || undefined, ackNo: fd.has("ackNo") ? s(fd, "ackNo") : undefined, filedOn: fd.has("filedOn") ? s(fd, "filedOn") || null : undefined, verifiedOn: fd.has("verifiedOn") ? s(fd, "verifiedOn") || null : undefined,
      taxPayable: num0("taxPayable"), taxPaid: num0("taxPaid"), refund: num0("refund"), notes: fd.has("notes") ? s(fd, "notes") : undefined, formType: fd.has("formType") ? s(fd, "formType") : undefined,
      regime: fd.has("regime") ? s(fd, "regime") : undefined, dueDate: fd.has("dueDate") ? s(fd, "dueDate") || null : undefined, clientName: fd.has("clientName") ? s(fd, "clientName") : undefined, clientPan: fd.has("clientPan") ? s(fd, "clientPan") : undefined,
    }, { tag: a.actor.tag, staff: a.isStaff });
    return "Filing updated.";
  }, { action: "books.filing.update" });

export const itemStatusAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const f = await mine(a, id(fd, "filingId"));
    const itemId = id(fd, "itemId");
    if (!itemId) throw new BooksError("Pick a checklist row.");
    await setItemStatus(f, itemId, s(fd, "status"), s(fd, "note"), a.actor.tag);
    return "Checklist updated.";
  });

export const addItemAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const f = await mine(a, id(fd, "filingId"));
    await addItem(f, s(fd, "label"), flagOn(fd, "required"));
    return "Added to the checklist.";
  });

export const uploadFileAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const f = await mine(a, id(fd, "filingId"));
    const kind = s(fd, "kind") === "ack" ? "ack" : s(fd, "kind") === "attachment" ? "attachment" : "item";
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) throw new BooksError("Choose a file to upload (PDF, image, Excel or CSV - up to 15 MB).");
    const itemId = id(fd, "itemId");
    await saveBooksFile({ role: f.owner_role as "admin" | "entrepreneur", id: f.owner_id }, f.id, itemId, kind, file, a.actor.tag);
    if (itemId && kind === "item") await exec("UPDATE sky_books_filing_items SET status = 'received' WHERE id = ? AND filing_id = ? AND status = 'pending'", [itemId, f.id]);
    await event(f.id, "file", a.actor.tag, kind === "ack" ? "Acknowledgement uploaded" : `File uploaded: ${file.name}`.slice(0, 200));
    if (kind === "ack") await emitEvent("books.filing.ack", { filingId: f.id, ownerRole: f.owner_role, ownerId: f.owner_id }, null);
    return kind === "ack" ? "Acknowledgement saved with the filing." : "File uploaded.";
  });

export const caCaseAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const f = await mine(a, id(fd, "id"));
    const r = await requestCaCase(f);
    if (!r.ok) throw new BooksError(r.error ?? "Couldn't open a CA case.");
    return `A Sky CA case (${r.code}) is open. You can follow it in Documents.`;
  });

/** Saves a tax computation on a filing. The browser calculator is only a preview: the numbers kept here are recomputed on the server from the dated rates. */
export const saveComputationAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const f = await mine(a, id(fd, "id"));
    let input: TaxInput;
    try { input = { ...BLANK_INPUT, ...(JSON.parse(s(fd, "input")) as Partial<TaxInput>) }; } catch { throw new BooksError("Couldn't read the figures. Please recalculate."); }
    for (const k of Object.keys(BLANK_INPUT) as (keyof TaxInput)[]) if (typeof BLANK_INPUT[k] === "number") (input[k] as number) = num(input[k]);
    const rates = await loadTaxRates(f.fy);
    const result = computeTax(input, rates);
    await exec("UPDATE sky_books_filings SET comp_json = ?, regime = ?, tax_payable = ?, refund_amount = ? WHERE id = ?", [JSON.stringify({ input, result, ratesAsOf: rates.asOf, at: new Date().toISOString() }), input.regime, result.payable, result.refund, f.id]);
    await event(f.id, "computation", a.actor.tag, `Tax estimate saved: ${input.regime} regime, payable ${result.payable}, refund ${result.refund}`);
    return `Estimate saved: ${result.payable > 0 ? `₹${Math.round(result.payable).toLocaleString("en-IN")} payable` : result.refund > 0 ? `₹${Math.round(result.refund).toLocaleString("en-IN")} refund` : "no tax due"}. Verify with a CA before filing.`;
  });

// ── year end + statements ──────────────────────────────────────────────────────────────────────────────────────────────────
export const closeYearAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const fy = Math.trunc(n(fd, "fy"));
    if (!(fy > 2000)) throw new BooksError("Pick the year to close.");
    const r = await closeYear(a.owner, fy, a.actor.tag, s(fd, "note"));
    return `${fyLabel(fy)} closed. ${r.net >= 0 ? "Profit" : "Loss"} of ₹${Math.abs(r.net).toLocaleString("en-IN")} moved to retained earnings and the books are locked to 31 Mar ${fy + 1}.`;
  }, { action: "books.fy.close" });

export const reopenYearAction: Act = async (_p, fd) =>
  run("delete", async (a) => {
    const fy = Math.trunc(n(fd, "fy"));
    await reopenYear(a.owner, fy, a.actor.tag);
    return `${fyLabel(fy)} reopened.`;
  }, { action: "books.fy.reopen" });

export const saveStatementAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    const kind = s(fd, "r");
    if (!isReportId(kind) || !["bs", "pnl", "cf", "tb"].includes(kind)) throw new BooksError("Pick a statement to save.");
    const doc = await buildReport(a.owner, kind, { fy: Math.trunc(n(fd, "fy")) || currentFy(), from: s(fd, "from") || undefined, to: s(fd, "to") || undefined, asOf: s(fd, "asOf") || undefined });
    await exec("INSERT INTO sky_books_statements (owner_role, owner_id, kind, label, from_date, to_date, payload, is_final, created_by) VALUES (?,?,?,?,?,?,?,?,?)", [
      a.owner.role, a.owner.id, kind, (s(fd, "label") || `${doc.title} - ${doc.periodLabel}`).slice(0, 120), isDate(doc.from) ? doc.from : null, isDate(doc.to) ? doc.to : todayISO(), JSON.stringify(doc), flagOn(fd, "final") ? 1 : 0, a.actor.tag,
    ]);
    return "Statement saved. Find it under Saved statements.";
  });

// ── admin-only ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const addRateAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    if (!a.isStaff) throw new BooksError("Only Sky staff can change rates.");
    const from = s(fd, "from");
    if (!isDate(from)) throw new BooksError("Pick the date this rate starts from.");
    const group = s(fd, "group");
    if (!["slab", "param", "surcharge", "tds", "gst"].includes(group)) throw new BooksError("Pick the kind of rate.");
    if (!s(fd, "label")) throw new BooksError("Add a short label (e.g. 'Section 194C - contractors').");
    await addRate({ group, regime: s(fd, "regime"), band: s(fd, "band"), key: s(fd, "key"), lower: n(fd, "lower"), upper: s(fd, "upper") === "" ? null : n(fd, "upper"), rate: n(fd, "rate"), amount: n(fd, "amount"), label: s(fd, "label"), from, note: s(fd, "note") });
    return `Rate saved from ${from}. Older rows stay for past years.`;
  }, { action: "books.rate.add" });

export const saveConfigAction: Act = async (_p, fd) =>
  run("edit", async (a) => {
    if (!a.isStaff) throw new BooksError("Only Sky staff can change this.");
    const cap = n(fd, "maxPlanPrice");
    if (!(cap >= 0)) throw new BooksError("Enter the highest plan price that includes books.");
    await setConfig("max_plan_price", String(Math.round(cap)));
    const days = s(fd, "reminderDays");
    if (!/^\d{1,2}(\s*,\s*\d{1,2})*$/.test(days)) throw new BooksError("Reminder days look like 7,3,1,0.");
    await setConfig("reminder_days", days.replace(/\s/g, ""));
    if (s(fd, "disclaimer")) await setConfig("disclaimer", s(fd, "disclaimer"));
    return "Books settings saved.";
  }, { action: "books.config" });

void bankById;

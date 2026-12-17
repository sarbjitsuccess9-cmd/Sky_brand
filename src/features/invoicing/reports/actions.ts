"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, query, transaction } from "@/lib/db";
import { env } from "@/lib/env";
import { allowShared } from "@/lib/rateLimit";
import { sendEmail } from "@/features/email/mailer";
import type { Owner } from "../types";
import { rupees, todayISO, fmtDate } from "../money";
import { resolveOwner, type InvoicingAccess } from "../owner";
import * as svc from "../service";
import { billLinks } from "./links";
import { getBillRow, quickSearchBills, type QuickHit } from "./queries";

// Server actions of the All bills dashboard. Every action: session → owner → zod → rows filtered by that owner.
export type Res<T = undefined> = { ok: true; message: string; data?: T } | { ok: false; error: string };
const good = <T,>(message: string, data?: T): Res<T> => ({ ok: true, message, data });
const bad = (error: string): Res<never> => ({ ok: false, error });

type Ctx = { owner: Owner; actorRole: string; actorId: number; access: InvoicingAccess };
async function ctx(): Promise<Ctx | string> {
  let access: InvoicingAccess;
  try {
    access = await resolveOwner();
  } catch (e) {
    return e instanceof Error ? e.message : "Please sign in again.";
  }
  if (!await allowShared(`inv-rep:${access.owner.role}:${access.owner.id}`, 240, 60_000)) return "Slow down a little — try again in a minute.";
  return { owner: access.owner, actorRole: access.actor.role, actorId: access.actor.id, access };
}
const audit = (o: Owner, a: { actorRole: string; actorId: number }, invoiceId: number, action: string, summary: string) =>
  exec("INSERT INTO inv_audit (owner_role, owner_id, invoice_id, action, actor_role, actor_id, summary) VALUES (?,?,?,?,?,?,?)", [o.role, o.id, invoiceId, action, a.actorRole, a.actorId, summary.slice(0, 250)]).catch(() => undefined);
const refresh = () => {
  revalidatePath("/engine/invoices");
  revalidatePath("/admin/invoices");
};
const ids = z.array(z.number().int().positive()).min(1).max(200);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// ---------- payments ----------
const paySchema = z.object({
  id: z.number().int().positive(),
  amount: z.number().positive().max(1e9),
  method: z.enum(["upi", "card", "cash", "bank", "cheque", "credit", "later"]),
  paidOn: dateStr,
  reference: z.string().trim().max(120).default(""),
  note: z.string().trim().max(255).default(""),
});

export async function recordPayment(input: z.input<typeof paySchema>): Promise<Res<{ status: string }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = paySchema.safeParse(input);
  if (!p.success) return bad("Check the amount and date.");
  const { id, ...rest } = p.data;
  const r = await svc.addPayment(c.access, { invoiceId: id, ...rest });
  if (!r.ok) return bad(r.error);
  refresh();
  const row = await getBillRow({ kind: "owner", owner: c.owner }, id);
  return good(row && row.balance <= 0.004 ? "Paid in full — nice." : `Payment recorded.${row ? ` ${rupees(row.balance)} still to come.` : ""}`, { status: row?.paymentStatus ?? "partial" });
}

const bulkIds = z.object({ ids });

export async function bulkMarkPaid(input: { ids: number[]; method?: string }): Promise<Res<{ done: number; skipped: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = bulkIds.extend({ method: z.enum(["upi", "card", "cash", "bank", "cheque"]).default("bank") }).safeParse(input);
  if (!p.success) return bad("Pick up to 200 bills.");
  let done = 0;
  let skipped = 0;
  for (const id of p.data.ids) {
    const row = await getBillRow({ kind: "owner", owner: c.owner }, id);
    if (!row || row.balance <= 0 || row.status === "draft" || row.status === "cancelled" || row.status === "returned" || ["credit_note", "refund_voucher"].includes(row.docType)) { skipped++; continue; }
    const r = await svc.addPayment(c.access, { invoiceId: id, amount: row.balance, method: p.data.method, paidOn: todayISO(), reference: "", note: "Marked paid in bulk" });
    if (r.ok) done++; else skipped++;
  }
  refresh();
  return done ? good(`${done} bill${done > 1 ? "s" : ""} marked paid${skipped ? ` · ${skipped} skipped` : ""}.`, { done, skipped }) : bad("Nothing to mark paid — those bills are already settled or not issued.");
}

// ---------- returned / trash ----------
export async function setReturned(input: { id: number; returned: boolean }): Promise<Res> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = z.object({ id: z.number().int().positive(), returned: z.boolean() }).safeParse(input);
  if (!p.success) return bad("Pick a bill.");
  const row = await getBillRow({ kind: "owner", owner: c.owner }, p.data.id);
  if (!row || row.status === "draft" || row.status === "cancelled") return bad("Only issued bills can be marked returned.");
  const r = await svc.setReturned(c.access, p.data.id, p.data.returned);
  if (!r.ok) return bad(r.error);
  refresh();
  return good(p.data.returned ? "Marked as returned. It no longer counts towards revenue." : "Return undone.");
}

async function setTrash(ids_: number[], c: Ctx, trashed: boolean) {
  let n = 0;
  for (const id of ids_) if ((await svc.setTrashed(c.access, id, trashed)).ok) n++;
  refresh();
  return n;
}

export async function trashBills(input: { ids: number[] }): Promise<Res<{ n: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = bulkIds.safeParse(input);
  if (!p.success) return bad("Pick up to 200 bills.");
  const n = await setTrash(p.data.ids, c, true);
  return good(`${n} bill${n === 1 ? "" : "s"} moved to trash. You can restore them any time.`, { n });
}

export async function restoreBills(input: { ids: number[] }): Promise<Res<{ n: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = bulkIds.safeParse(input);
  if (!p.success) return bad("Pick up to 200 bills.");
  const n = await setTrash(p.data.ids, c, false);
  return good(`${n} bill${n === 1 ? "" : "s"} restored.`, { n });
}

/** Draft copy / draft credit note — created by the invoicing core; the dashboard then opens it in the editor. */
export async function duplicateBill(input: { id: number }): Promise<Res<{ id: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const r = await svc.duplicateInvoice(c.access, Number(input.id));
  if (!r.ok) return bad(r.error);
  refresh();
  return good("Copied as a draft.", { id: r.id });
}
export async function creditNoteFor(input: { id: number }): Promise<Res<{ id: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const r = await svc.createCreditNote(c.access, Number(input.id));
  if (!r.ok) return bad(r.error);
  refresh();
  return good("Credit note drafted — trim the lines, then issue it.", { id: r.id });
}

/** Permanent delete — only rows already in the trash, and only with `confirm: true` (the UI asks first). */
export async function purgeBills(input: { ids: number[]; confirm: boolean }): Promise<Res<{ n: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = bulkIds.extend({ confirm: z.literal(true) }).safeParse(input);
  if (!p.success) return bad("Please confirm the permanent delete.");
  const rows = await query<{ id: number }>("SELECT id FROM inv_invoices WHERE id IN (?) AND owner_role = ? AND owner_id = ? AND is_deleted = 1", [p.data.ids, c.owner.role, c.owner.id]);
  const list = rows.map((r) => r.id);
  if (!list.length) return bad("Only bills in the trash can be deleted forever.");
  await transaction(async (conn) => {
    await conn.query("DELETE FROM inv_invoice_items WHERE invoice_id IN (?)", [list]);
    await conn.query("DELETE FROM inv_payments WHERE invoice_id IN (?)", [list]);
    await conn.query("DELETE FROM inv_share_tokens WHERE invoice_id IN (?)", [list]);
    await conn.query("DELETE FROM inv_reminders WHERE invoice_id IN (?)", [list]);
    await conn.query("UPDATE inv_invoices SET ref_invoice_id = NULL WHERE ref_invoice_id IN (?)", [list]);
    await conn.query("DELETE FROM inv_invoices WHERE id IN (?) AND owner_role = ? AND owner_id = ?", [list, c.owner.role, c.owner.id]);
    for (const id of list) await conn.query("INSERT INTO inv_audit (owner_role, owner_id, invoice_id, action, actor_role, actor_id, summary) VALUES (?,?,?,?,?,?,?)", [c.owner.role, c.owner.id, id, "purged", c.actorRole, c.actorId, "Deleted permanently"]);
  });
  refresh();
  return good(`${list.length} bill${list.length === 1 ? "" : "s"} deleted permanently.`, { n: list.length });
}

// ---------- share + reminders ----------
async function ensureShareToken(c: Ctx, invoiceId: number): Promise<string> {
  const r = await svc.ensureShareToken(c.access, invoiceId);
  if (!r.ok) throw new Error(r.error);
  return r.token;
}

export async function shareBill(input: { id: number }): Promise<Res<{ url: string }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const row = await getBillRow({ kind: "owner", owner: c.owner }, Number(input.id));
  if (!row || row.status !== "issued") return bad("Issue the bill first, then share it.");
  const token = await ensureShareToken(c, row.id);
  return good("Link ready to copy.", { url: `${env.appUrl}${billLinks(c.owner.role).share(token)}` });
}

const reminderBody = (name: string, no: string, balance: number, due: string | null, link: string, biz: string) =>
  `Hi ${name || "there"}, a friendly reminder that bill ${no} for ${rupees(balance)} ${due ? `was due on ${fmtDate(due)}` : "is awaiting payment"}. You can view it here: ${link}\n\nThank you — ${biz}`;

/** Returns a ready WhatsApp / email message for one bill (and a share link). The UI opens wa.me; email goes through your SMTP mailbox. */
export async function prepareReminder(input: { id: number }): Promise<Res<{ message: string; mobile: string; link: string }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const row = await getBillRow({ kind: "owner", owner: c.owner }, Number(input.id));
  if (!row || row.balance <= 0 || row.status === "draft" || row.status === "cancelled" || row.status === "returned") return bad("There's nothing to remind about on this bill.");
  const token = await ensureShareToken(c, row.id);
  const link = `${env.appUrl}${billLinks(c.owner.role).share(token)}`;
  const biz = (await one<{ business_name: string }>("SELECT business_name FROM inv_owners WHERE owner_role = ? AND owner_id = ?", [c.owner.role, c.owner.id]))?.business_name || "Sky Brand";
  return good("Reminder ready.", { message: reminderBody(row.customerName, row.invoiceNo ?? `#${row.id}`, row.balance, row.dueDate, link, biz), mobile: row.customerMobile.replace(/\D/g, ""), link });
}

export async function logWhatsappReminder(input: { id: number }): Promise<Res> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const row = await getBillRow({ kind: "owner", owner: c.owner }, Number(input.id));
  if (!row) return bad("That bill wasn't found.");
  await exec("INSERT INTO inv_reminders (invoice_id, owner_role, owner_id, channel, sent) VALUES (?,?,?,'whatsapp',1)", [row.id, c.owner.role, c.owner.id]);
  refresh();
  return good("Reminder logged.");
}

/** Emails reminders (SMTP). Skips paid bills and bills without an email; max one per bill per 24h. */
export async function sendReminders(input: { ids: number[] }): Promise<Res<{ sent: number; skipped: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = bulkIds.safeParse(input);
  if (!p.success) return bad("Pick up to 200 bills.");
  if (!await allowShared(`inv-remind:${c.owner.role}:${c.owner.id}`, 60, 3_600_000)) return bad("That's plenty of reminders for one hour — try later.");
  const biz = (await one<{ business_name: string }>("SELECT business_name FROM inv_owners WHERE owner_role = ? AND owner_id = ?", [c.owner.role, c.owner.id]))?.business_name || "Sky Brand";
  let sent = 0;
  let skipped = 0;
  let dev = "";
  for (const id of p.data.ids) {
    const row = await getBillRow({ kind: "owner", owner: c.owner }, id);
    const recent = row?.lastReminderAt && Date.now() - new Date(row.lastReminderAt.replace(" ", "T")).getTime() < 86_400_000;
    if (!row || !row.customerEmail || row.balance <= 0 || ["draft", "cancelled", "returned"].includes(row.status) || recent) { skipped++; continue; }
    const token = await ensureShareToken(c, id);
    const link = `${env.appUrl}${billLinks(c.owner.role).share(token)}`;
    const res = await sendEmail({
      to: row.customerEmail,
      subject: `Reminder: bill ${row.invoiceNo ?? ""} · ${rupees(row.balance)} pending`,
      templateParams: { message: reminderBody(row.customerName, row.invoiceNo ?? `#${id}`, row.balance, row.dueDate, link, biz), name: row.customerName },
    });
    await exec("INSERT INTO inv_reminders (invoice_id, owner_role, owner_id, channel, sent) VALUES (?,?,?,'email',?)", [id, c.owner.role, c.owner.id, res.sent ? 1 : 0]);
    if (res.sent) sent++; else { skipped++; dev = res.devNote ?? dev; }
  }
  refresh();
  if (!sent) return bad(dev || "No reminder went out — customers need an email, a balance and no reminder in the last 24 hours.");
  return good(`${sent} reminder${sent > 1 ? "s" : ""} emailed${skipped ? ` · ${skipped} skipped` : ""}.`, { sent, skipped });
}

// ---------- presets ----------
export async function savePreset(input: { name: string; query: string }): Promise<Res<{ id: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = z.object({ name: z.string().trim().min(1).max(60), query: z.string().max(900) }).safeParse(input);
  if (!p.success) return bad("Give the preset a short name.");
  const have = await one<{ c: number }>("SELECT COUNT(*) AS c FROM inv_filter_presets WHERE owner_role = ? AND owner_id = ?", [c.owner.role, c.owner.id]);
  if (Number(have?.c) >= 30) return bad("You've saved 30 presets already — remove one first.");
  const r = await exec("INSERT INTO inv_filter_presets (owner_role, owner_id, name, `query`) VALUES (?,?,?,?)", [c.owner.role, c.owner.id, p.data.name, p.data.query]);
  refresh();
  return good("Preset saved.", { id: r.insertId });
}

export async function deletePreset(input: { id: number }): Promise<Res> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  await exec("DELETE FROM inv_filter_presets WHERE id = ? AND owner_role = ? AND owner_id = ?", [Number(input.id) || 0, c.owner.role, c.owner.id]);
  refresh();
  return good("Preset removed.");
}

export async function quickSearch(q: string): Promise<QuickHit[]> {
  const c = await ctx();
  if (typeof c === "string") return [];
  const term = String(q ?? "").trim().slice(0, 60);
  if (term.length < 1) return [];
  return quickSearchBills({ kind: "owner", owner: c.owner }, term);
}

// ---------- recurring ----------
const recSchema = z.object({
  templateId: z.number().int().positive(),
  title: z.string().trim().max(120).default(""),
  frequency: z.enum(["weekly", "monthly", "quarterly", "yearly"]),
  startDate: dateStr,
  endDate: dateStr.nullable().optional(),
  mode: z.enum(["draft", "issue"]),
  dueDays: z.number().int().min(0).max(365).default(15),
});

export async function createRecurring(input: z.input<typeof recSchema>): Promise<Res<{ id: number }>> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  const p = recSchema.safeParse(input);
  if (!p.success) return bad("Check the dates and frequency.");
  const d = p.data;
  if (d.endDate && d.endDate < d.startDate) return bad("The end date is before the start date.");
  const tpl = await getBillRow({ kind: "owner", owner: c.owner }, d.templateId);
  if (!tpl) return bad("That bill wasn't found.");
  if (["credit_note", "refund_voucher"].includes(tpl.docType)) return bad("Credit notes can't repeat.");
  const r = await exec(
    "INSERT INTO inv_recurring (owner_role, owner_id, template_invoice_id, title, frequency, start_date, end_date, next_run, mode, due_days) VALUES (?,?,?,?,?,?,?,?,?,?)",
    [c.owner.role, c.owner.id, d.templateId, d.title || `${tpl.customerName} · ${d.frequency}`, d.frequency, d.startDate, d.endDate || null, d.startDate, d.mode, d.dueDays],
  );
  revalidatePath("/engine/invoices/reports/recurring");
  revalidatePath("/admin/invoices/reports/recurring");
  return good("Schedule saved. Run scripts/invoicing-recurring.mjs (or schedule it) to create the bills when due.", { id: r.insertId });
}

export async function toggleRecurring(input: { id: number; active: boolean }): Promise<Res> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  await exec("UPDATE inv_recurring SET is_active = ? WHERE id = ? AND owner_role = ? AND owner_id = ?", [input.active ? 1 : 0, Number(input.id) || 0, c.owner.role, c.owner.id]);
  revalidatePath("/engine/invoices/reports/recurring");
  revalidatePath("/admin/invoices/reports/recurring");
  return good(input.active ? "Schedule resumed." : "Schedule paused.");
}

export async function deleteRecurring(input: { id: number }): Promise<Res> {
  const c = await ctx();
  if (typeof c === "string") return bad(c);
  await exec("DELETE FROM inv_recurring WHERE id = ? AND owner_role = ? AND owner_id = ?", [Number(input.id) || 0, c.owner.role, c.owner.id]);
  revalidatePath("/engine/invoices/reports/recurring");
  revalidatePath("/admin/invoices/reports/recurring");
  return good("Schedule deleted. Bills it already made stay.");
}

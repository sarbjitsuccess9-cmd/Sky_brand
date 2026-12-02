"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { getSeller } from "../identity";
import { fail, ok, type ActionResult } from "../result";
import { notifySeller, ownsProduct } from "../ads/products";
import { getLead } from "./queries";

const done = () => revalidatePath("/seller", "layout");

const ReplyInput = z.object({
  lead_id: z.coerce.number().int().positive(),
  body: z.string().trim().min(1, "Write a message first.").max(2000),
});

export async function replyLeadAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = ReplyInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Write a message first.");
  const lead = await getLead(seller, parsed.data.lead_id);
  if (!lead) return fail("That lead isn't yours.");
  await exec("INSERT INTO seller_lead_messages (lead_id, sender, body) VALUES (?, 'seller', ?)", [lead.id, parsed.data.body]);
  await exec(
    "UPDATE seller_leads SET last_message_at = NOW(), status = IF(status = 'new', 'contacted', status) WHERE id = ? AND seller_role = ? AND seller_id = ?",
    [lead.id, seller.role, seller.id],
  );
  done();
  return ok(`Sent to ${lead.buyer_name}`);
}

const StatusInput = z.object({
  lead_id: z.coerce.number().int().positive(),
  status: z.enum(["new", "contacted", "quoted", "won", "lost"]),
  quote_amount: z
    .string()
    .trim()
    .default("")
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e10), "Enter the quote in rupees."),
});

export async function setLeadStatusAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = StatusInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Pick a status.");
  const { lead_id, status, quote_amount } = parsed.data;
  const lead = await getLead(seller, lead_id);
  if (!lead) return fail("That lead isn't yours.");
  await exec("UPDATE seller_leads SET status = ?, quote_amount = COALESCE(?, quote_amount) WHERE id = ? AND seller_role = ? AND seller_id = ?", [
    status,
    quote_amount,
    lead_id,
    seller.role,
    seller.id,
  ]);
  if (status !== lead.status) {
    await exec("INSERT INTO seller_lead_messages (lead_id, sender, body) VALUES (?, 'system', ?)", [lead_id, `Marked as ${status}${quote_amount ? ` · quote ₹${quote_amount.toLocaleString("en-IN")}` : ""}`]);
  }
  done();
  return ok(status === "won" ? "Deal won — well done!" : "Lead updated");
}

const NewLeadInput = z.object({
  buyer_name: z.string().trim().min(2, "Add the buyer's name.").max(120),
  buyer_phone: z
    .string()
    .trim()
    .default("")
    .transform((v) => v.replace(/[^\d+]/g, ""))
    .refine((v) => v === "" || /^\+?\d{10,13}$/.test(v), "Phone numbers have 10 digits."),
  buyer_email: z.union([z.literal(""), z.string().trim().email("That email doesn't look right.")]).default(""),
  product_id: z.coerce.number().int().min(0).default(0),
  requirement: z.string().trim().max(2000).default(""),
  quantity: z.string().trim().max(60).default(""),
  city: z.string().trim().max(80).default(""),
  source: z.enum(["marketplace", "ad", "storefront", "referral", "whatsapp", "manual"]).default("manual"),
});

export async function addLeadAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = NewLeadInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the lead details.");
  const v = parsed.data;
  if (!v.buyer_phone && !v.buyer_email) return fail("Add a phone number or email so you can follow up.");
  if (v.product_id && !(await ownsProduct(seller, v.product_id))) return fail("Pick one of your products.");
  const { insertId } = await exec(
    `INSERT INTO seller_leads (seller_role, seller_id, product_id, buyer_name, buyer_phone, buyer_email, requirement, quantity, city, source, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')`,
    [seller.role, seller.id, v.product_id || null, v.buyer_name, v.buyer_phone || null, v.buyer_email || null, v.requirement || null, v.quantity || null, v.city || null, v.source],
  );
  done();
  return ok("Lead added — reply while it's warm", insertId);
}

const QuoteInput = z.object({
  request_id: z.coerce.number().int().positive(),
  product_id: z.coerce.number().int().min(0).default(0),
  quote_amount: z.coerce.number().min(1, "Enter your total quote in rupees.").max(1e10),
  message: z.string().trim().min(10, "Tell the buyer why you're the right supplier (10+ characters).").max(2000),
});

/** Lead Finder: quote on an open buyer requirement → becomes a lead in your inbox. */
export async function sendQuoteAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = QuoteInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your quote.");
  const v = parsed.data;
  const req = await one<{ id: number; title: string; description: string | null; quantity: string | null; city: string | null; buyer_label: string }>(
    "SELECT id, title, description, quantity, city, buyer_label FROM buyer_requests WHERE id = ? AND status = 'open' AND (expires_at IS NULL OR expires_at >= CURDATE())",
    [v.request_id],
  );
  if (!req) return fail("This requirement has closed.");
  if (v.product_id && !(await ownsProduct(seller, v.product_id))) return fail("Pick one of your products.");
  const exists = await one("SELECT id FROM seller_leads WHERE seller_role = ? AND seller_id = ? AND buyer_request_id = ?", [seller.role, seller.id, req.id]);
  if (exists) return fail("You've already quoted on this — follow up from your inbox.");

  const { insertId } = await exec(
    `INSERT INTO seller_leads (seller_role, seller_id, product_id, buyer_request_id, buyer_name, requirement, quantity, city, source, status, quote_amount, last_message_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'lead_finder', 'quoted', ?, NOW())`,
    [seller.role, seller.id, v.product_id || null, req.id, req.buyer_label, `${req.title}${req.description ? ` — ${req.description}` : ""}`, req.quantity, req.city, v.quote_amount],
  );
  await exec("INSERT INTO seller_lead_messages (lead_id, sender, body) VALUES (?, 'seller', ?), (?, 'system', ?)", [
    insertId,
    `Quote: ₹${v.quote_amount.toLocaleString("en-IN")}\n\n${v.message}`,
    insertId,
    "Sky Brand has shared your quote with the buyer. You'll see their reply here and get a notification.",
  ]);
  await notifySeller(seller, "lead", `Quote sent: ${req.title}`, `₹${v.quote_amount.toLocaleString("en-IN")} to ${req.buyer_label}`, `/seller/leads?lead=${insertId}`);
  done();
  // The quoted card swaps to "Quoted ✓" on revalidate, so go straight to the new conversation.
  redirect(`/seller/leads?lead=${insertId}`);
}

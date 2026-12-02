"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { getSeller } from "../identity";
import { fail, ok, type ActionResult } from "../result";
import { notifySeller } from "../ads/products";
import { CA_SERVICES, DOC_TYPES, financialYear, type DocType } from "./queries";

const done = () => revalidatePath("/seller", "layout");

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const UDYAM = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
const FSSAI = /^\d{14}$/;
const IEC = /^[A-Z0-9]{10}$/;

function checkNumber(type: DocType, n: string): string | null {
  if (!n) return null;
  if (type === "gstin" && !GSTIN.test(n)) return "That GSTIN doesn't look right — 15 characters like 27AABCH1234M1Z5.";
  if (type === "pan" && !PAN.test(n)) return "PAN should be 10 characters like ABCDE1234F.";
  if (type === "msme" && !UDYAM.test(n)) return "Udyam numbers look like UDYAM-MH-26-0012345.";
  if (type === "fssai" && !FSSAI.test(n)) return "FSSAI licence numbers have 14 digits.";
  if (type === "iec" && !IEC.test(n)) return "IEC has 10 characters.";
  return null;
}

const DocInput = z.object({
  doc_type: z.enum(DOC_TYPES.map((d) => d.value) as [DocType, ...DocType[]]),
  doc_number: z
    .string()
    .trim()
    .max(60)
    .default("")
    .transform((v) => v.toUpperCase().replace(/\s/g, "")),
  issued_on: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(""),
  expires_on: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(""),
  notes: z.string().trim().max(500).default(""),
});

export async function uploadDocumentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = DocInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the document details.");
  const v = parsed.data;
  const bad = checkNumber(v.doc_type, v.doc_number);
  if (bad) return fail(bad);
  if (v.issued_on && v.expires_on && v.expires_on <= v.issued_on) return fail("The expiry date must be after the issue date.");
  let file: string | null = null;
  try {
    file = await saveUpload(fd.get("file") as File | null, `seller/documents/${seller.role}-${seller.id}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "The file couldn't be uploaded.");
  }
  if (!file && !v.doc_number) return fail("Upload the certificate or enter its number.");

  await exec(
    `INSERT INTO seller_documents (seller_role, seller_id, doc_type, doc_number, file_path, issued_on, expires_on, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'uploaded', ?)`,
    [seller.role, seller.id, v.doc_type, v.doc_number || null, file, v.issued_on || null, v.expires_on || null, v.notes || null],
  );
  // Retail sellers also keep the GSTIN on their legacy profile so the PHP panel sees it.
  if (v.doc_type === "gstin" && v.doc_number && seller.role === "retailer") {
    await exec("UPDATE b_vendor_list SET gst_number = ? WHERE id = ?", [v.doc_number, seller.id]);
  }
  const label = DOC_TYPES.find((d) => d.value === v.doc_type)?.label ?? "Document";
  await notifySeller(seller, "compliance", `${label} added`, "Our team verifies documents within one working day.", "/seller/compliance");
  done();
  return ok(`${label} saved — we'll verify it within a day`);
}

export async function deleteDocumentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const id = Number(fd.get("id"));
  const r = await exec("DELETE FROM seller_documents WHERE id = ? AND seller_role = ? AND seller_id = ? AND status <> 'verified'", [id, seller.role, seller.id]);
  if (!r.affectedRows) return fail("Verified documents can't be removed — upload a newer one instead.");
  done();
  return ok("Document removed");
}

export async function saveGstinAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const gstin = String(fd.get("gstin") ?? "").toUpperCase().replace(/\s/g, "");
  if (!GSTIN.test(gstin)) return fail("That GSTIN doesn't look right — 15 characters like 27AABCH1234M1Z5.");
  const same = await one("SELECT id FROM seller_documents WHERE seller_role = ? AND seller_id = ? AND doc_type = 'gstin' AND doc_number = ?", [seller.role, seller.id, gstin]);
  if (!same) {
    await exec("INSERT INTO seller_documents (seller_role, seller_id, doc_type, doc_number, status) VALUES (?, ?, 'gstin', ?, 'uploaded')", [seller.role, seller.id, gstin]);
  }
  if (seller.role === "retailer") await exec("UPDATE b_vendor_list SET gst_number = ? WHERE id = ?", [gstin, seller.id]);
  done();
  return ok("GSTIN saved — it will appear on your invoices");
}

const CaInput = z.object({
  service: z.enum(CA_SERVICES.map((s) => s.value) as [string, ...string[]]),
  contact_phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[^\d+]/g, ""))
    .refine((v) => /^\+?\d{10,13}$/.test(v), "Enter a 10-digit phone number so the CA can call you."),
  business_name: z.string().trim().max(200).default(""),
  preferred_time: z.string().trim().max(60).default(""),
  notes: z.string().trim().max(1000).default(""),
});

export async function caRequestAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = CaInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the request.");
  const v = parsed.data;
  const open = await one(
    "SELECT id FROM ca_requests WHERE seller_role = ? AND seller_id = ? AND service = ? AND status IN ('requested','assigned','in_progress')",
    [seller.role, seller.id, v.service],
  );
  if (open) return fail("You already have this request open — a CA will call you shortly.");
  await exec(
    "INSERT INTO ca_requests (seller_role, seller_id, service, business_name, contact_phone, preferred_time, notes) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [seller.role, seller.id, v.service, v.business_name || seller.shop || null, v.contact_phone, v.preferred_time || null, v.notes || null],
  );
  const label = CA_SERVICES.find((s) => s.value === v.service)?.label ?? "Your request";
  await notifySeller(seller, "compliance", `${label}: a CA will call you`, `We'll call ${v.contact_phone} within one working day${v.preferred_time ? ` (${v.preferred_time})` : ""}.`, "/seller/compliance#ca");
  done();
  return ok("Request sent — a CA will call you within one working day");
}

const TurnoverInput = z.object({
  amount: z.coerce.number().min(1, "Enter the sales amount in rupees.").max(1e11),
  entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  channel: z.string().trim().min(2).max(80).default("Offline / counter"),
  note: z.string().trim().max(255).default(""),
});

export async function addTurnoverAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = TurnoverInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the amount.");
  const v = parsed.data;
  const fy = financialYear();
  if (v.entry_date < fy.start || v.entry_date >= fy.end) return fail(`Pick a date in ${fy.label}.`);
  if (v.entry_date > new Date().toISOString().slice(0, 10)) return fail("Sales can't be in the future.");
  await exec("INSERT INTO seller_turnover_entries (seller_role, seller_id, entry_date, amount, channel, note) VALUES (?, ?, ?, ?, ?, ?)", [
    seller.role,
    seller.id,
    v.entry_date,
    v.amount,
    v.channel,
    v.note || null,
  ]);
  done();
  return ok("Sales added to your turnover");
}

export async function deleteTurnoverAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const r = await exec("DELETE FROM seller_turnover_entries WHERE id = ? AND seller_role = ? AND seller_id = ?", [Number(fd.get("id")), seller.role, seller.id]);
  if (!r.affectedRows) return fail("Entry not found.");
  done();
  return ok("Entry removed");
}

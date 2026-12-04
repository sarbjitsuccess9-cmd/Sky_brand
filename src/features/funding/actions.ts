"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { field } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { encryptSensitive, maskAadhaar, maskPan } from "./crypto";
import { getFundingMember, logEvent, notifyMember } from "./core";
import { FUNDING_PATH, type FundingActionResult } from "./types";

// Member-side actions (the same for every panel). The member is ALWAYS taken from the session; ids from the form are re-checked against it.
// Aadhaar / PAN are validated, masked and encrypted here and never sent back to the browser.

const ok = (message: string): FundingActionResult => ({ ok: true, message, at: Date.now() });
const fail = (error: string): FundingActionResult => ({ ok: false, error, at: Date.now() });

const money = z.coerce.number().finite();
const Apply = z.object({
  purpose: z.string().trim().min(2, "Tell us what the money is for.").max(200),
  product_id: z.coerce.number().int().positive().optional().catch(undefined),
  amount: money.min(10_000, "The smallest loan we arrange is ₹10,000.").max(100_000_000, "Please enter an amount up to ₹10 crore."),
  tenure: z.coerce.number().int().min(3, "Choose 3 months or more.").max(120, "Choose up to 120 months."),
  business_name: z.string().trim().min(2, "Enter your business or shop name.").max(200),
  business_type: z.string().trim().min(2, "Choose your business type.").max(80),
  years: z.coerce.number().min(0).max(100),
  city: z.string().trim().min(2, "Enter your city.").max(100),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number."),
  email: z.string().trim().email("Enter a valid email address.").max(190),
  aadhaar: z.string().regex(/^\d{12}$/, "Aadhaar must be exactly 12 digits."),
  pan: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "PAN looks like ABCDE1234F."),
});

function refCode() {
  return `LN-${randomBytes(4).toString("hex").toUpperCase().slice(0, 7)}`;
}

export async function submitApplicationAction(_prev: FundingActionResult, fd: FormData): Promise<FundingActionResult> {
  const m = await getFundingMember();
  const purposeRaw = field(fd, "purpose") === "Other" ? field(fd, "purpose_other") || "Other" : field(fd, "purpose");
  const v = Apply.safeParse({
    purpose: purposeRaw,
    product_id: field(fd, "product_id") || undefined,
    amount: field(fd, "amount").replace(/[,\s₹]/g, ""),
    tenure: field(fd, "tenure"),
    business_name: field(fd, "business_name"),
    business_type: field(fd, "business_type"),
    years: field(fd, "years") || "0",
    city: field(fd, "city"),
    phone: field(fd, "phone").replace(/\D/g, "").slice(-10),
    email: field(fd, "email"),
    aadhaar: field(fd, "aadhaar").replace(/\s|-/g, ""),
    pan: field(fd, "pan").toUpperCase().replace(/\s/g, ""),
  });
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Please check the form.");
  if (field(fd, "consent") !== "on") return fail("Please tick the consent box so we can review your application.");

  // Last six months of turnover: either a bank statement or six monthly figures.
  const months: { month: string; amount: number }[] = [];
  for (let i = 1; i <= 6; i++) {
    const raw = field(fd, `turnover_${i}`).replace(/[,\s₹]/g, "");
    const label = field(fd, `turnover_label_${i}`).slice(0, 20);
    if (raw !== "" && Number.isFinite(Number(raw)) && Number(raw) >= 0) months.push({ month: label || `M-${i}`, amount: Number(raw) });
  }
  const statement = fd.get("bank_statement");
  const hasStatement = statement instanceof File && statement.size > 0;
  if (!hasStatement && months.length < 6) return fail("Upload your last 6 months' bank statement, or enter your turnover for all 6 months.");

  // One open application at a time, and a 15-day wait after a rejection.
  const open = await one("SELECT id FROM sky_loan_applications WHERE member_role = ? AND member_id = ? AND is_open = 1", [m.role, m.id]);
  if (open) return fail("You already have an application in progress. Track it on this page.");
  const block = await one<{ d: string }>(
    "SELECT DATE_FORMAT(MAX(reapply_after), '%Y-%m-%d') AS d FROM sky_loan_applications WHERE member_role = ? AND member_id = ? AND reapply_after > CURDATE()",
    [m.role, m.id],
  );
  if (block?.d) return fail(`You can apply again on ${formatDate(block.d)}.`);

  let statementUrl: string | null = null;
  let itrUrl: string | null = null;
  try {
    statementUrl = await saveUpload(statement instanceof File ? statement : null, "funding");
    const itr = fd.get("itr");
    itrUrl = await saveUpload(itr instanceof File ? itr : null, "funding");
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "We couldn't save your file. Please try again.");
  }

  const d = v.data;
  let ref = refCode();
  try {
    const appId = await transaction(async (c) => {
      const x = (sql: string, params: unknown[]) => exec(sql, params, c);
      const r = await x(
        `INSERT INTO sky_loan_applications
           (ref, member_role, member_id, member_name, business_name, business_type, years_in_business, city, product_id, purpose, amount_requested, tenure_months,
            turnover_json, contact_phone, contact_email, aadhaar_masked, aadhaar_last4, aadhaar_enc, pan_masked, pan_last4, pan_enc, consent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM sky_loan_products WHERE id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          ref, m.role, m.id, m.name.slice(0, 160), d.business_name, d.business_type, d.years, d.city, d.product_id ?? 0, d.purpose, d.amount, d.tenure,
          months.length ? JSON.stringify(months) : null, d.phone, d.email, maskAadhaar(d.aadhaar), d.aadhaar.slice(-4), encryptSensitive(d.aadhaar),
          maskPan(d.pan), d.pan.slice(-4), encryptSensitive(d.pan),
        ],
      );
      const id = r.insertId;
      if (statementUrl) await x("INSERT INTO sky_loan_documents (application_id, source, title, file_url, status, uploaded_at) VALUES (?, 'application', ?, ?, 'uploaded', NOW())", [id, "Bank statement (last 6 months)", statementUrl]);
      if (itrUrl) await x("INSERT INTO sky_loan_documents (application_id, source, title, file_url, status, uploaded_at) VALUES (?, 'application', ?, ?, 'uploaded', NOW())", [id, "Income tax return (ITR)", itrUrl]);
      await x("INSERT INTO sky_loan_leads (application_id) VALUES (?)", [id]);
      await x("INSERT INTO sky_loan_messages (application_id, sender, sender_name, body, member_read_at) VALUES (?, 'system', 'Sky Funding desk', ?, NOW())", [
        id,
        `Thanks ${m.name.split(" ")[0]}! Your application ${ref} is in. A Sky agent will call you on ${d.phone} within 1 working day to understand your business and check eligibility.`,
      ]);
      return id;
    });
    await logEvent(appId, "member", m.name, "submitted", `Applied for ₹${d.amount.toLocaleString("en-IN")} over ${d.tenure} months`);
    await notifyMember(m.role, m.id, "Funding: loan application received", `Reference ${ref}. A Sky agent will call you soon.`);
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return fail("You already have an application in progress.");
    console.error("[funding] submit", e);
    return fail("Something went wrong while saving. Please try again.");
  }
  revalidatePath(FUNDING_PATH[m.role]);
  return ok("Application submitted — an agent will call you soon");
}

/** Upload a file against a document request made by the agent / lender. */
export async function uploadRequestedDocAction(_prev: FundingActionResult, fd: FormData): Promise<FundingActionResult> {
  const m = await getFundingMember();
  const docId = Number(field(fd, "doc_id"));
  const doc = await one<{ id: number; application_id: number; title: string; status: string }>(
    `SELECT d.id, d.application_id, d.title, d.status FROM sky_loan_documents d JOIN sky_loan_applications a ON a.id = d.application_id
     WHERE d.id = ? AND a.member_role = ? AND a.member_id = ?`,
    [docId, m.role, m.id],
  );
  if (!doc || !["requested", "rejected"].includes(doc.status)) return fail("That document request is not open.");
  let url: string | null;
  try {
    const f = fd.get("file");
    url = await saveUpload(f instanceof File ? f : null, "funding");
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "We couldn't save your file. Please try again.");
  }
  if (!url) return fail("Choose a file to upload (PDF or photo, up to 10 MB).");
  await exec("UPDATE sky_loan_documents SET file_url = ?, status = 'uploaded', uploaded_at = NOW(), review_note = NULL WHERE id = ?", [url, doc.id]);
  await logEvent(doc.application_id, "member", m.name, "document_uploaded", doc.title);
  const left = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_loan_documents WHERE application_id = ? AND status IN ('requested','rejected')", [doc.application_id]);
  if (!Number(left?.n ?? 0)) {
    await exec("UPDATE sky_loan_applications SET status = 'documents_received' WHERE id = ? AND status = 'documents_requested'", [doc.application_id]);
    await logEvent(doc.application_id, "system", null, "documents_received", "All requested documents are in");
  }
  revalidatePath(FUNDING_PATH[m.role]);
  return ok("Uploaded — thank you");
}

export async function sendLoanMessageAction(_prev: FundingActionResult, fd: FormData): Promise<FundingActionResult> {
  const m = await getFundingMember();
  const body = field(fd, "body").slice(0, 2000);
  if (!body) return fail("Write a message first.");
  const app = await one<{ id: number }>("SELECT id FROM sky_loan_applications WHERE id = ? AND member_role = ? AND member_id = ?", [Number(field(fd, "application_id")), m.role, m.id]);
  if (!app) return fail("Application not found.");
  await exec("INSERT INTO sky_loan_messages (application_id, sender, sender_name, body, member_read_at) VALUES (?, 'member', ?, ?, NOW())", [app.id, m.name.slice(0, 120), body]);
  revalidatePath(FUNDING_PATH[m.role]);
  return ok("Message sent");
}

/** Called when the member opens the message box: clears the unread badge. */
export async function markLoanMessagesReadAction(): Promise<void> {
  const m = await getFundingMember();
  await exec(
    `UPDATE sky_loan_messages msg JOIN sky_loan_applications a ON a.id = msg.application_id
     SET msg.member_read_at = NOW() WHERE a.member_role = ? AND a.member_id = ? AND msg.sender <> 'member' AND msg.member_read_at IS NULL`,
    [m.role, m.id],
  );
  revalidatePath(FUNDING_PATH[m.role]);
}

/** Member withdraws an open application (no waiting period). */
export async function withdrawApplicationAction(fd: FormData): Promise<void> {
  const m = await getFundingMember();
  const id = Number(field(fd, "application_id"));
  const r = await exec("UPDATE sky_loan_applications SET status = 'closed', is_open = NULL, decided_at = NOW() WHERE id = ? AND member_role = ? AND member_id = ? AND is_open = 1", [id, m.role, m.id]);
  if (r.affectedRows) await logEvent(id, "member", m.name, "withdrawn", "Application withdrawn by the member");
  revalidatePath(FUNDING_PATH[m.role]);
}

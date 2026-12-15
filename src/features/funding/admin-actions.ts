"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { saveUpload, UploadError } from "@/lib/storage";
import { field } from "@/lib/utils";
import { formatINR, slugify } from "@/lib/format";
import type { ActionResult } from "@/features/admin/types";
import { logEvent, notifyMember } from "./core";
import { BLOCKING, ELIGIBILITY, FUNDING_PATH, REAPPLY_DAYS, STATUSES, STATUS_LABEL, TERMINAL, type FundingRole, type LoanStatus } from "./types";

// Lender desk actions (Sky staff only). Every action re-checks the admin session.

const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const DESK = "/admin/lender-desk";

type AppRow = { id: number; member_role: FundingRole; member_id: number; member_name: string; status: LoanStatus; eligibility: string; lender_id: number | null; amount_allotted: number | null; assigned_staff_id: number | null; assigned_agent: string | null; ref: string };
const loadApp = (id: number) =>
  one<AppRow>("SELECT id, member_role, member_id, member_name, status, eligibility, lender_id, amount_allotted, assigned_staff_id, assigned_agent, ref FROM sky_loan_applications WHERE id = ?", [id]);

const MEMBER_TEXT: Partial<Record<LoanStatus, (a: { lender?: string; amount?: string }) => string>> = {
  agent_call: () => "A Sky agent is about to call you to understand your business.",
  eligibility_review: () => "We are checking your eligibility.",
  eligible: () => "Good news — you look eligible. Next we may ask for a few documents.",
  documents_requested: () => "We need a few documents from you. Open Funding & loans to upload them.",
  documents_received: () => "Thanks, we have your documents and are reviewing them.",
  approved: (x) => `${x.amount} allotted by ${x.lender}. Open Funding & loans for the next steps.`,
  disbursed: (x) => `${x.amount} from ${x.lender} has been disbursed.`,
};

/** Move an application through the pipeline, tag it, assign agent / lender and record the decision. */
export async function updateApplicationAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const staff = await requirePermission("funding", "edit");
  const id = Number(field(fd, "id"));
  const a = await loadApp(id);
  if (!a) return res(false, "Application not found.");
  const status = field(fd, "status") as LoanStatus;
  if (!STATUSES.includes(status)) return res(false, "Choose a valid stage.");
  const elig = ELIGIBILITY.includes(field(fd, "eligibility") as never) ? field(fd, "eligibility") : a.eligibility;
  const lenderId = Number(field(fd, "lender_id")) || null;
  const amountRaw = field(fd, "amount_allotted").replace(/[,\s₹]/g, "");
  const amount = amountRaw ? Number(amountRaw) : null;
  if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return res(false, "Enter the allotted amount as a number.");
  const note = field(fd, "decision_note").slice(0, 1000) || null;
  const agentId = Number(field(fd, "assigned_staff_id")) || null;

  if ((status === "approved" || status === "disbursed") && (!lenderId || !amount)) return res(false, "Pick the lender and the allotted amount before approving.");
  if (lenderId && !(await one("SELECT id FROM sky_lenders WHERE id = ?", [lenderId]))) return res(false, "That lender no longer exists.");
  let agentName = a.assigned_agent;
  if (agentId) {
    const u = await one<{ n: string }>("SELECT TRIM(CONCAT(COALESCE(firstname,''),' ',COALESCE(lastname,''))) AS n FROM users WHERE id = ?", [agentId]);
    agentName = u?.n || a.assigned_agent;
  } else if (field(fd, "assigned_staff_id") === "") agentName = null;

  const terminal = TERMINAL.includes(status);
  const walkAway = status === "closed" && field(fd, "didnt_work_out") === "on";
  const blocks = BLOCKING.includes(status) || walkAway;
  let nextStatus = status;
  if (status === a.status && agentId && agentId !== a.assigned_staff_id && a.status === "submitted") nextStatus = "agent_call";
  const eligNext = status === "eligible" && elig === "untagged" ? "eligible" : status === "not_eligible" ? "not_eligible" : elig;

  try {
    await exec(
      `UPDATE sky_loan_applications SET status = ?, eligibility = ?, is_open = ?, assigned_staff_id = ?, assigned_agent = ?, lender_id = ?, amount_allotted = ?, decision_note = ?,
         decided_at = ${terminal || nextStatus === "approved" ? "COALESCE(decided_at, NOW())" : "NULL"},
         reapply_after = ${blocks ? `DATE_ADD(CURDATE(), INTERVAL ${REAPPLY_DAYS} DAY)` : "NULL"} WHERE id = ?`,
      [nextStatus, eligNext, TERMINAL.includes(nextStatus) ? null : 1, agentId ?? (field(fd, "assigned_staff_id") === "" ? null : a.assigned_staff_id), agentName, lenderId, amount, note, id],
    );
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return res(false, "This member already has another open application, so this one can't be reopened.");
    throw e;
  }
  await exec("UPDATE sky_loan_leads SET eligibility = ? WHERE application_id = ?", [eligNext, id]);

  const by = staff.name || "Sky staff";
  if (nextStatus !== a.status) {
    await logEvent(id, "staff", by, "status", `${STATUS_LABEL[a.status]} → ${STATUS_LABEL[nextStatus]}${blocks ? `. Can reapply after ${REAPPLY_DAYS} days` : ""}`);
    const lender = lenderId ? (await one<{ name: string }>("SELECT name FROM sky_lenders WHERE id = ?", [lenderId]))?.name : undefined;
    const txt = MEMBER_TEXT[nextStatus]?.({ lender, amount: amount ? formatINR(amount) : undefined });
    if (txt) {
      await notifyMember(a.member_role, a.member_id, `Funding update: ${STATUS_LABEL[nextStatus]}`, txt);
      await exec("INSERT INTO sky_loan_messages (application_id, sender, sender_name, body) VALUES (?, 'system', 'Sky Funding desk', ?)", [id, txt]);
    } else if (blocks || nextStatus === "closed") {
      const msg = `${nextStatus === "rejected" ? "We couldn't approve this application." : "This application didn't work out this time."}${note ? ` ${note}` : ""}${blocks ? ` You can apply again after ${REAPPLY_DAYS} days.` : ""}`;
      await notifyMember(a.member_role, a.member_id, `Funding update: ${STATUS_LABEL[nextStatus]}`, msg);
      await exec("INSERT INTO sky_loan_messages (application_id, sender, sender_name, body) VALUES (?, 'system', 'Sky Funding desk', ?)", [id, msg]);
    }
  }
  if (eligNext !== a.eligibility) await logEvent(id, "staff", by, "eligibility", `Tagged ${eligNext.replace("_", " ")}`, false);
  if (agentName !== a.assigned_agent) await logEvent(id, "staff", by, "agent", agentName ? `Assigned to ${agentName}` : "Agent removed", false);
  if (lenderId !== a.lender_id || amount !== a.amount_allotted) await logEvent(id, "staff", by, "lender", `Lender / amount updated${amount ? ` · ${formatINR(amount)} allotted` : ""}`, false);
  revalidatePath(DESK);
  revalidatePath(FUNDING_PATH[a.member_role]);
  return res(true, "Application updated.");
}

export async function requestDocumentAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const staff = await requirePermission("funding", "edit");
  const a = await loadApp(Number(field(fd, "id")));
  if (!a) return res(false, "Application not found.");
  const title = z.string().trim().min(3).max(200).safeParse(field(fd, "title"));
  if (!title.success) return res(false, "Say which document you need (3+ characters).");
  if (TERMINAL.includes(a.status)) return res(false, "This application is finished. Reopen it first.");
  const note = field(fd, "note").slice(0, 500) || null;
  const by = staff.name || "Sky staff";
  await exec("INSERT INTO sky_loan_documents (application_id, source, title, note, requested_by) VALUES (?, 'request', ?, ?, ?)", [a.id, title.data, note, by]);
  await exec("UPDATE sky_loan_applications SET status = 'documents_requested' WHERE id = ? AND status IN ('submitted','agent_call','eligibility_review','eligible','documents_received')", [a.id]);
  await logEvent(a.id, "staff", by, "document_requested", title.data);
  const msg = `Please upload: ${title.data}.${note ? ` ${note}` : ""}`;
  await exec("INSERT INTO sky_loan_messages (application_id, sender, sender_name, body, staff_read_at) VALUES (?, 'agent', ?, ?, NOW())", [a.id, by, msg]);
  await notifyMember(a.member_role, a.member_id, "Funding: a document is needed", msg);
  revalidatePath(DESK);
  revalidatePath(FUNDING_PATH[a.member_role]);
  return res(true, "Document requested — the member has been notified.");
}

export async function reviewDocumentAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const staff = await requirePermission("funding", "edit");
  const doc = await one<{ id: number; application_id: number; title: string }>("SELECT id, application_id, title FROM sky_loan_documents WHERE id = ?", [Number(field(fd, "doc_id"))]);
  const a = doc ? await loadApp(doc.application_id) : null;
  if (!doc || !a) return res(false, "Document not found.");
  const decision = field(fd, "decision") === "rejected" ? "rejected" : "accepted";
  const note = field(fd, "review_note").slice(0, 500) || null;
  await exec("UPDATE sky_loan_documents SET status = ?, review_note = ? WHERE id = ?", [decision, note, doc.id]);
  await logEvent(a.id, "staff", staff.name, `document_${decision}`, doc.title);
  if (decision === "rejected") {
    await exec("UPDATE sky_loan_applications SET status = 'documents_requested' WHERE id = ? AND status = 'documents_received'", [a.id]);
    const msg = `Please upload "${doc.title}" again.${note ? ` ${note}` : ""}`;
    await exec("INSERT INTO sky_loan_messages (application_id, sender, sender_name, body, staff_read_at) VALUES (?, 'agent', ?, ?, NOW())", [a.id, staff.name || "Sky staff", msg]);
    await notifyMember(a.member_role, a.member_id, "Funding: please re-upload a document", msg);
  }
  revalidatePath(DESK);
  revalidatePath(FUNDING_PATH[a.member_role]);
  return res(true, decision === "accepted" ? "Document accepted." : "Sent back to the member.");
}

export async function replyLoanMessageAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const staff = await requirePermission("funding", "edit");
  const a = await loadApp(Number(field(fd, "id")));
  const body = field(fd, "body").slice(0, 2000);
  if (!a) return res(false, "Application not found.");
  if (!body) return res(false, "Write a reply first.");
  const as = field(fd, "as") === "lender" ? "lender" : "agent";
  await exec("INSERT INTO sky_loan_messages (application_id, sender, sender_name, body, staff_read_at) VALUES (?, ?, ?, ?, NOW())", [a.id, as, staff.name || "Sky staff", body]);
  await exec("UPDATE sky_loan_messages SET staff_read_at = NOW() WHERE application_id = ? AND sender = 'member' AND staff_read_at IS NULL", [a.id]);
  await notifyMember(a.member_role, a.member_id, "Funding: new message from your agent", body.slice(0, 160));
  revalidatePath(DESK);
  revalidatePath(FUNDING_PATH[a.member_role]);
  return res(true, "Reply sent.");
}

export async function markDeskReadAction(id: number): Promise<void> {
  await requirePermission("funding", "edit");
  await exec("UPDATE sky_loan_messages SET staff_read_at = NOW() WHERE application_id = ? AND sender = 'member' AND staff_read_at IS NULL", [id]);
}

export async function shareLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("funding", "edit");
  const appId = Number(field(fd, "application_id"));
  const lender = Number(field(fd, "lender_id")) || null;
  await exec("UPDATE sky_loan_leads SET shared_lender_id = ?, shared_at = ? WHERE application_id = ?", [lender, lender ? new Date().toISOString().slice(0, 19).replace("T", " ") : null, appId]);
  revalidatePath(DESK);
  return res(true, lender ? "Lead shared with the lender." : "Lead un-shared.");
}

// ── Lender partners and loan products ───────────────────────────────────────────────────────────

const Lender = z.object({
  name: z.string().trim().min(2, "Enter the lender's name.").max(160),
  contact_name: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().max(190).email("Enter a valid email.").or(z.literal("")).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
});

export async function saveLenderAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("funding", "edit");
  const v = Lender.safeParse({ name: field(fd, "name"), contact_name: field(fd, "contact_name"), phone: field(fd, "phone"), email: field(fd, "email"), notes: field(fd, "notes") });
  if (!v.success) return res(false, v.error.issues[0]?.message ?? "Check the lender details.");
  const id = Number(field(fd, "id")) || 0;
  let logo: string | null = null;
  try {
    const f = fd.get("logo");
    logo = await saveUpload(f instanceof File ? f : null, "funding/lenders");
  } catch (e) {
    return res(false, e instanceof UploadError ? e.message : "Couldn't save the logo.");
  }
  const d = v.data;
  const active = field(fd, "is_active") === "off" ? 0 : 1;
  try {
    if (id) {
      await exec("UPDATE sky_lenders SET name = ?, contact_name = ?, phone = ?, email = ?, notes = ?, is_active = ?, logo = COALESCE(?, logo) WHERE id = ?", [d.name, d.contact_name || null, d.phone || null, d.email || null, d.notes || null, active, logo, id]);
    } else {
      await exec("INSERT INTO sky_lenders (name, contact_name, phone, email, notes, logo) VALUES (?, ?, ?, ?, ?, ?)", [d.name, d.contact_name || null, d.phone || null, d.email || null, d.notes || null, logo]);
    }
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return res(false, "A lender with that name already exists.");
    throw e;
  }
  revalidatePath(DESK);
  return res(true, id ? "Lender saved." : "Lender added.");
}

export async function deleteLenderAction(fd: FormData): Promise<void> {
  await requirePermission("funding", "edit");
  const id = Number(field(fd, "id"));
  const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_loan_applications WHERE lender_id = ?", [id]);
  if (Number(used?.n ?? 0) > 0) await exec("UPDATE sky_lenders SET is_active = 0 WHERE id = ?", [id]);
  else await exec("DELETE FROM sky_lenders WHERE id = ?", [id]);
  revalidatePath(DESK);
}

const Product = z.object({
  title: z.string().trim().min(2, "Give the product a name.").max(120),
  blurb: z.string().trim().min(5, "Add a one-line description.").max(400),
  min_amount: z.coerce.number().int().min(0),
  max_amount: z.coerce.number().int().min(0),
  min_tenure: z.coerce.number().int().min(1).max(120),
  max_tenure: z.coerce.number().int().min(1).max(120),
  indicative_rate: z.string().trim().max(60).optional().default(""),
  badge: z.string().trim().max(40).optional().default(""),
  sort_order: z.coerce.number().int().min(0).max(999).catch(100),
});

export async function saveProductAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("funding", "edit");
  const raw = Object.fromEntries(["title", "blurb", "min_amount", "max_amount", "min_tenure", "max_tenure", "indicative_rate", "badge", "sort_order"].map((k) => [k, field(fd, k)]));
  const v = Product.safeParse(raw);
  if (!v.success) return res(false, v.error.issues[0]?.message ?? "Check the product details.");
  const d = v.data;
  if (d.max_amount < d.min_amount) return res(false, "The maximum amount must be at least the minimum.");
  if (d.max_tenure < d.min_tenure) return res(false, "The longest tenure must be at least the shortest.");
  const id = Number(field(fd, "id")) || 0;
  const active = field(fd, "is_active") === "on" ? 1 : 0;
  if (id) {
    await exec(
      "UPDATE sky_loan_products SET title = ?, blurb = ?, min_amount = ?, max_amount = ?, min_tenure = ?, max_tenure = ?, indicative_rate = ?, badge = ?, sort_order = ?, is_active = ? WHERE id = ?",
      [d.title, d.blurb, d.min_amount, d.max_amount, d.min_tenure, d.max_tenure, d.indicative_rate || null, d.badge || null, d.sort_order, active, id],
    );
  } else {
    const slug = `${slugify(d.title) || "loan"}-${Date.now().toString(36).slice(-3)}`;
    await exec(
      "INSERT INTO sky_loan_products (slug, title, blurb, min_amount, max_amount, min_tenure, max_tenure, indicative_rate, badge, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
      [slug, d.title, d.blurb, d.min_amount, d.max_amount, d.min_tenure, d.max_tenure, d.indicative_rate || null, d.badge || null, d.sort_order],
    );
  }
  revalidatePath(DESK);
  for (const p of new Set(Object.values(FUNDING_PATH))) revalidatePath(p);
  return res(true, id ? "Product saved." : "Product added.");
}

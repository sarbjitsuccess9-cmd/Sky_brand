"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { forwardSellerNotification } from "@/features/notifications/seller";
import type { ActionResult } from "../types";
import { requirePermission } from "@/features/admin/access";

const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });

async function notifySeller(role: string, id: number, title: string, body: string | null, link: string) {
  await forwardSellerNotification({ role, id }, { kind: "compliance", title, body, link });
}

const CaInput = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["requested", "assigned", "in_progress", "done", "cancelled"]),
  assigned_to: z.string().trim().max(120).optional().default(""),
});

export async function updateCaRequest(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("sellers", "edit");
  const v = CaInput.safeParse({ id: fd.get("id"), status: fd.get("status"), assigned_to: fd.get("assigned_to") ?? "" });
  if (!v.success) return res(false, "Check the status and CA name.");
  const row = await one<{ seller_role: string; seller_id: number }>("SELECT seller_role, seller_id FROM ca_requests WHERE id = ?", [v.data.id]);
  if (!row) return res(false, "Request not found.");
  await exec("UPDATE ca_requests SET status = ?, assigned_to = ? WHERE id = ?", [v.data.status, v.data.assigned_to || null, v.data.id]);
  const who = v.data.assigned_to ? ` ${v.data.assigned_to} will call you.` : "";
  await notifySeller(row.seller_role, row.seller_id, `Your CA request is ${v.data.status.replace("_", " ")}`, who.trim() || null, "/seller/compliance");
  revalidatePath("/admin/seller-desk");
  return res(true, "CA request updated — the seller has been notified.");
}

const DocInput = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["verified", "rejected"]),
  notes: z.string().trim().max(500).optional().default(""),
});

export async function reviewSellerDocument(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("sellers", "edit");
  const v = DocInput.safeParse({ id: fd.get("id"), status: fd.get("status"), notes: fd.get("notes") ?? "" });
  if (!v.success) return res(false, "Choose verify or reject.");
  if (v.data.status === "rejected" && !v.data.notes) return res(false, "Tell the seller why it was rejected.");
  const row = await one<{ seller_role: string; seller_id: number; doc_type: string }>("SELECT seller_role, seller_id, doc_type FROM seller_documents WHERE id = ?", [v.data.id]);
  if (!row) return res(false, "Document not found.");
  await exec("UPDATE seller_documents SET status = ?, notes = ? WHERE id = ?", [v.data.status, v.data.notes || null, v.data.id]);
  const label = row.doc_type.replace(/_/g, " ").toUpperCase();
  await notifySeller(
    row.seller_role,
    row.seller_id,
    v.data.status === "verified" ? `${label} verified` : `${label} needs another look`,
    v.data.notes || null,
    "/seller/compliance",
  );
  revalidatePath("/admin/seller-desk");
  return res(true, `Document ${v.data.status}.`);
}

"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { PO_NEXT, SUPPLIER_KINDS, type POLine, type PurchaseOrder } from "./queries";

export async function saveSupplierAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(field(fd, "id")) || 0;
  const name = field(fd, "name");
  if (!name) return fail("Add the supplier's business name.");
  const kind = (SUPPLIER_KINDS as readonly string[]).includes(field(fd, "kind")) ? field(fd, "kind") : "supplier";
  const status = ["active", "onboarding", "paused"].includes(field(fd, "status")) ? field(fd, "status") : "active";
  const email = field(fd, "email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("That email address doesn't look right.");
  const ratingRaw = toNumber(field(fd, "rating"));
  const rating = ratingRaw ? Math.max(1, Math.min(5, ratingRaw)) : null;
  const vals = [kind, name, field(fd, "contact_name") || null, email || null, field(fd, "phone") || null, field(fd, "city") || null, field(fd, "category") || null, field(fd, "payment_terms") || null, rating, status, field(fd, "notes") || null];
  if (id) {
    const r = await exec(
      "UPDATE eb_suppliers SET kind = ?, name = ?, contact_name = ?, email = ?, phone = ?, city = ?, category = ?, payment_terms = ?, rating = ?, status = ?, notes = ? WHERE id = ? AND user_id = ?",
      [...vals, id, uid],
    );
    if (!r.affectedRows) return fail("That supplier isn't in your list.");
  } else {
    await exec("INSERT INTO eb_suppliers (user_id, kind, name, contact_name, email, phone, city, category, payment_terms, rating, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [uid, ...vals]);
  }
  revalidatePath("/engine", "layout");
  return ok(id ? "Supplier updated" : `${name} added to your suppliers`);
}

export async function deleteSupplierAction(fd: FormData) {
  const uid = await engineUid();
  await exec("DELETE FROM eb_suppliers WHERE id = ? AND user_id = ?", [Number(field(fd, "id")), uid]);
  revalidatePath("/engine", "layout");
}

export async function createPOAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const supplierId = Number(field(fd, "supplier_id"));
  const s = await one<{ id: number; name: string }>("SELECT id, name FROM eb_suppliers WHERE id = ? AND user_id = ?", [supplierId, uid]);
  if (!s) return fail("Choose one of your suppliers.");
  let lines: POLine[] = [];
  try {
    lines = (JSON.parse(field(fd, "lines")) as POLine[])
      .map((l) => ({ item: String(l.item ?? "").trim().slice(0, 120), qty: Math.max(0, Math.round(toNumber(l.qty))), rate: Math.max(0, toNumber(l.rate)) }))
      .filter((l) => l.item && l.qty > 0);
  } catch {
    lines = [];
  }
  if (!lines.length) return fail("Add at least one item with a quantity.");
  const total = Math.round(lines.reduce((n, l) => n + l.qty * l.rate, 0) * 100) / 100;
  const count = await one<{ n: number }>("SELECT COUNT(*) AS n FROM eb_purchase_orders WHERE user_id = ?", [uid]);
  const ref = `PO-${uid}-${String(Number(count?.n ?? 0) + 1).padStart(4, "0")}`;
  const expected = /^\d{4}-\d{2}-\d{2}$/.test(field(fd, "expected_date")) ? field(fd, "expected_date") : null;
  const send = field(fd, "send") === "1";
  await exec("INSERT INTO eb_purchase_orders (user_id, supplier_id, reference, items_json, total, status, expected_date) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    uid,
    s.id,
    ref,
    JSON.stringify(lines),
    total,
    send ? "sent" : "draft",
    expected,
  ]);
  revalidatePath("/engine", "layout");
  return ok(send ? `${ref} sent to ${s.name}` : `${ref} saved as draft`);
}

export async function advancePOAction(fd: FormData) {
  const uid = await engineUid();
  const id = Number(field(fd, "id"));
  const po = await one<{ status: PurchaseOrder["status"] }>("SELECT status FROM eb_purchase_orders WHERE id = ? AND user_id = ?", [id, uid]);
  if (!po) return;
  const to = field(fd, "to") === "cancelled" ? (po.status === "received" ? null : "cancelled") : PO_NEXT[po.status];
  if (!to) return;
  await exec("UPDATE eb_purchase_orders SET status = ? WHERE id = ? AND user_id = ?", [to, id, uid]);
  revalidatePath("/engine", "layout");
}

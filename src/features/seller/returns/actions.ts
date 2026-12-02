"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { getSeller } from "../identity";
import { notifySeller } from "../notifications";
import { fail, ok, type ActionResult } from "../result";
import { RETURN_NEXT, RETURN_REASONS, RETURN_STATUSES, type ReturnStatus } from "./constants";


/** Record a return for one of the seller's items in an order (e.g. after the buyer called or messaged). */
export async function createReturnAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const p = z
    .object({
      order_item_id: z.coerce.number().int().positive(),
      quantity: z.coerce.number().int().min(1).max(10000),
      reason: z.enum(RETURN_REASONS),
      details: z.string().trim().max(1000).optional().default(""),
    })
    .safeParse({ order_item_id: fd.get("order_item_id"), quantity: fd.get("quantity"), reason: fd.get("reason"), details: fd.get("details") ?? "" });
  if (!p.success) return fail("Pick the item, a quantity and a reason.");
  const col = seller.role === "vendor" ? "vendor_id" : "b_vendor_id";
  const item = await one<{ order_id: number; product_id: number; product_name: string; quantity: number; price: number; customer_name: string | null; customer_email: string | null; code: string }>(
    `SELECT oi.order_id, oi.product_id, oi.product_name, oi.quantity, oi.price, o.customer_name, o.customer_email, o.code
     FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     WHERE oi.id = ? AND p.${col} = ?`,
    [p.data.order_item_id, seller.id],
  );
  if (!item) return fail("That item isn't one of yours.");
  if (p.data.quantity > Number(item.quantity)) return fail(`Only ${item.quantity} unit(s) were ordered.`);
  const { insertId } = await exec(
    `INSERT INTO seller_returns (seller_role, seller_id, order_id, order_item_id, product_id, product_name, customer_name, customer_email, quantity, reason, details, refund_amount)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [seller.role, seller.id, item.order_id, p.data.order_item_id, item.product_id, item.product_name, item.customer_name, item.customer_email, p.data.quantity, p.data.reason, p.data.details || null, Number(item.price) * p.data.quantity],
  );
  await notifySeller(seller, { kind: "return", title: `Return opened for ${item.code}`, body: `${item.product_name} · ${p.data.reason}`, link: "/seller/returns" });
  revalidatePath("/seller", "layout");
  return ok("Return recorded", insertId);
}

/** Move a return along: approve, mark picked up, refund (restocks the units) or reject. */
export async function updateReturnAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const p = z
    .object({
      id: z.coerce.number().int().positive(),
      status: z.enum(RETURN_STATUSES),
      refund_amount: z.union([z.literal(""), z.coerce.number().min(0).max(10_000_000)]).optional(),
      seller_note: z.string().trim().max(1000).optional().default(""),
    })
    .safeParse({ id: fd.get("id"), status: fd.get("status"), refund_amount: fd.get("refund_amount") ?? "", seller_note: fd.get("seller_note") ?? "" });
  if (!p.success) return fail("Choose what happens next with this return.");
  const r = await one<{ status: string; product_id: number | null; quantity: number }>(
    "SELECT status, product_id, quantity FROM seller_returns WHERE id = ? AND seller_role = ? AND seller_id = ?",
    [p.data.id, seller.role, seller.id],
  );
  if (!r) return fail("That return isn't one of yours.");
  if (r.status === "refunded" || r.status === "rejected") return fail("This return is already closed.");
  if (!(RETURN_NEXT[r.status as ReturnStatus] ?? []).includes(p.data.status)) return fail("That step isn't possible from here.");

  await exec(
    `UPDATE seller_returns SET status = ?, refund_amount = COALESCE(?, refund_amount), seller_note = COALESCE(NULLIF(?, ''), seller_note)
     WHERE id = ? AND seller_role = ? AND seller_id = ?`,
    [p.data.status, p.data.refund_amount === "" || p.data.refund_amount === undefined ? null : p.data.refund_amount, p.data.seller_note, p.data.id, seller.role, seller.id],
  );
  if (p.data.status === "refunded" && r.product_id) {
    const col = seller.role === "vendor" ? "vendor_id" : "b_vendor_id";
    await exec(`UPDATE product_list SET stock = CAST(GREATEST(CAST(stock AS SIGNED), 0) + ? AS CHAR) WHERE id = ? AND ${col} = ?`, [r.quantity, r.product_id, seller.id]);
  }
  revalidatePath("/seller", "layout");
  return ok(p.data.status === "refunded" ? "Refund recorded and units restocked" : `Return ${p.data.status.replace("_", " ")}`);
}

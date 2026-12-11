"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { NEXT_STATUS, statusLabel } from "@/features/orders/status";
import { getSeller } from "../identity";
import { fail, ok, type ActionResult } from "../result";
import { notifyOrderStatus } from "@/features/notifications/events";

// Seller moves an order forward (confirm → pack → ship → deliver). Only when every item in it is theirs.

const Schema = z.object({
  code: z.string().trim().min(1).max(100),
  to: z.coerce.number().int().min(0).max(6),
  tracking_id: z.string().trim().max(50).optional().default(""),
  note: z.string().trim().max(500).optional().default(""),
});

export async function advanceOrderAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const p = Schema.safeParse({ code: fd.get("code"), to: fd.get("to"), tracking_id: fd.get("tracking_id") ?? "", note: fd.get("note") ?? "" });
  if (!p.success) return fail("Something about that update didn't look right. Refresh and try again.");
  const { code, to, tracking_id: tracking, note } = p.data;
  const col = seller.role === "vendor" ? "vendor_id" : "b_vendor_id";

  const o = await one<{ id: number; status: number; theirs: number; others: number }>(
    `SELECT o.id, o.status, SUM(p.${col} <=> ?) AS theirs, SUM(NOT (p.${col} <=> ?)) AS others
     FROM order_list o JOIN order_items oi ON oi.order_id = o.id LEFT JOIN product_list p ON p.id = oi.product_id
     WHERE o.code = ? GROUP BY o.id`,
    [seller.id, seller.id, code],
  );
  if (!o || !Number(o.theirs)) return fail("That order isn't one of yours.");
  if (Number(o.others) > 0) return fail("This order also has items from other sellers — Sky operations will update its status.");
  if (!(NEXT_STATUS[o.status] ?? []).includes(to)) return fail(`An order that is ${statusLabel(o.status).toLowerCase()} can't move to ${statusLabel(to).toLowerCase()}.`);
  if (to === 3 && !tracking) return fail("Add the courier tracking number before marking it shipped.");

  await transaction(async (conn) => {
    await exec(
      `UPDATE order_list SET status = ?, date_updated = NOW(), tracking_id = COALESCE(NULLIF(?, ''), tracking_id),
         payment_status = IF(? = 4 AND payment_method = 'cod', 'paid', payment_status)
       WHERE id = ?`,
      [to, tracking, to, o.id],
      conn,
    );
    // order_status_log.status stores the numeric code as a string ("3"), like the rest of the app.
    await exec("INSERT INTO order_status_log (order_id, status, notes, created_by) VALUES (?, ?, ?, NULL)", [o.id, String(to), note || null], conn);
    if (to === 3) await exec("INSERT INTO order_tracking (order_id, tracking_id, status, notes) VALUES (?, ?, 'shipped', ?)", [o.id, tracking, note || null], conn);
    if (to === 5) {
      // Cancelled: put the units back on the shelf.
      await exec(
        `UPDATE product_list p JOIN order_items oi ON oi.product_id = p.id
         SET p.stock = CAST(GREATEST(CAST(p.stock AS SIGNED), 0) + oi.quantity AS CHAR)
         WHERE oi.order_id = ? AND p.${col} = ?`,
        [o.id, seller.id],
        conn,
      );
    }
  });
  revalidatePath("/seller", "layout");
  await notifyOrderStatus(o.id, to);
  return ok(`Order ${code} marked ${statusLabel(to).toLowerCase()}`);
}

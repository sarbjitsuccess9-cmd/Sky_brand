"use server";

import { revalidatePath } from "next/cache";
import { exec, one, transaction } from "@/lib/db";
import { field } from "@/lib/utils";
import { NEXT_STATUS, statusLabel } from "@/features/orders/status";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { notifyOrderStatus } from "@/features/notifications/events";

/** Move an order to its next status (only when every item in it belongs to this entrepreneur). */
export async function advanceOrderAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const code = field(fd, "code");
  const to = Number(field(fd, "to"));
  const tracking = field(fd, "tracking_id").slice(0, 50);
  const note = field(fd, "note").slice(0, 500);

  const o = await one<{ id: number; status: number; payment_method: string | null; theirs: number; others: number }>(
    `SELECT o.id, o.status, o.payment_method,
            SUM(p.eb_vendor_id = ?) AS theirs, SUM(p.eb_vendor_id IS NULL OR p.eb_vendor_id <> ?) AS others
     FROM order_list o JOIN order_items oi ON oi.order_id = o.id LEFT JOIN product_list p ON p.id = oi.product_id
     WHERE o.code = ? GROUP BY o.id`,
    [uid, uid, code],
  );
  if (!o || !Number(o.theirs)) return fail("That order isn't one of yours.");
  if (Number(o.others) > 0) return fail("This order has items from other sellers — Sky operations will update its status.");
  if (!(NEXT_STATUS[o.status] ?? []).includes(to)) return fail(`An order that is ${statusLabel(o.status).toLowerCase()} can't move to ${statusLabel(to).toLowerCase()}.`);
  if (to === 3 && !tracking) return fail("Add the courier tracking number before marking it shipped.");

  await transaction(async (conn) => {
    await exec(
      `UPDATE order_list SET status = ?, date_updated = NOW(),
         tracking_id = COALESCE(NULLIF(?, ''), tracking_id),
         payment_status = IF(? = 4 AND payment_method = 'cod', 'paid', payment_status)
       WHERE id = ?`,
      [to, tracking, to, o.id],
      conn,
    );
    // status is stored as the numeric code string ("3"), matching the shop's StatusTimeline.
    await exec("INSERT INTO order_status_log (order_id, status, notes, created_by) VALUES (?, ?, ?, ?)", [o.id, String(to), note || null, uid], conn);
    if (to === 3) await exec("INSERT INTO order_tracking (order_id, tracking_id, status, notes) VALUES (?, ?, 'shipped', ?)", [o.id, tracking, note || null], conn);
  });
  revalidatePath("/engine", "layout");
  await notifyOrderStatus(o.id, to);
  return ok(`Order ${code} marked ${statusLabel(to).toLowerCase()}`);
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { getSeller, sellerProductFilter } from "../identity";
import { fail, ok, type ActionResult } from "../result";

/** Post or edit the seller's public reply to a review of one of their products. Empty reply removes it. */
export async function replyReviewAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const p = z.object({ review_id: z.coerce.number().int().positive(), reply: z.string().trim().max(2000) }).safeParse({ review_id: fd.get("review_id"), reply: fd.get("reply") ?? "" });
  if (!p.success) return fail("Replies can be up to 2000 characters.");
  const f = sellerProductFilter(seller);
  const own = await one(`SELECT r.id FROM product_reviews r JOIN product_list p ON p.id = r.product_id WHERE r.id = ? AND ${f.sql}`, [p.data.review_id, ...f.params]);
  if (!own) return fail("That review isn't on one of your products.");
  if (!p.data.reply) {
    await exec("DELETE FROM seller_review_replies WHERE review_id = ? AND seller_role = ? AND seller_id = ?", [p.data.review_id, seller.role, seller.id]);
  } else {
    await exec(
      `INSERT INTO seller_review_replies (review_id, seller_role, seller_id, reply) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE reply = VALUES(reply)`,
      [p.data.review_id, seller.role, seller.id, p.data.reply],
    );
  }
  revalidatePath("/seller", "layout");
  return ok(p.data.reply ? "Reply posted" : "Reply removed");
}

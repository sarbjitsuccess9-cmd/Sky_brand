"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec } from "@/lib/db";
import { getSeller } from "../identity";

/** Mark one notification (id) or all of them read. */
export async function markNotificationsReadAction(fd: FormData) {
  const seller = await getSeller();
  const id = z.coerce.number().int().nonnegative().catch(0).parse(fd.get("id"));
  if (id) {
    await exec("UPDATE sky_notifications SET read_at = NOW() WHERE id = ? AND user_role = ? AND user_id = ? AND read_at IS NULL", [id, seller.role, seller.id]);
  } else {
    await exec("UPDATE sky_notifications SET read_at = NOW() WHERE user_role = ? AND user_id = ? AND read_at IS NULL", [seller.role, seller.id]);
  }
  revalidatePath("/seller", "layout");
}

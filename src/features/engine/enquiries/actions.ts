"use server";

import { revalidatePath } from "next/cache";
import { exec } from "@/lib/db";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";

export async function setEnquiryStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const status = String(fd.get("status"));
  if (!["new", "contacted", "closed"].includes(status)) return fail("Pick a status.");
  const r = await exec("UPDATE sky_store_enquiries SET status = ? WHERE id = ? AND owner_id = ?", [status, Number(fd.get("id")), uid]);
  revalidatePath("/engine/enquiries");
  return r.affectedRows ? ok(status === "contacted" ? "Marked as contacted" : status === "closed" ? "Closed" : "Moved back to new") : fail("Enquiry not found.");
}

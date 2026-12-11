"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec } from "@/lib/db";
import type { ActionResult as AcademyActionResult } from "../types";
import { requirePermission } from "@/features/admin/access";

const Input = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["enrolled", "completed", "cancelled"]),
});

/** Staff confirm a paid enrolment after the call-back (pending_payment → enrolled), complete or cancel it. */
export async function setEnrollmentStatus(_p: AcademyActionResult, fd: FormData): Promise<AcademyActionResult> {
  await requirePermission("academy", "edit");
  const parsed = Input.safeParse({ id: fd.get("id"), status: fd.get("status") });
  if (!parsed.success) return { ok: false, message: "Choose a valid status.", ts: Date.now() };
  const { id, status } = parsed.data;
  const r = await exec(
    `UPDATE course_enrollments
     SET status = ?, paid_at = IF(? = 'enrolled' AND status = 'pending_payment' AND paid_at IS NULL, NOW(), paid_at),
         completed_at = IF(? = 'completed', COALESCE(completed_at, NOW()), completed_at)
     WHERE id = ?`,
    [status, status, status, id],
  );
  revalidatePath("/admin/academy");
  revalidatePath("/learn/my");
  return r.affectedRows
    ? { ok: true, message: status === "enrolled" ? "Enrolment confirmed — the member can start learning." : `Marked ${status}.`, ts: Date.now() }
    : { ok: false, message: "Enrolment not found.", ts: Date.now() };
}

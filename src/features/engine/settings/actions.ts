"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";

export async function saveAccountAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const name = field(fd, "name").slice(0, 100);
  const mobile = field(fd, "mobile").replace(/[^\d+]/g, "").slice(0, 15);
  if (!name) return fail("Your name can't be empty.");
  if (mobile && mobile.replace(/\D/g, "").length < 10) return fail("Enter a 10-digit mobile number.");
  await exec("UPDATE eb_vendor_list SET name = ?, mobile = ? WHERE id = ?", [name, mobile, uid]);
  const me = await one<{ email: string }>("SELECT email FROM eb_vendor_list WHERE id = ?", [uid]);
  await createSession({ uid, role: "entrepreneur", name, email: me?.email ?? "" });
  revalidatePath("/engine", "layout");
  return ok("Account details saved");
}

export async function changePasswordAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const current = field(fd, "current");
  const next = field(fd, "next");
  if (next.length < 8) return fail("Use at least 8 characters for your new password.");
  if (next !== field(fd, "confirm")) return fail("The two new passwords don't match.");
  const me = await one<{ password: string; google_id: string | null }>("SELECT password, google_id FROM eb_vendor_list WHERE id = ?", [uid]);
  if (!me) return fail("Account not found.");
  // Google-only accounts were created with a random password they never saw — let them set one without it.
  if (!(me.google_id && !current)) {
    const v = await verifyPassword(current, me.password);
    if (!v.ok) return fail("Your current password isn't right.");
  }
  await exec("UPDATE eb_vendor_list SET password = ? WHERE id = ?", [await hashPassword(next), uid]);
  return ok("Password updated");
}

"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, getSession } from "@/lib/session";
import { checkPassword } from "@/lib/passwordPolicy";
import { revokeSessionsFor } from "@/lib/sessionRevoke";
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
  if (next !== field(fd, "confirm")) return fail("The two new passwords don't match.");
  const me = await one<{ password: string; google_id: string | null; email: string; name: string | null }>("SELECT password, google_id, email, name FROM eb_vendor_list WHERE id = ?", [uid]);
  if (!me) return fail("Account not found.");
  // Google-only accounts were created with a random password they never saw — let them set one without it.
  if (!(me.google_id && !current)) {
    const v = await verifyPassword(current, me.password);
    if (!v.ok) return fail("Your current password isn't right.");
  }
  const bad = await checkPassword(next, { email: me.email, name: me.name });
  if (bad) return fail(bad);
  await exec("UPDATE eb_vendor_list SET password = ? WHERE id = ?", [await hashPassword(next), uid]);
  // every other browser / device signed in as this account is signed out; this one stays
  await revokeSessionsFor("entrepreneur", uid, { reason: "Password changed", keepNewest: true });
  const sess = await getSession();
  if (sess) await createSession({ uid, role: "entrepreneur", name: sess.name, email: sess.email });
  return ok("Password updated. Other devices were signed out.");
}

"use server";

import { revalidatePath } from "next/cache";
import { exec } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";

// Clearing a lock-out is deliberate and audited. Nothing here ever deletes an audit row or a failed-sign-in record.
export async function unlockAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("security", "edit");
  const k = String(fd.get("k") ?? "").slice(0, 190);
  if (!/^(acct|ip):/.test(k)) return { ok: false, message: "That is not a lock-out entry.", ts: Date.now() };
  await exec("DELETE FROM sky_auth_lock WHERE k = ?", [k]);
  await audit("security.unlock", k.startsWith("ip:") ? "ip-lock" : "account-lock");
  revalidatePath("/admin/security");
  return { ok: true, message: "Unlocked. They can try again now.", ts: Date.now() };
}

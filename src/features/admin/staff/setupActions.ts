"use server";

import { redirect } from "next/navigation";
import { field } from "@/lib/utils";
import { env } from "@/lib/env";
import { finishStaffPassword } from "./invite";

/** Public form on /admin/setup-password: choose a password with a one-time link. On success the person signs in with it (2-step code included, if they have one). */
export async function setupPasswordAction(_prev: { error?: string } | undefined, fd: FormData): Promise<{ error?: string }> {
  const r = await finishStaffPassword(field(fd, "token"), String(fd.get("password") ?? ""), String(fd.get("confirm") ?? ""));
  if (!r.ok) return { error: r.error };
  redirect(`${env.adminLoginPath}?set=1`);
}

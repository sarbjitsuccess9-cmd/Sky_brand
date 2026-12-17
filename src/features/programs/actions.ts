"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { transaction } from "@/lib/db";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { destroySession, getSession } from "@/lib/session";
import { getAccount } from "@/features/accounts/registry";
import { activeProgramFor } from "./lookup";
import { markActive, markLeft, membershipsFor, setAccountActive } from "./queries";
import { alreadyRegistered, isProgramRole, PROGRAM_LABEL, PROGRAM_ROLES } from "./programs";

export type SwitchState = { error?: string } | undefined;
export type ProgramCheck = { found: false } | { found: true; role: string; label: string; message: string; loginHref: string };

const SwitchInput = z.object({ to: z.enum(PROGRAM_ROLES as [string, ...string[]]), confirm: z.literal("on", { message: "Tick the box to confirm." }) });

/** Short-lived cookie that pre-fills the next sign-up form (keeps the person's details out of the URL). */
const PREFILL_COOKIE = "sky_prefill";

/**
 * Leave the current program and move to another. Nothing is deleted now: the old account is switched off with the table's
 * own flag and its data is kept for 15 days (scripts/purge-left-programs.mjs clears it afterwards).
 * Going back to a program left less than 15 days ago just switches that account on again.
 */
export async function switchProgramAction(_prev: SwitchState, fd: FormData): Promise<SwitchState> {
  const session = await getSession();
  if (!session || session.role === "admin") redirect("/login?next=/programs");
  const parsed = SwitchInput.safeParse({ to: fd.get("to"), confirm: fd.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Choose a program." };
  const to = parsed.data.to as (typeof PROGRAM_ROLES)[number];
  const from = session.role as (typeof PROGRAM_ROLES)[number];
  if (to === from) return { error: "You're already in this program." };
  if (!await allowShared(`switch:${session.uid}`, 5, 60 * 60_000)) return { error: "Too many changes in a short time. Please try again in an hour." };

  const acc = await getAccount(from, session.uid);
  if (!acc) return { error: "We couldn't find your account. Please sign in again." };
  const email = acc.email || session.email;
  const history = await membershipsFor(email);
  const back = history.find((m) => m.role === to && m.status === "left");

  await transaction(async (conn) => {
    await markLeft({ role: from, accountId: session.uid, email }, conn);
    await setAccountActive(from, session.uid, false, conn);
    if (back) {
      await setAccountActive(to, back.account_id, true, conn);
      await markActive(to, back.account_id, conn);
    }
  });
  await destroySession();

  if (back) redirect(`/login?as=${to}`);
  (await cookies()).set(PREFILL_COOKIE, JSON.stringify({ name: acc.name, email }), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 60 });
  redirect(`/signup?as=${to}`);
}

/** Wizard / sign-up helper: does this email or mobile already belong to a program? */
export async function checkProgramAction(email: string, mobile: string): Promise<ProgramCheck> {
  if (!await allowShared(`program-check:${await clientIp()}`, 40, 10 * 60_000)) return { found: false };
  const e = String(email ?? "").trim().toLowerCase().slice(0, 190);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && String(mobile ?? "").replace(/\D/g, "").length < 8) return { found: false };
  const p = await activeProgramFor(e, mobile);
  if (!p || !isProgramRole(p.role)) return { found: false };
  return { found: true, role: p.role, label: PROGRAM_LABEL[p.role], message: alreadyRegistered(p.role), loginHref: `/login?as=${p.role}` };
}

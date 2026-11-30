"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, destroySession, type Role } from "@/lib/session";
import { field } from "@/lib/utils";
import { findEntrepreneurByEmail } from "@/features/accounts/entrepreneurs";
import { createCustomer, findCustomerByEmail } from "@/features/accounts/customers";

export type AuthState = { error?: string; fields?: Record<string, string> } | undefined;

function safeNext(next: string, fallback: string) {
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

/** One login form for shoppers and entrepreneurs. `as` decides which account table is tried first. */
export async function loginAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const email = field(fd, "email").toLowerCase();
  const password = field(fd, "password");
  const as = field(fd, "as") === "business" ? "business" : "shop";
  const fields = { email, as };
  if (!email || !password) return { error: "Enter your email and password.", fields };

  const tryBusiness = async () => {
    const e = await findEntrepreneurByEmail(email);
    if (!e || !e.is_active) return null;
    const v = await verifyPassword(password, e.password);
    if (!v.ok) return null;
    if (v.needsRehash) await exec("UPDATE eb_vendor_list SET password = ? WHERE id = ?", [await hashPassword(password), e.id]);
    await exec("UPDATE eb_vendor_list SET last_login_at = NOW(), last_login_ip = ? WHERE id = ?", [await clientIp(), e.id]);
    return { uid: e.id, role: "entrepreneur" as Role, name: e.name, email: e.email };
  };
  const tryShop = async () => {
    const c = await findCustomerByEmail(email);
    if (!c || c.status !== 1) return null;
    const v = await verifyPassword(password, c.password);
    if (!v.ok) return null;
    if (v.needsRehash) await exec("UPDATE client_list SET password = ? WHERE id = ?", [await hashPassword(password), c.id]);
    return { uid: c.id, role: "customer" as Role, name: `${c.firstname} ${c.lastname}`.trim(), email: c.email };
  };

  const session = as === "business" ? ((await tryBusiness()) ?? (await tryShop())) : ((await tryShop()) ?? (await tryBusiness()));
  if (!session) return { error: "That email and password don't match an account. Check them or reset your password.", fields };

  await createSession(session);
  redirect(safeNext(field(fd, "next"), session.role === "entrepreneur" ? "/engine" : "/account"));
}

const signupSchema = z.object({
  firstname: z.string().min(1, "Enter your first name.").max(60),
  lastname: z.string().max(60).optional(),
  email: z.email("Enter a valid email address."),
  contact: z.string().regex(/^[0-9+\s-]{8,15}$/, "Enter a valid mobile number.").or(z.literal("")),
  password: z.string().min(8, "Use at least 8 characters for your password."),
});

/** Shopper sign-up (entrepreneurs sign up through the Business Engine wizard at /start). */
export async function signupAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const raw = {
    firstname: field(fd, "firstname"),
    lastname: field(fd, "lastname"),
    email: field(fd, "email").toLowerCase(),
    contact: field(fd, "contact"),
    password: field(fd, "password"),
  };
  const parsed = signupSchema.safeParse(raw);
  const { password: _pw, ...fields } = raw;
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, fields };
  if (await findCustomerByEmail(raw.email)) return { error: "An account with this email already exists. Sign in instead.", fields };

  const id = await createCustomer(parsed.data);
  await createSession({ uid: id, role: "customer", name: `${raw.firstname} ${raw.lastname}`.trim(), email: raw.email });
  redirect(safeNext(field(fd, "next"), "/account"));
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

/** Sky Brand staff login (users table, user_type = admin). */
export async function adminLoginAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const login = field(fd, "email").toLowerCase();
  const password = field(fd, "password");
  if (!login || !password) return { error: "Enter your email and password.", fields: { email: login } };
  const u = await one<{ id: number; firstname: string; lastname: string; email: string; password: string; status: number }>(
    "SELECT id, firstname, lastname, email, password, status FROM users WHERE (email = ? OR username = ?) AND user_type = 'admin' LIMIT 1",
    [login, login],
  );
  const v = u ? await verifyPassword(password, u.password) : { ok: false, needsRehash: false };
  if (!u || !v.ok || u.status !== 1) return { error: "Those staff credentials are not valid.", fields: { email: login } };
  if (v.needsRehash) await exec("UPDATE users SET password = ? WHERE id = ?", [await hashPassword(password), u.id]);
  await exec("UPDATE users SET last_login = NOW() WHERE id = ?", [u.id]);
  await createSession({ uid: u.id, role: "admin", name: `${u.firstname} ${u.lastname}`.trim(), email: u.email });
  redirect(safeNext(field(fd, "next"), "/admin"));
}

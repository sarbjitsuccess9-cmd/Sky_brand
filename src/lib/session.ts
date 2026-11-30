import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { env } from "./env";

// Who is signed in. Stored as a signed cookie (JWT) — no session table needed.
//   entrepreneur → eb_vendor_list.id   (Business Engine users)
//   customer     → client_list.id      (shoppers)
//   admin        → users.id            (Sky Brand staff)
export type Role = "entrepreneur" | "customer" | "admin";
export type Session = { uid: number; role: Role; name: string; email: string };

const COOKIE = "sky_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secret() {
  if (!env.sessionSecret && env.isProd) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(env.sessionSecret || "dev-only-insecure-secret-change-me");
}

export async function createSession(s: Session) {
  const token = await new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
    maxAge: MAX_AGE,
  });
}

export const getSession = cache(async (): Promise<Session | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const { uid, role, name, email } = payload as unknown as Session;
    if (!uid || !role) return null;
    return { uid: Number(uid), role, name: String(name ?? ""), email: String(email ?? "") };
  } catch {
    return null;
  }
});

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/** Use at the top of a protected page/layout/action. Redirects to the right login when not allowed. */
export async function requireRole(role: Role, nextPath?: string): Promise<Session> {
  const s = await getSession();
  if (s && s.role === role) return s;
  const login = role === "admin" ? "/admin/login" : role === "entrepreneur" ? "/login?as=business" : "/login";
  redirect(nextPath ? `${login}${login.includes("?") ? "&" : "?"}next=${encodeURIComponent(nextPath)}` : login);
}

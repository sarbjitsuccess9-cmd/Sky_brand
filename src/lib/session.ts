import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { env } from "./env";
import { sessionRevoked } from "./sessionRevoke";

// Who is signed in. Stored as a signed cookie (JWT) — no session table needed.
//   entrepreneur → eb_vendor_list.id   (Business Engine users)
//   customer     → client_list.id      (shoppers)
//   admin        → users.id            (Sky Brand staff)
//   vendor       → vendor_list.id      (B2B / bulk sellers — PHP vendor_b2b/)
//   retailer     → b_vendor_list.id    (B2C retail sellers — PHP vendor_retail/)
//   network      → m_vendor_list.id    (MLM network members — PHP distributor/)
//   franchise    → f_distributor_list.id (franchise owners — PHP franchise/)
//   pro          → sky_pros.id (professional partners: CA, lawyer, documenter… — NOT staff, no admin authority)
export type Role = "entrepreneur" | "customer" | "admin" | "vendor" | "retailer" | "network" | "franchise" | "pro";
export const ROLES: Role[] = ["customer", "entrepreneur", "vendor", "retailer", "network", "franchise", "pro", "admin"];
/** Roles that sell products through the Seller Hub (/seller). */
export const SELLER_ROLES: Role[] = ["vendor", "retailer"];
export type Session = { uid: number; role: Role; name: string; email: string };

const COOKIE = "sky_session";
// Readable "someone is signed in" flag (no personal data, just a random-ish tag). Public pages are cached and shared, so the header cannot
// read the session on the server; the browser looks at this flag, then asks /api/me who it is (see components/layout/SessionIsland.tsx).
export const HINT_COOKIE = "sky_u";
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
  jar.set(HINT_COOKIE, Date.now().toString(36), { httpOnly: false, sameSite: "lax", secure: env.isProd, path: "/", maxAge: MAX_AGE });
}

export const getSession = cache(async (): Promise<Session | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const { uid, role, name, email } = payload as unknown as Session;
    if (!uid || !role) return null;
    if (await sessionRevoked(role, Number(uid), payload.iat)) return null; // staff used "Force sign-out" in Admin → Users
    return { uid: Number(uid), role, name: String(name ?? ""), email: String(email ?? "") };
  } catch {
    return null;
  }
});

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
  jar.delete(HINT_COOKIE);
}

/** Use at the top of a protected page/layout/action. Redirects to the right login when not allowed. */
export async function requireRole(role: Role | Role[], nextPath?: string): Promise<Session> {
  const allowed = Array.isArray(role) ? role : [role];
  const s = await getSession();
  if (s && allowed.includes(s.role)) return s;
  const first = allowed[0]!;
  const login =
    first === "admin" ? "/admin/login" : first === "entrepreneur" ? "/login?as=business" : first === "customer" ? "/login" : `/login?as=${first}`;
  redirect(nextPath ? `${login}${login.includes("?") ? "&" : "?"}next=${encodeURIComponent(nextPath)}` : login);
}

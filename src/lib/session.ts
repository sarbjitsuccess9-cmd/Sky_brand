import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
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
/** Staff only: signed "last activity" stamp. The staff console refreshes it while someone is really using it (not from background polling). */
export const ACTIVITY_COOKIE = "sky_act";
// Readable "someone is signed in" flag (no personal data, just a random-ish tag). Public pages are cached and shared, so the header cannot
// read the session on the server; the browser looks at this flag, then asks /api/me who it is (see components/layout/SessionIsland.tsx).
export const HINT_COOKIE = "sky_u";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days for members
// Staff sign-ins are short: an absolute lifetime (ADMIN_SESSION_HOURS, default 12) and an idle limit (ADMIN_IDLE_MINUTES, default 30).
const num = (v: string | undefined, d: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : d;
};
const STAFF_MAX_AGE = Math.round(num(process.env.ADMIN_SESSION_HOURS, 12, 1, 72) * 3600);
export const STAFF_IDLE_SECONDS = Math.round(num(process.env.ADMIN_IDLE_MINUTES, 30, 5, 480) * 60);

function secret() {
  if (env.isProd) {
    // A guessable signing key lets anyone mint a staff cookie. Refuse to run with a missing or short one.
    if (!env.sessionSecret) throw new Error("SESSION_SECRET is not set");
    if (env.sessionSecret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters (use: openssl rand -base64 48)");
  }
  return new TextEncoder().encode(env.sessionSecret || "dev-only-insecure-secret-change-me");
}

/** Browser family + OS family, without version numbers (those change on every update). Staff cookies are bound to it, so a stolen cookie replayed from another kind of browser is refused. */
export function uaClass(ua: string | null | undefined): string {
  const x = String(ua ?? "").toLowerCase().replace(/[0-9._]+/g, "").replace(/\s+/g, " ").slice(0, 300);
  return createHash("sha256").update(x).digest("hex").slice(0, 16);
}
const hmac = (msg: string) => createHmac("sha256", secret()).update(msg).digest("base64url");
export function activityStamp(now = Math.floor(Date.now() / 1000)) {
  return `${now}.${hmac(`act:${now}`)}`;
}
function activityAge(v: string | undefined): number | null {
  if (!v) return null;
  const [ts, sig] = v.split(".");
  if (!ts || !sig || !/^\d{9,12}$/.test(ts)) return null;
  const a = Buffer.from(hmac(`act:${ts}`));
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return Math.floor(Date.now() / 1000) - Number(ts);
}
/** Route handlers / actions: record "the person is here" for the idle timer. */
export async function touchActivity() {
  const jar = await cookies();
  jar.set(ACTIVITY_COOKIE, activityStamp(), { httpOnly: true, sameSite: "lax", secure: env.isProd, path: "/", maxAge: STAFF_MAX_AGE });
}

export async function createSession(s: Session) {
  const staff = s.role === "admin";
  const maxAge = staff ? STAFF_MAX_AGE : MAX_AGE;
  let uh: string | undefined;
  if (staff) {
    try {
      uh = uaClass((await headers()).get("user-agent"));
    } catch {
      uh = undefined;
    }
  }
  const token = await new SignJWT({ ...s, ...(uh ? { uh } : {}) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
    maxAge,
  });
  if (staff) await touchActivity();
  else jar.delete(ACTIVITY_COOKIE);
  jar.set(HINT_COOKIE, Date.now().toString(36), { httpOnly: false, sameSite: "lax", secure: env.isProd, path: "/", maxAge });
}

export const getSession = cache(async (): Promise<Session | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    const { uid, role, name, email } = payload as unknown as Session;
    if (!uid || !role || !ROLES.includes(role)) return null;
    if (role === "admin") {
      // Staff sessions: bound to the kind of browser that signed in, and they lapse after a stretch of no activity.
      const uh = (payload as { uh?: string }).uh;
      if (uh && uh !== uaClass((await headers()).get("user-agent"))) return null;
      const idle = activityAge(jar.get(ACTIVITY_COOKIE)?.value);
      if (idle === null || idle > STAFF_IDLE_SECONDS) return null;
    }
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
  jar.delete(ACTIVITY_COOKIE);
}

/** Where staff sign in. ADMIN_LOGIN_PATH (a secret path such as /sky-desk-7f3a) replaces /admin/login; unset keeps the default. */
export const adminLoginPath = () => env.adminLoginPath;

/** Send an unauthenticated visitor to a staff page to the right place — the sign-in page, or a plain 404 when the sign-in path is secret (so the secret never leaks). */
export function toStaffLogin(query = ""): never {
  if (env.adminLoginPath !== "/admin/login") notFound();
  redirect(`/admin/login${query}`);
}

/** Use at the top of a protected page/layout/action. Redirects to the right login when not allowed. */
export async function requireRole(role: Role | Role[], nextPath?: string): Promise<Session> {
  const allowed = Array.isArray(role) ? role : [role];
  const s = await getSession();
  if (s && allowed.includes(s.role)) return s;
  const first = allowed[0]!;
  if (first === "admin") toStaffLogin(nextPath ? `?next=${encodeURIComponent(nextPath)}` : "");
  const login =
    first === "entrepreneur" ? "/login?as=business" : first === "customer" ? "/login" : `/login?as=${first}`;
  redirect(nextPath ? `${login}${login.includes("?") ? "&" : "?"}next=${encodeURIComponent(nextPath)}` : login);
}

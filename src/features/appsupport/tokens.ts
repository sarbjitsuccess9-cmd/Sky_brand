import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { env } from "@/lib/env";
import type { Role, Session } from "@/lib/session";

// Bearer tokens for the mobile API (`Authorization: Bearer <token>`). Same claims as the cookie session, but signed with a key
// derived from SESSION_SECRET + audience "sky-api-v1", so a cookie value can never be replayed as a bearer token (or the reverse).
// Stateless: to revoke everything, rotate SESSION_SECRET. Lifetime 30 days; /api/v1/auth/refresh issues a fresh one.
export const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;
const AUD = "sky-api-v1";

function key() {
  if (!env.sessionSecret && env.isProd) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(`${env.sessionSecret || "dev-only-insecure-secret-change-me"}|${AUD}`);
}

export async function signAccessToken(s: Session): Promise<string> {
  return new SignJWT({ uid: s.uid, role: s.role, name: s.name, email: s.email })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUD)
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_TTL_SECONDS}s`)
    .sign(key());
}

export async function verifyAccessToken(token: string): Promise<Session | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { audience: AUD });
    const { uid, role, name, email } = payload as unknown as Session;
    if (!uid || !role) return null;
    return { uid: Number(uid), role: role as Role, name: String(name ?? ""), email: String(email ?? "") };
  } catch {
    return null;
  }
}

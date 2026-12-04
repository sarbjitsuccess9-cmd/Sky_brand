import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { one } from "@/lib/db";
import { env } from "@/lib/env";

// Members of a brand's programme sign in with their own cookie (separate from the Sky session), scoped to one programme.
const COOKIE = "mlmbiz_member";
const secret = () => new TextEncoder().encode(env.sessionSecret || "dev-only-insecure-secret-change-me");

export async function startMemberSession(memberId: number, programId: number) {
  const token = await new SignJWT({ m: memberId, p: programId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("30d").sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: env.isProd, path: "/m", maxAge: 60 * 60 * 24 * 30 });
}
export async function endMemberSession() {
  (await cookies()).delete({ name: COOKIE, path: "/m" });
}

export type Me = { id: number; program_id: number; code: string; name: string; email: string; mobile: string | null; sponsor_id: number | null; parent_id: number | null; status: string; rank_no: number; pv_cycle: number; pv_total: number; bank_snapshot: string | null; is_root: number; preferred_side: string | null };

export const getMember = cache(async (programId: number): Promise<Me | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (Number(payload.p) !== programId) return null;
    return one<Me>("SELECT id, program_id, code, name, email, mobile, sponsor_id, parent_id, status, rank_no, pv_cycle, pv_total, bank_snapshot, is_root, preferred_side FROM mlmbiz_members WHERE id = ? AND program_id = ? AND is_root = 0 AND status <> 'suspended'", [Number(payload.m), programId]);
  } catch {
    return null;
  }
});

export async function requireMember(slug: string, programId: number): Promise<Me> {
  const m = await getMember(programId);
  if (!m) redirect(`/m/${slug}/login`);
  return m;
}

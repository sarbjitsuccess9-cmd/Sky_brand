"use server";

import { allowShared, clientIp } from "@/lib/rateLimit";
import { submitRating } from "@/features/staffv2/scoring";

export async function rateAction(token: string, rating: number, comment: string): Promise<{ ok: boolean }> {
  if (!(await allowShared(`rate:${await clientIp()}`, 20, 3600_000))) return { ok: false };
  return { ok: await submitRating(String(token).slice(0, 80), Math.round(Number(rating)), String(comment ?? "")) };
}

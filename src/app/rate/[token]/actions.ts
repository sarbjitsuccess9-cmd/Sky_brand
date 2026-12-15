"use server";

import { submitRating } from "@/features/staffv2/scoring";

export async function rateAction(token: string, rating: number, comment: string): Promise<{ ok: boolean }> {
  return { ok: await submitRating(String(token).slice(0, 80), Math.round(Number(rating)), String(comment ?? "")) };
}

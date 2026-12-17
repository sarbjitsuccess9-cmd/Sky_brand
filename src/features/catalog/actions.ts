"use server";

import { z } from "zod";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { deliveryFor, type DeliveryResult } from "./delivery";

const schema = z.object({ id: z.coerce.number().int().positive(), pin: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit pincode.") });

/** Product page "Check delivery": uses the seller's delivery areas and courier rules. */
export async function checkDeliveryAction(id: number, pin: string): Promise<DeliveryResult> {
  const v = schema.safeParse({ id, pin });
  const fail = (text: string): DeliveryResult => ({ ok: false, state: null, deliverable: "no", charge: 0, freeOver: null, free: false, etaDays: 0, text, cod: false });
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Enter a valid 6-digit pincode.");
  if (!await allowShared(`delivery:${await clientIp()}`, 60, 60_000)) return fail("Too many checks — try again in a minute.");
  return deliveryFor(v.data.id, v.data.pin);
}

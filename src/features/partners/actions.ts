"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec } from "@/lib/db";
import { requireRole } from "@/lib/session";
import type { AuthState } from "@/features/auth/actions";

const text = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const mobile = z.string().trim().regex(/^[0-9+\s-]{8,15}$/, "Enter a valid mobile number.");

/** Network partner: contact, address and payout UPI (m_vendor_list). */
export async function updateNetworkProfile(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const s = await requireRole("network");
  const parsed = z
    .object({ mobile, city: text(50), state: text(50), pincode: z.string().trim().regex(/^([1-9][0-9]{5})?$/, "Enter a 6-digit pincode.").transform((v) => v || null), upi_id: text(50) })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  await exec("UPDATE m_vendor_list SET mobile = ?, city = ?, state = ?, pincode = ?, upi_id = ? WHERE id = ?", [d.mobile, d.city, d.state, d.pincode, d.upi_id, s.uid]);
  revalidatePath("/network");
  return { ok: true, message: "Saved." };
}

/** Franchise owner: contact and outlet details they manage themselves (f_distributor_list). */
export async function updateFranchiseProfile(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const s = await requireRole("franchise");
  const parsed = z
    .object({ mobile, alternate_mobile: text(15), outlet_timings: text(100), manager_name: text(100), manager_contact: text(15) })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  await exec(
    "UPDATE f_distributor_list SET mobile = ?, alternate_mobile = ?, outlet_timings = ?, manager_name = ?, manager_contact = ? WHERE id = ?",
    [d.mobile, d.alternate_mobile, d.outlet_timings, d.manager_name, d.manager_contact, s.uid],
  );
  revalidatePath("/franchise");
  return { ok: true, message: "Saved." };
}

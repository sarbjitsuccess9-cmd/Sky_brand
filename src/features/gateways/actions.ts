"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { allowShared } from "@/lib/rateLimit";
import { engineUid, fail, ok, type ActionResult } from "@/features/engine/shared/context";
import { encryptSecret } from "./crypto";
import { ownGatewayAllowed } from "./access";
import { ADAPTERS } from "./adapters";
import type { Creds } from "./adapters/types";
import { getGatewayCreds } from "./queries";
import { gatewayName } from "./types";

const base = z.object({
  gateway: z.enum(["razorpay", "cashfree", "paytm"]),
  mode: z.enum(["test", "live"]),
  keyId: z.string().trim().min(4, "Enter your key / app ID.").max(120).regex(/^[\w.\-]+$/, "That ID has characters we don't expect."),
  secret: z.string().trim().max(200),
  website: z.string().trim().max(40).regex(/^[\w-]*$/, "Website name is letters and numbers only.").optional(),
  webhookSecret: z.string().trim().max(200).optional(),
});

const clean = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");

async function applyVerification(uid: number, creds: Creds): Promise<{ status: "verified" | "invalid" | "unverified"; message: string }> {
  const r = await ADAPTERS[creds.gateway].verifyKeys(creds);
  if (r.status === "verified") await exec("UPDATE sky_merchant_gateways SET status = 'verified', verified_at = NOW(), last_error = NULL WHERE eb_vendor_id = ? AND gateway = ?", [uid, creds.gateway]);
  else if (r.status === "invalid") await exec("UPDATE sky_merchant_gateways SET status = 'invalid', last_error = ? WHERE eb_vendor_id = ? AND gateway = ?", [r.message.slice(0, 250), uid, creds.gateway]);
  else await exec("UPDATE sky_merchant_gateways SET status = 'saved', last_error = ? WHERE eb_vendor_id = ? AND gateway = ?", [r.message.slice(0, 250), uid, creds.gateway]);
  return r;
}

/** Connect or update a gateway. Blank secret = keep the stored one. Secrets are encrypted before they touch the DB. */
export async function saveGatewayAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  if (!(await ownGatewayAllowed(uid))) return fail("Connecting your own payment gateway needs the Summit plan or higher.");
  if (!await allowShared(`gw-save:${uid}`, 20, 60 * 60 * 1000)) return fail("Too many attempts. Please try again in a little while.");
  const parsed = base.safeParse({
    gateway: clean(fd.get("gateway")), mode: fd.get("mode") === "live" ? "live" : "test", keyId: clean(fd.get("keyId")), secret: clean(fd.get("secret")),
    website: clean(fd.get("website")), webhookSecret: clean(fd.get("webhookSecret")),
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the details and try again.");
  const d = parsed.data;

  const existing = await getGatewayCreds(uid, d.gateway);
  const secret = d.secret || existing?.secret || "";
  if (secret.length < 6) return fail(`Enter your ${gatewayName(d.gateway)} secret.`);
  if (d.gateway === "razorpay" && !/^rzp_(test|live)_/.test(d.keyId)) return fail("A Razorpay Key ID starts with rzp_test_ or rzp_live_.");
  if (d.gateway === "razorpay" && !d.keyId.startsWith(`rzp_${d.mode}_`)) return fail(`This key is for ${d.mode === "live" ? "test" : "live"} mode — switch the mode toggle to match.`);
  if (d.gateway === "paytm" && secret.length !== 16) return fail("A Paytm merchant key is exactly 16 characters.");

  const extra = { website: d.website || existing?.extra.website || undefined, webhookSecret: d.webhookSecret || existing?.extra.webhookSecret || undefined };
  const hasExtra = Object.values(extra).some(Boolean);
  const anyDefault = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_merchant_gateways WHERE eb_vendor_id = ? AND is_default = 1 AND gateway <> ?", [uid, d.gateway]);
  await exec(
    `INSERT INTO sky_merchant_gateways (eb_vendor_id, gateway, mode, key_id, secret_enc, extra_enc, secret_last4, webhook_token, status, is_default)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'saved', ?)
     ON DUPLICATE KEY UPDATE mode = VALUES(mode), key_id = VALUES(key_id), secret_enc = VALUES(secret_enc), extra_enc = VALUES(extra_enc),
       secret_last4 = VALUES(secret_last4), status = 'saved', verified_at = NULL, last_error = NULL`,
    [uid, d.gateway, d.mode, d.keyId, encryptSecret(secret), hasExtra ? encryptSecret(JSON.stringify(extra)) : null, secret.slice(-4), randomBytes(16).toString("hex"), Number(anyDefault?.n ?? 0) === 0 ? 1 : 0],
  );

  const r = await applyVerification(uid, { gateway: d.gateway, mode: d.mode, keyId: d.keyId, secret, extra });
  revalidatePath("/engine/gateways");
  if (r.status === "invalid") return fail(r.message);
  return ok(r.status === "verified" ? `${gatewayName(d.gateway)} connected and verified.` : `${gatewayName(d.gateway)} saved — not verified yet. ${r.message}`);
}

const idSchema = z.enum(["razorpay", "cashfree", "paytm"]);

export async function verifyGatewayAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  if (!await allowShared(`gw-verify:${uid}`, 20, 60 * 60 * 1000)) return fail("Too many checks. Please try again in a little while.");
  const g = idSchema.safeParse(clean(fd.get("gateway")));
  if (!g.success) return fail("Unknown gateway.");
  const creds = await getGatewayCreds(uid, g.data);
  if (!creds) return fail("Connect this gateway first.");
  const r = await applyVerification(uid, creds);
  revalidatePath("/engine/gateways");
  return r.status === "verified" ? ok(r.message) : fail(r.message);
}

export async function setDefaultGatewayAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  if (!(await ownGatewayAllowed(uid))) return fail("Using your own payment gateway needs the Summit plan or higher.");
  const g = idSchema.safeParse(clean(fd.get("gateway")));
  if (!g.success) return fail("Unknown gateway.");
  const row = await one<{ id: number }>("SELECT id FROM sky_merchant_gateways WHERE eb_vendor_id = ? AND gateway = ?", [uid, g.data]);
  if (!row) return fail("Connect this gateway first.");
  await exec("UPDATE sky_merchant_gateways SET is_default = (gateway = ?) WHERE eb_vendor_id = ?", [g.data, uid]);
  revalidatePath("/engine/gateways");
  return ok(`${gatewayName(g.data)} is now your default gateway.`);
}

export async function disconnectGatewayAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const g = idSchema.safeParse(clean(fd.get("gateway")));
  if (!g.success) return fail("Unknown gateway.");
  await exec("DELETE FROM sky_merchant_gateways WHERE eb_vendor_id = ? AND gateway = ?", [uid, g.data]);
  // keep exactly one default if any gateway is left
  await exec("UPDATE sky_merchant_gateways SET is_default = 1 WHERE eb_vendor_id = ? AND NOT EXISTS (SELECT 1 FROM (SELECT 1 FROM sky_merchant_gateways WHERE eb_vendor_id = ? AND is_default = 1) x) ORDER BY id LIMIT 1", [uid, uid]);
  revalidatePath("/engine/gateways");
  return ok(`${gatewayName(g.data)} disconnected.`);
}

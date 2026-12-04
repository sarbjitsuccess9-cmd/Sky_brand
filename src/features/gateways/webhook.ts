import "server-only";
import { exec } from "@/lib/db";
import { ADAPTERS } from "./adapters";
import { getCredsByToken } from "./queries";
import type { GatewayId } from "./types";

/** Shared webhook handler: finds the merchant by the URL token, verifies the signature, records the payment result. Never logs bodies or secrets. */
export async function handleGatewayWebhook(gateway: GatewayId, req: Request): Promise<Response> {
  const token = new URL(req.url).searchParams.get("k") ?? "";
  const found = await getCredsByToken(gateway, token);
  if (!found) return new Response("unknown", { status: 404 });
  const raw = await req.text();
  if (raw.length > 200_000) return new Response("too large", { status: 413 });
  const ev = ADAPTERS[gateway].verifyWebhook(found.creds, raw, req.headers);
  if (!ev.ok) return new Response("bad signature", { status: 400 });
  if (ev.orderId && (ev.paid || ev.failed)) {
    if (ev.paid) {
      await exec("UPDATE sky_gateway_orders SET status = 'paid', gateway_payment_id = COALESCE(?, gateway_payment_id), paid_at = COALESCE(paid_at, NOW()) WHERE eb_vendor_id = ? AND gateway = ? AND gateway_order_id = ?", [ev.paymentId ?? null, found.uid, gateway, ev.orderId]);
    } else {
      await exec("UPDATE sky_gateway_orders SET status = 'failed' WHERE eb_vendor_id = ? AND gateway = ? AND gateway_order_id = ? AND status = 'created'", [found.uid, gateway, ev.orderId]);
    }
  }
  return new Response("ok");
}

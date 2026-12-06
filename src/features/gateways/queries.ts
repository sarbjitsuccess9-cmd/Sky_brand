import "server-only";
import { ownGatewayAllowed } from "./access";
import { one, query } from "@/lib/db";
import { decryptSecret } from "./crypto";
import type { Creds } from "./adapters/types";
import type { GatewayId, GatewayMode, GatewayStatus, GatewayView } from "./types";

type Row = {
  id: number;
  eb_vendor_id: number;
  gateway: GatewayId;
  mode: GatewayMode;
  key_id: string;
  secret_enc: string;
  extra_enc: string | null;
  secret_last4: string;
  webhook_token: string;
  status: GatewayStatus;
  last_error: string | null;
  is_default: number;
  verified_at: string | null;
};

const mask = (s: string) => (s.length <= 4 ? "••••" : `••••${s.slice(-4)}`);

/** Safe-for-the-browser view of the business's gateways (no secrets). */
export async function listGateways(uid: number): Promise<GatewayView[]> {
  const rows = await query<Row>("SELECT * FROM sky_merchant_gateways WHERE eb_vendor_id = ? ORDER BY id", [uid]);
  return rows.map((r) => {
    const extra = r.extra_enc ? parseExtra(r.extra_enc) : {};
    return {
      gateway: r.gateway,
      mode: r.mode,
      keyMasked: mask(r.key_id),
      secretMasked: r.secret_last4 ? `••••••••${r.secret_last4}` : "••••••••",
      status: r.status,
      lastError: r.last_error,
      isDefault: r.is_default === 1,
      verifiedAt: r.verified_at,
      webhookToken: r.webhook_token,
      hasWebhookSecret: Boolean(extra.webhookSecret),
      website: extra.website ?? null,
    };
  });
}

function parseExtra(enc: string): Creds["extra"] {
  const plain = decryptSecret(enc);
  if (!plain) return {};
  try {
    return JSON.parse(plain) as Creds["extra"];
  } catch {
    return {};
  }
}

function toCreds(r: Row): Creds | null {
  const secret = decryptSecret(r.secret_enc);
  if (!secret) return null;
  return { gateway: r.gateway, mode: r.mode, keyId: r.key_id, secret, extra: r.extra_enc ? parseExtra(r.extra_enc) : {} };
}

/** Decrypted credentials — server only, never pass the result to a client component. */
export async function getGatewayCreds(uid: number, gateway: GatewayId): Promise<Creds | null> {
  const r = await one<Row>("SELECT * FROM sky_merchant_gateways WHERE eb_vendor_id = ? AND gateway = ?", [uid, gateway]);
  return r ? toCreds(r) : null;
}

/** The business's default gateway that can take payments (verified or saved; not rejected). */
export async function getDefaultGatewayCreds(uid: number): Promise<Creds | null> {
  // Below Summit the store's own gateway is paused (checkout falls back to Sky's checkout / cash on delivery).
  if (!(await ownGatewayAllowed(uid))) return null;
  const r = await one<Row>(
    "SELECT * FROM sky_merchant_gateways WHERE eb_vendor_id = ? AND status <> 'invalid' ORDER BY is_default DESC, status = 'verified' DESC, id LIMIT 1",
    [uid],
  );
  return r ? toCreds(r) : null;
}

/** Webhook lookup by the unguessable token in the URL. */
export async function getCredsByToken(gateway: GatewayId, token: string): Promise<{ uid: number; creds: Creds } | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const r = await one<Row>("SELECT * FROM sky_merchant_gateways WHERE gateway = ? AND webhook_token = ?", [gateway, token]);
  const creds = r ? toCreds(r) : null;
  return r && creds ? { uid: r.eb_vendor_id, creds } : null;
}

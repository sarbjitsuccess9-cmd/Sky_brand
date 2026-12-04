import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

// AES-256-GCM for merchant gateway secrets. Key: GATEWAY_ENCRYPTION_KEY, else derived from SESSION_SECRET.
// Format: v1.<iv>.<tag>.<ciphertext> (base64url). A fresh random IV per value. Never log inputs or outputs.
let cached: Buffer | null = null;
function key(): Buffer {
  if (cached) return cached;
  const material = process.env.GATEWAY_ENCRYPTION_KEY || process.env.SESSION_SECRET || "dev-only-insecure-secret-change-me";
  if (!process.env.GATEWAY_ENCRYPTION_KEY && !process.env.SESSION_SECRET && process.env.NODE_ENV === "production") {
    throw new Error("Set GATEWAY_ENCRYPTION_KEY or SESSION_SECRET");
  }
  cached = scryptSync(material, "sky-brand-merchant-gateways-v1", 32);
  return cached;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptSecret(blob: string): string | null {
  try {
    const [v, iv, tag, ct] = blob.split(".");
    if (v !== "v1" || !iv || !tag || !ct) return null;
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// AES-256-GCM for Aadhaar / PAN. Key = sha256 of FUNDING_ENCRYPTION_KEY (preferred) or SESSION_SECRET.
// Output format: "v1.<iv>.<tag>.<ciphertext>" (base64url). Nothing in the UI or logs ever receives the decrypted value;
// decryptSensitive() exists for a future lender integration and must only be called server-side.

function key(): Buffer {
  const secret = process.env.FUNDING_ENCRYPTION_KEY || process.env.SESSION_SECRET || "dev-only-insecure-secret-change-me";
  if (process.env.NODE_ENV === "production" && !process.env.FUNDING_ENCRYPTION_KEY && !process.env.SESSION_SECRET) {
    throw new Error("Set FUNDING_ENCRYPTION_KEY or SESSION_SECRET");
  }
  return createHash("sha256").update(`sky-funding-v1:${secret}`).digest();
}

export function encryptSensitive(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptSensitive(blob: string): string {
  const [v, iv, tag, data] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Unsupported ciphertext");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
}

export const maskAadhaar = (digits: string) => `XXXX XXXX ${digits.slice(-4)}`;
export const maskPan = (pan: string) => `XXXXXX${pan.slice(-4)}`;

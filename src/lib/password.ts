import "server-only";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

/**
 * Checks a password against a stored hash.
 * Accepts bcrypt (new app) and 32-char MD5 (legacy PHP rows). `needsRehash` = upgrade the row to bcrypt.
 */
export async function verifyPassword(plain: string, stored: string | null | undefined) {
  if (!stored) return { ok: false, needsRehash: false };
  if (stored.startsWith("$2")) return { ok: await bcrypt.compare(plain, stored), needsRehash: false };
  if (/^[a-f0-9]{32}$/i.test(stored)) {
    const ok = createHash("md5").update(plain).digest("hex") === stored.toLowerCase();
    return { ok, needsRehash: ok };
  }
  return { ok: false, needsRehash: false };
}

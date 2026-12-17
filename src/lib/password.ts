import "server-only";
import bcrypt from "bcryptjs";
import { createHash, timingSafeEqual } from "node:crypto";

// Cost 12 (~4x the work of the old 10) for every NEW hash; existing hashes keep verifying and are not rewritten (the PHP system shares these tables).
const BCRYPT_COST = 12;

/** bcrypt with PHP's "$2y$" prefix, so PHP password_verify() accepts hashes written by this app too. */
export async function hashPassword(plain: string): Promise<string> {
  return (await bcrypt.hash(plain, BCRYPT_COST)).replace(/^\$2[ab]\$/, () => "$2y$");
}

// Off by default: the PHP app shares these tables and may still compare md5() itself, so signing in here must not
// rewrite a legacy hash. Set LEGACY_PASSWORD_UPGRADE=1 once the PHP logins use password_verify().
const upgradeLegacy = () => process.env.LEGACY_PASSWORD_UPGRADE === "1";

/**
 * Checks a password against a stored hash.
 * Accepts bcrypt — $2a$/$2b$ from this app and $2y$ from PHP password_hash() — plus legacy unsalted
 * MD5 (32 hex) and SHA-1 (40 hex) rows from the PHP system. `needsRehash` = upgrade the row to bcrypt.
 */
export async function verifyPassword(plain: string, stored: string | null | undefined) {
  if (!stored) return { ok: false, needsRehash: false };
  if (stored.startsWith("$2")) return { ok: await bcrypt.compare(plain, stored), needsRehash: false };
  const legacy = /^[a-f0-9]{32}$/i.test(stored) ? "md5" : /^[a-f0-9]{40}$/i.test(stored) ? "sha1" : null;
  if (legacy) {
    const a = Buffer.from(createHash(legacy).update(plain).digest("hex"));
    const b = Buffer.from(stored.toLowerCase());
    const ok = a.length === b.length && timingSafeEqual(a, b);
    return { ok, needsRehash: ok && upgradeLegacy() };
  }
  return { ok: false, needsRehash: false };
}

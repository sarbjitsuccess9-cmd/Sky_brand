import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { exec, one } from "@/lib/db";
import { decryptSensitive, encryptSensitive } from "@/features/funding/crypto";

/** RFC 6238 TOTP (SHA-1, 6 digits, 30 s) with a ±1 step window. Secrets are AES-GCM encrypted at rest; each step can be used once. */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function b32encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function b32decode(s: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of s.replace(/=+$/, "").toUpperCase()) {
    const i = B32.indexOf(c);
    if (i < 0) continue;
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
export function hotp(secret: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const o = h[h.length - 1]! & 15;
  const n = ((h[o]! & 127) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return String(n % 1_000_000).padStart(6, "0");
}
/** Which step (if any) the code matches within ±1 step of `now`. */
export function matchStep(secret: Buffer, code: string, now = Date.now()): number | null {
  const step = Math.floor(now / 30000);
  for (const d of [0, -1, 1]) {
    const a = Buffer.from(hotp(secret, step + d));
    const b = Buffer.from(code.padStart(6, "0"));
    if (a.length === b.length && timingSafeEqual(a, b)) return step + d;
  }
  return null;
}
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function totpEnabled(uid: number): Promise<boolean> {
  const r = await one<{ enabled: number }>("SELECT enabled FROM sky_staff_totp WHERE user_id = ?", [uid]).catch(() => null);
  return r?.enabled === 1;
}

/** Start set-up: a fresh secret (not yet enabled). Returns the otpauth URI + the secret for manual entry — shown once. */
export async function beginTotp(uid: number, label: string) {
  const secret = b32encode(randomBytes(20));
  await exec(
    "INSERT INTO sky_staff_totp (user_id, secret_enc, enabled, last_step) VALUES (?,?,0,0) ON DUPLICATE KEY UPDATE secret_enc = VALUES(secret_enc), enabled = 0, last_step = 0, recovery_json = NULL, confirmed_at = NULL",
    [uid, encryptSensitive(secret)],
  );
  return { secret, uri: `otpauth://totp/${encodeURIComponent(`Sky Brand:${label}`)}?secret=${secret}&issuer=${encodeURIComponent("Sky Brand")}&digits=6&period=30` };
}

/** Confirm set-up with a first code; returns one-time recovery codes (shown once, only hashes are kept). */
export async function confirmTotp(uid: number, code: string): Promise<{ ok: true; recovery: string[] } | { ok: false }> {
  const r = await one<{ secret_enc: string }>("SELECT secret_enc FROM sky_staff_totp WHERE user_id = ?", [uid]);
  if (!r) return { ok: false };
  const step = matchStep(b32decode(decryptSensitive(r.secret_enc)), code.replace(/\s/g, ""));
  if (step === null) return { ok: false };
  const recovery = Array.from({ length: 8 }, () => randomBytes(5).toString("hex"));
  await exec("UPDATE sky_staff_totp SET enabled = 1, last_step = ?, confirmed_at = NOW(), recovery_json = ? WHERE user_id = ?", [step, JSON.stringify(recovery.map(sha)), uid]);
  return { ok: true, recovery };
}

/** Sign-in check: a 6-digit code (each step once) or a one-time recovery code. */
export async function verifyTotp(uid: number, input: string): Promise<boolean> {
  const r = await one<{ secret_enc: string; last_step: number; recovery_json: string | null }>("SELECT secret_enc, last_step, recovery_json FROM sky_staff_totp WHERE user_id = ? AND enabled = 1", [uid]);
  if (!r) return false;
  const code = input.replace(/\s|-/g, "").toLowerCase();
  if (/^\d{6}$/.test(code)) {
    const step = matchStep(b32decode(decryptSensitive(r.secret_enc)), code);
    if (step === null || step <= Number(r.last_step)) return false;
    await exec("UPDATE sky_staff_totp SET last_step = ? WHERE user_id = ? AND last_step < ?", [step, uid, step]);
    return true;
  }
  if (/^[0-9a-f]{10}$/.test(code) && r.recovery_json) {
    const list: string[] = JSON.parse(r.recovery_json);
    const h = sha(code);
    if (!list.includes(h)) return false;
    await exec("UPDATE sky_staff_totp SET recovery_json = ? WHERE user_id = ?", [JSON.stringify(list.filter((x) => x !== h)), uid]);
    return true;
  }
  return false;
}
export async function disableTotp(uid: number) {
  await exec("DELETE FROM sky_staff_totp WHERE user_id = ?", [uid]);
}

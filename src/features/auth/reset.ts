import "server-only";
import { createHash } from "node:crypto";
import { one } from "@/lib/db";
import type { PublicRole } from "./userTypes";

// Reset links carry a random token; only its SHA-256 is stored (sky_password_resets.token_hash).

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function findResetToken(token: string) {
  if (!token || token.length > 100) return null;
  return one<{ id: number; role: PublicRole; user_id: number }>(
    "SELECT id, role, user_id FROM sky_password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() LIMIT 1",
    [sha256(token)],
  );
}

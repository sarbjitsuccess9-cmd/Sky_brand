import "server-only";
import { createHash } from "node:crypto";
import { exec, one, query } from "@/lib/db";

// app_devices (migration 078): one row per push token. A token belongs to whoever registered it last
// (sign out + sign in as someone else on the same phone moves it), so a notification never reaches the previous user.
export const TOPICS = ["orders", "support", "offers"] as const;
export type Topic = (typeof TOPICS)[number];
export type Device = { id: number; user_role: string; user_id: number; platform: "ios" | "android" | "web"; token: string; app_version: string | null; locale: string | null; topics: string; enabled: number; last_seen: string };

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function registerDevice(who: { role: string; id: number }, d: { token: string; platform: "ios" | "android" | "web"; appVersion?: string; locale?: string; topics?: string[] }) {
  const topics = (d.topics ?? [...TOPICS]).filter((t): t is Topic => (TOPICS as readonly string[]).includes(t)).join(",");
  await exec(
    `INSERT INTO app_devices (user_role, user_id, platform, token, token_hash, app_version, locale, topics, enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE user_role = VALUES(user_role), user_id = VALUES(user_id), platform = VALUES(platform), app_version = VALUES(app_version),
       locale = VALUES(locale), topics = VALUES(topics), enabled = 1, last_seen = NOW()`,
    [who.role, who.id, d.platform, d.token, hash(d.token), d.appVersion ?? null, d.locale ?? null, topics],
  );
  return one<Device>("SELECT * FROM app_devices WHERE token_hash = ?", [hash(d.token)]);
}

/** Only the owner can remove a token. */
export async function unregisterDevice(who: { role: string; id: number }, token: string) {
  const r = await exec("DELETE FROM app_devices WHERE token_hash = ? AND user_role = ? AND user_id = ?", [hash(token), who.role, who.id]);
  return r.affectedRows > 0;
}

export const listDevices = (who: { role: string; id: number }) =>
  query<Omit<Device, "token"> & { token_tail: string }>(
    "SELECT id, user_role, user_id, platform, RIGHT(token, 6) AS token_tail, app_version, locale, topics, enabled, last_seen FROM app_devices WHERE user_role = ? AND user_id = ? ORDER BY last_seen DESC",
    [who.role, who.id],
  );

export const devicesFor = (role: string, id: number) =>
  query<Device>("SELECT * FROM app_devices WHERE user_role = ? AND user_id = ? AND enabled = 1", [role, id]);

export const disableTokens = async (tokens: string[]) => {
  for (const t of tokens) await exec("UPDATE app_devices SET enabled = 0 WHERE token_hash = ?", [hash(t)]);
};

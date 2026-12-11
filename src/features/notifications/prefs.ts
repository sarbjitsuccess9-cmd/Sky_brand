import "server-only";
import { exec, one, query } from "@/lib/db";
import { CHANNELS, TOPICS, isTopic, type Channel } from "./types";

// Topic defaults + kill switches, global channel switches, and each member's own choices.

export type TopicRow = {
  topic: string; label: string; description: string; sort_order: number; is_enabled: number; locked: number;
  def_push: number; def_email: number; def_whatsapp: number; def_sms: number;
};
export type UserOpts = { quiet_start: string | null; quiet_end: string | null; digest: "off" | "daily" | "weekly"; lang: string };
export type Prefs = { overrides: Record<string, boolean>; opts: UserOpts };

const TTL = 15_000;
let topicCache: { at: number; rows: TopicRow[] } | null = null;
let settingCache: { at: number; map: Record<string, string> } | null = null;

export async function getTopics(force = false): Promise<TopicRow[]> {
  if (!force && topicCache && Date.now() - topicCache.at < TTL) return topicCache.rows;
  const rows = await query<TopicRow>("SELECT * FROM sky_notification_topics ORDER BY sort_order, topic").catch(() => [] as TopicRow[]);
  topicCache = { at: Date.now(), rows };
  return rows;
}
export async function getTopic(topic: string): Promise<TopicRow | null> {
  const t = isTopic(topic) ? topic : "general";
  return (await getTopics()).find((r) => r.topic === t) ?? null;
}

export async function getNotificationSettings(force = false): Promise<Record<string, string>> {
  if (!force && settingCache && Date.now() - settingCache.at < TTL) return settingCache.map;
  const rows = await query<{ skey: string; svalue: string }>("SELECT skey, svalue FROM sky_notification_settings").catch(() => [] as { skey: string; svalue: string }[]);
  settingCache = { at: Date.now(), map: Object.fromEntries(rows.map((r) => [r.skey, r.svalue])) };
  return settingCache.map;
}
export async function setNotificationSetting(key: string, value: string) {
  await exec("INSERT INTO sky_notification_settings (skey, svalue, updated_at) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue), updated_at = NOW()", [key.slice(0, 60), value.slice(0, 500)]);
  settingCache = null;
}
export const clearPrefCaches = () => {
  topicCache = null;
  settingCache = null;
};

/** Is the channel switched on platform-wide (admin kill switch)? */
export async function channelOn(channel: Channel): Promise<boolean> {
  const s = await getNotificationSettings();
  return (s.master_enabled ?? "1") !== "0" && (s[`channel_${channel}`] ?? (channel === "whatsapp" || channel === "sms" ? "0" : "1")) !== "0";
}

const DEFAULT_OPTS: UserOpts = { quiet_start: null, quiet_end: null, digest: "off", lang: "en" };

export async function getUserPrefs(role: string, id: number): Promise<Prefs> {
  const [rows, opts] = await Promise.all([
    query<{ topic: string; channel: string; enabled: number }>("SELECT topic, channel, enabled FROM sky_notification_prefs WHERE user_role = ? AND user_id = ?", [role, id]).catch(() => []),
    one<UserOpts>("SELECT quiet_start, quiet_end, digest, lang FROM sky_notification_user WHERE user_role = ? AND user_id = ?", [role, id]).catch(() => null),
  ]);
  return { overrides: Object.fromEntries(rows.map((r) => [`${r.topic}|${r.channel}`, !!r.enabled])), opts: opts ?? DEFAULT_OPTS };
}

/** The topic default for one channel. */
export const topicDefault = (t: TopicRow, c: Channel): boolean => Boolean(c === "push" ? t.def_push : c === "email" ? t.def_email : c === "whatsapp" ? t.def_whatsapp : t.def_sms);

/** Member choice wins over the topic default; locked topics ignore a "no" on push/email (security alerts must arrive). */
export function wants(t: TopicRow, p: Prefs, c: Channel): boolean {
  const mine = p.overrides[`${t.topic}|${c}`];
  if (t.locked && (c === "push" || c === "email")) return mine ?? true;
  return mine ?? topicDefault(t, c);
}

/** True when `now` (India time) falls inside the member's quiet hours. */
export function inQuietHours(o: Pick<UserOpts, "quiet_start" | "quiet_end">, nowMs = Date.now()): boolean {
  if (!o.quiet_start || !o.quiet_end) return false;
  const ist = new Date(nowMs + 5.5 * 3600_000);
  const cur = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const m = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const a = m(o.quiet_start);
  const b = m(o.quiet_end);
  if (a === b) return false;
  return a < b ? cur >= a && cur < b : cur >= a || cur < b;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export async function saveUserPrefs(role: string, id: number, input: { matrix: Record<string, boolean>; quiet_start?: string; quiet_end?: string; digest?: string; lang?: string }) {
  const topics = await getTopics();
  const ok = new Set(topics.map((t) => t.topic));
  for (const [k, v] of Object.entries(input.matrix)) {
    const [topic, channel] = k.split("|");
    if (!topic || !ok.has(topic) || !(CHANNELS as readonly string[]).includes(channel ?? "")) continue;
    await exec(
      "INSERT INTO sky_notification_prefs (user_role, user_id, topic, channel, enabled) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), updated_at = NOW()",
      [role, id, topic, channel, v ? 1 : 0],
    );
  }
  const qs = input.quiet_start && HHMM.test(input.quiet_start) && input.quiet_end && HHMM.test(input.quiet_end) ? input.quiet_start : null;
  const qe = qs ? input.quiet_end! : null;
  const digest = input.digest === "daily" || input.digest === "weekly" ? input.digest : "off";
  const lang = /^[a-z]{2}(-[A-Z]{2})?$/.test(input.lang ?? "") ? input.lang! : "en";
  await exec(
    `INSERT INTO sky_notification_user (user_role, user_id, quiet_start, quiet_end, digest, lang) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE quiet_start = VALUES(quiet_start), quiet_end = VALUES(quiet_end), digest = VALUES(digest), lang = VALUES(lang)`,
    [role, id, qs, qe, digest, lang],
  );
}

export const knownTopic = (t: string | undefined): string => (isTopic(t) ? t : "general");
export { TOPICS };

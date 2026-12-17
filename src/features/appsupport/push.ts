import "server-only";
import { safePath } from "@/lib/safeRedirect";
import { readFileSync } from "node:fs";
import { SignJWT, importPKCS8 } from "jose";
import { exec, query } from "@/lib/db";
import { devicesFor, disableTokens, type Device } from "./devices";
import { unreadCount } from "./notifications";

/**
 * Notify one or more members: ALWAYS stores the notification in the app inbox (sky_notifications); then pushes it to their
 * registered phones when Firebase credentials exist, otherwise logs to the server console.
 *
 *   import { sendPush } from "@/features/appsupport/push";
 *   await sendPush({ role: "customer", id: order.client_id }, { title: "Order shipped", body: "SKY123 is on its way", link: "/account/orders/SKY123", topic: "orders" });
 *
 * Never throws: a push problem must not break the order / chat flow that called it.
 * Credentials (never commit them) — Firebase Console → Project settings → Service accounts → Generate new private key:
 *   FCM_SERVICE_ACCOUNT_PATH=/secure/path/firebase-adminsdk.json     (or)
 *   FCM_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'  (raw JSON or base64)
 * The legacy FCM_SERVER_KEY API was shut down by Google in 2024, so it cannot be used; the HTTP v1 API below is the only way.
 */
export type PushTarget = { role: string; id: number };
export type PushMessage = { title: string; body?: string; link?: string; topic?: "orders" | "support" | "offers" | "account" | "general" };
export type PushResult = { stored: number; pushed: number; failed: number; mode: "fcm" | "console" };

type ServiceAccount = { project_id: string; client_email: string; private_key: string };
let sa: ServiceAccount | null | undefined;

function serviceAccount(): ServiceAccount | null {
  if (sa !== undefined) return sa;
  sa = null;
  try {
    let raw = process.env.FCM_SERVICE_ACCOUNT_JSON?.trim();
    if (raw && !raw.startsWith("{")) raw = Buffer.from(raw, "base64").toString("utf8");
    if (!raw && process.env.FCM_SERVICE_ACCOUNT_PATH) raw = readFileSync(process.env.FCM_SERVICE_ACCOUNT_PATH, "utf8");
    if (raw) {
      const j = JSON.parse(raw) as ServiceAccount;
      if (j.project_id && j.client_email && j.private_key) sa = j;
    }
  } catch (e) {
    console.error("[push] could not read the Firebase service account:", (e as Error).message);
  }
  return sa;
}
export const pushConfigured = () => Boolean(serviceAccount());

let cached: { token: string; exp: number } | null = null;
/** OAuth2 access token for FCM: sign a JWT with the service-account key (RS256) and exchange it at Google. Cached ~55 min. */
async function accessToken(a: ServiceAccount): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const key = await importPKCS8(a.private_key, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(a.client_email)
    .setSubject(a.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("55m")
    .sign(key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const j = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !j.access_token) throw new Error(`token exchange failed: ${j.error_description ?? res.status}`);
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3300) * 1000 };
  return cached.token;
}

async function fcmSend(a: ServiceAccount, d: Device, m: Required<Pick<PushMessage, "title" | "body" | "link">> & { badge: number; id: number }): Promise<"ok" | "dead" | "error"> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(a)}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token: d.token,
        notification: { title: m.title, body: m.body },
        data: { link: m.link, id: String(m.id) },
        android: { priority: "HIGH", notification: { channel_id: "sky_default", click_action: "OPEN_APP" } },
        apns: { payload: { aps: { sound: "default", badge: m.badge } } },
      },
    }),
  });
  if (res.ok) return "ok";
  const txt = await res.text();
  if (res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT.*token/i.test(txt)) return "dead"; // app uninstalled / token rotated
  console.error("[push] FCM error", res.status, txt.slice(0, 300));
  return "error";
}

const clean = (link?: string) => (link ? safePath(link, "").slice(0, 300) : "");

/** Device opt-in group a topic belongs to (devices store `orders,support,offers`); other topics always go out. */
const DEVICE_GROUP: Record<string, "orders" | "support" | "offers"> = { orders: "orders", payments: "orders", support: "support", messages: "support", offers: "offers" };

export type PushOutcome = { mode: "fcm" | "console"; status: "sent" | "failed" | "skipped"; ok: number; failed: number; note?: string };

/**
 * Pushes an ALREADY STORED inbox row (sky_notifications.id) to the member's registered phones and records push_status.
 * Used by sendPush() below and by the notification engine (src/features/notifications) so there is one FCM code path.
 */
export async function pushStored(t: PushTarget, notificationId: number, m: { title: string; body: string; link: string; topic: string }): Promise<PushOutcome> {
  const a = serviceAccount();
  const group = DEVICE_GROUP[m.topic];
  // orders/support/offers follow the member's opt-in; account + everything else always goes out
  const devices = (await devicesFor(t.role, t.id)).filter((d) => !group || d.topics.split(",").includes(group));
  if (!a) {
    console.log(`[push:console] → ${t.role}#${t.id} (${devices.length} device${devices.length === 1 ? "" : "s"}) "${m.title}" ${m.body} ${m.link}`);
    return { mode: "console", status: "skipped", ok: 0, failed: 0, note: "Firebase is not configured — logged to the server console" };
  }
  if (!devices.length) {
    await exec("UPDATE sky_notifications SET push_status = 'skipped' WHERE id = ?", [notificationId]);
    return { mode: "fcm", status: "skipped", ok: 0, failed: 0, note: "no registered device" };
  }
  const badge = await unreadCount(t);
  const dead: string[] = [];
  let ok = 0;
  let failed = 0;
  for (const d of devices) {
    try {
      const r = await fcmSend(a, d, { title: m.title, body: m.body, link: m.link, badge, id: notificationId });
      if (r === "ok") ok++;
      else if (r === "dead") dead.push(d.token);
      else failed++;
    } catch (e) {
      failed++;
      console.error("[push] send failed:", (e as Error).message);
    }
  }
  if (dead.length) await disableTokens(dead);
  await exec("UPDATE sky_notifications SET push_status = ? WHERE id = ?", [ok ? "sent" : "failed", notificationId]);
  return { mode: "fcm", status: ok ? "sent" : "failed", ok, failed };
}

export async function sendPush(target: PushTarget | PushTarget[], msg: PushMessage): Promise<PushResult> {
  const targets = (Array.isArray(target) ? target : [target]).filter((t) => t.id > 0).slice(0, 5000);
  const topic = msg.topic ?? "general";
  const out: PushResult = { stored: 0, pushed: 0, failed: 0, mode: "console" };
  try {
    out.mode = serviceAccount() ? "fcm" : "console";
    const title = msg.title.slice(0, 160);
    const body = (msg.body ?? "").slice(0, 500);
    const link = clean(msg.link);
    for (const t of targets) {
      const ins = await exec("INSERT INTO sky_notifications (user_role, user_id, topic, title, body, link) VALUES (?, ?, ?, ?, ?, ?)", [t.role, t.id, topic, title, body, link]);
      out.stored++;
      const r = await pushStored(t, ins.insertId, { title, body, link, topic });
      out.pushed += r.ok;
      out.failed += r.failed;
    }
  } catch (e) {
    console.error("[push] sendPush failed:", (e as Error).message);
  }
  return out;
}

/** Everyone who has the app installed with a given topic on (e.g. a broadcast offer). Admin tools use this. */
export async function audienceFor(topic: "orders" | "support" | "offers", limit = 5000): Promise<PushTarget[]> {
  return query<PushTarget>(
    "SELECT DISTINCT user_role AS role, user_id AS id FROM app_devices WHERE enabled = 1 AND FIND_IN_SET(?, topics) > 0 LIMIT ?",
    [topic, limit],
  );
}

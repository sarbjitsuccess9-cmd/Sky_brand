import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { exec, one, query } from "@/lib/db";
import { env } from "@/lib/env";
import { flag } from "@/features/admin/flags";
import { decryptSecret, encryptSecret } from "@/features/gateways/crypto";
import { matchPattern } from "./conditions";
import { redactDeep } from "./ai/redact";

/**
 * OUTBOUND WEBHOOKS — signed POSTs to endpoints configured in Admin → Automation → Webhooks.
 * Each delivery is a row in sky_webhook_deliveries with the exact body that was signed (PII-redacted: e-mails/phones/ID numbers become placeholders).
 * Headers:  X-Sky-Event · X-Sky-Delivery (id) · X-Sky-Timestamp (unix s) · X-Sky-Signature: t=<ts>,v1=<hex HMAC-SHA256(secret, `${ts}.${body}`)>
 * Verify on the receiver: recompute HMAC over `${t}.${rawBody}` with your secret, compare in constant time, reject if |now - t| > 5 min.
 * Retries with back-off: 1 min, 5 min, 30 min, 2 h, 6 h → then `dead` (can be re-sent by hand). A 2xx = delivered.
 * Private / local addresses are refused in production (SSRF guard); in development they are allowed so you can test with a local receiver.
 */
export type EndpointRow = { id: number; name: string; url: string; secret_enc: string; event_pattern: string; enabled: number; fail_streak: number; last_status: string | null; last_at: string | null; created_at: string };

const BACKOFF_MIN = [1, 5, 30, 120, 360];
export const MAX_ATTEMPTS = BACKOFF_MIN.length + 1;

export const newSecret = () => `whsec_${randomBytes(24).toString("base64url")}`;
export const sealSecret = (s: string) => encryptSecret(s);

export function signBody(secret: string, ts: number, body: string): string {
  return `t=${ts},v1=${createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex")}`;
}

function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) return ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80") || ip.startsWith("::ffff:127.") || ip.startsWith("::ffff:10.") || ip.startsWith("::ffff:192.168.");
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168) || (a === 100 && b! >= 64 && b! <= 127);
}

/** Validates an endpoint URL; returns an error string or null. */
export async function checkUrl(raw: string): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "That is not a valid URL.";
  }
  if (!["https:", "http:"].includes(u.protocol)) return "Use an http(s) address.";
  if (env.isProd && u.protocol !== "https:") return "Production webhooks must use https.";
  if (u.username || u.password) return "Remove the user name / password from the URL.";
  if (env.isProd) {
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return "Local addresses are not allowed.";
    try {
      const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
      if (addrs.some((a) => privateIp(a.address))) return "That address points inside a private network.";
    } catch {
      return "We could not find that host.";
    }
  }
  return null;
}

export type DeliveryOut = { ok: boolean; status: number | null; ms: number; error?: string; snippet?: string };

/** One HTTP attempt for a delivery row. Updates the row + endpoint health. Never throws. */
export async function attemptDelivery(deliveryId: number): Promise<DeliveryOut> {
  const d = await one<{ id: number; endpoint_id: number; event_type: string; body: string; attempts: number; is_test: number; status: string }>("SELECT id, endpoint_id, event_type, body, attempts, is_test, status FROM sky_webhook_deliveries WHERE id = ?", [deliveryId]);
  if (!d || d.status === "ok") return { ok: false, status: null, ms: 0, error: "Nothing to send" };
  const ep = await one<EndpointRow>("SELECT * FROM sky_webhook_endpoints WHERE id = ?", [d.endpoint_id]);
  const fail = async (error: string, code: number | null, ms: number, snippet?: string): Promise<DeliveryOut> => {
    const attempts = d.attempts + 1;
    const dead = attempts >= MAX_ATTEMPTS;
    const wait = BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)]!;
    await exec(
      `UPDATE sky_webhook_deliveries SET attempts = ?, status = ?, response_code = ?, response_snippet = ?, error = ?, duration_ms = ?, last_attempt_at = NOW(), next_attempt_at = ${dead ? "NULL" : "NOW() + INTERVAL ? MINUTE"} WHERE id = ?`,
      dead ? [attempts, "dead", code, snippet ?? null, error.slice(0, 300), ms, d.id] : [attempts, "failed", code, snippet ?? null, error.slice(0, 300), ms, wait, d.id],
    );
    if (ep) await exec("UPDATE sky_webhook_endpoints SET fail_streak = fail_streak + 1, last_status = 'failed', last_at = NOW() WHERE id = ?", [ep.id]);
    return { ok: false, status: code, ms, error, snippet };
  };
  if (!ep) return fail("Endpoint was deleted", null, 0);
  if (!ep.enabled && !d.is_test) return fail("Endpoint is switched off", null, 0);
  const secret = decryptSecret(ep.secret_enc);
  if (!secret) return fail("Signing secret could not be read", null, 0);
  const bad = await checkUrl(ep.url);
  if (bad) return fail(bad, null, 0);
  const ts = Math.floor(Date.now() / 1000);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  const t0 = Date.now();
  try {
    const res = await fetch(ep.url, {
      method: "POST",
      redirect: "manual",
      signal: ctrl.signal,
      headers: { "content-type": "application/json", "user-agent": "SkyBrand-Webhooks/1", "x-sky-event": d.event_type, "x-sky-delivery": String(d.id), "x-sky-timestamp": String(ts), "x-sky-signature": signBody(secret, ts, d.body), ...(d.is_test ? { "x-sky-test": "1" } : {}) },
      body: d.body,
    });
    const text = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 280);
    const ms = Date.now() - t0;
    if (res.status >= 200 && res.status < 300) {
      await exec("UPDATE sky_webhook_deliveries SET attempts = ?, status = 'ok', response_code = ?, response_snippet = ?, error = NULL, duration_ms = ?, last_attempt_at = NOW(), next_attempt_at = NULL WHERE id = ?", [d.attempts + 1, res.status, text || null, ms, d.id]);
      await exec("UPDATE sky_webhook_endpoints SET fail_streak = 0, last_status = 'ok', last_at = NOW() WHERE id = ?", [ep.id]);
      return { ok: true, status: res.status, ms, snippet: text };
    }
    return fail(`Receiver answered ${res.status}`, res.status, ms, text);
  } catch (e) {
    return fail((e as Error)?.name === "AbortError" ? "Timed out after 8 s" : `Could not connect (${String((e as Error)?.message ?? e).slice(0, 100)})`, null, Date.now() - t0);
  } finally {
    clearTimeout(timer);
  }
}

/** Creates a delivery row for one endpoint and tries it once now. */
export async function sendToEndpoint(endpointId: number, type: string, envelope: Record<string, unknown>, opts: { eventId?: number | null; test?: boolean; attemptNow?: boolean } = {}): Promise<{ deliveryId: number; result?: DeliveryOut }> {
  const safe = redactDeep(envelope).value;
  const body = JSON.stringify(safe);
  const ins = await exec("INSERT INTO sky_webhook_deliveries (endpoint_id, event_id, event_type, body, is_test, next_attempt_at) VALUES (?,?,?,?,?, NOW())", [endpointId, opts.eventId ?? null, type.slice(0, 80), body, opts.test ? 1 : 0]);
  if (opts.attemptNow === false) return { deliveryId: ins.insertId };
  return { deliveryId: ins.insertId, result: await attemptDelivery(ins.insertId) };
}

export const eventEnvelope = (type: string, payload: Record<string, unknown>, actor: { role: string; id: number } | null, eventId: number | null) => ({
  id: eventId ? `evt_${eventId}` : `evt_test_${Date.now()}`,
  type,
  created: new Date().toISOString(),
  actor,
  data: payload,
});

/** Endpoints that subscribed (by pattern) to this event get it. Switched off by feature flag `webhooks_out`. */
export async function fanOutEvent(eventId: number, type: string, payload: Record<string, unknown>, actor: { role: string; id: number } | null): Promise<number> {
  if (!(await flag("webhooks_out", true))) return 0;
  const eps = await query<EndpointRow>("SELECT * FROM sky_webhook_endpoints WHERE enabled = 1 AND event_pattern <> ''").catch(() => []);
  let n = 0;
  for (const ep of eps) {
    if (!matchPattern(ep.event_pattern, type)) continue;
    await sendToEndpoint(ep.id, type, eventEnvelope(type, payload, actor, eventId), { eventId });
    n++;
  }
  return n;
}

/** Scheduler: retry every delivery that is due. */
export async function retryDueDeliveries(limit = 40): Promise<number> {
  if (!(await flag("webhooks_out", true))) return 0;
  const due = await query<{ id: number }>("SELECT id FROM sky_webhook_deliveries WHERE status IN ('pending','failed') AND next_attempt_at IS NOT NULL AND next_attempt_at <= NOW() ORDER BY next_attempt_at LIMIT ?", [limit]);
  let n = 0;
  for (const d of due) {
    await attemptDelivery(d.id);
    n++;
  }
  return n;
}

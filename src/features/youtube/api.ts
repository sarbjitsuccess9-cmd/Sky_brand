import "server-only";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { env, googleEnabled } from "@/lib/env";
import { decryptSecret } from "@/features/gateways/crypto";

// Thin client for the YouTube Data API v3 (OAuth refresh + resumable upload). The three base URLs can be overridden
// (YOUTUBE_OAUTH_BASE / YOUTUBE_API_BASE / YOUTUBE_UPLOAD_BASE) so the flow can be tested against a local mock server.
export const OAUTH_AUTH = process.env.YOUTUBE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth";
const OAUTH_TOKEN = `${process.env.YOUTUBE_OAUTH_BASE || "https://oauth2.googleapis.com"}/token`;
const API = process.env.YOUTUBE_API_BASE || "https://www.googleapis.com/youtube/v3";
const UPLOAD = process.env.YOUTUBE_UPLOAD_BASE || "https://www.googleapis.com/upload/youtube/v3";
export const YT_SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"];
export const CHUNK = 8 * 1024 * 1024; // must be a multiple of 256 KiB

export const youtubeConfigured = () => googleEnabled();
export const redirectUri = () => `${env.appUrl}/api/youtube/callback`;

export class YouTubeError extends Error {}

type TokenReply = { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };

async function tokenCall(body: Record<string, string>): Promise<TokenReply> {
  const r = await fetch(OAUTH_TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: env.google.clientId, client_secret: env.google.clientSecret, ...body }), cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as TokenReply;
  if (!r.ok) throw new YouTubeError(j.error === "invalid_grant" ? "Google says the connection was revoked or expired. Connect the channel again." : `Google sign-in failed (${j.error ?? r.status}).`);
  return j;
}

export const exchangeCode = (code: string) => tokenCall({ code, grant_type: "authorization_code", redirect_uri: redirectUri() });

export async function accessTokenFrom(refreshEnc: string): Promise<string> {
  const refresh = decryptSecret(refreshEnc);
  if (!refresh) throw new YouTubeError("The saved connection can't be read any more (the encryption key changed). Connect the channel again.");
  const j = await tokenCall({ refresh_token: refresh, grant_type: "refresh_token" });
  if (!j.access_token) throw new YouTubeError("Google did not return an access token.");
  return j.access_token;
}

/** The channel the signed-in Google account owns (id + title). */
export async function myChannel(accessToken: string): Promise<{ id: string; title: string } | null> {
  const r = await fetch(`${API}/channels?part=snippet&mine=true`, { headers: { authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  if (!r.ok) throw new YouTubeError(`Could not read the channel (${r.status}). Is the YouTube Data API v3 enabled for this Google project?`);
  const j = (await r.json()) as { items?: { id: string; snippet?: { title?: string } }[] };
  const c = j.items?.[0];
  return c ? { id: c.id, title: c.snippet?.title ?? "YouTube channel" } : null;
}

export type UploadMeta = { title: string; description: string; tags: string[]; privacy: "public" | "unlisted" | "private"; categoryId: string; language: string };

/** Resumable upload straight from disk, 8 MiB at a time. Calls onProgress with bytes sent. Returns the new video id. */
export async function uploadVideo(accessToken: string, file: string, mime: string, meta: UploadMeta, onProgress?: (n: number) => void): Promise<string> {
  const size = (await stat(file)).size;
  const init = await fetch(`${UPLOAD}/videos?uploadType=resumable&part=snippet,status`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json; charset=UTF-8", "x-upload-content-length": String(size), "x-upload-content-type": mime },
    body: JSON.stringify({
      snippet: { title: meta.title, description: meta.description, tags: meta.tags, categoryId: meta.categoryId, defaultLanguage: meta.language, defaultAudioLanguage: meta.language },
      status: { privacyStatus: meta.privacy, selfDeclaredMadeForKids: false, embeddable: true },
    }),
    cache: "no-store",
  });
  if (!init.ok) throw new YouTubeError(await apiMessage(init, "YouTube refused to start the upload"));
  const session = init.headers.get("location");
  if (!session) throw new YouTubeError("YouTube did not return an upload address.");

  let sent = 0;
  while (sent < size) {
    const end = Math.min(sent + CHUNK, size) - 1;
    const buf = await readRange(file, sent, end);
    const r = await fetch(session, { method: "PUT", headers: { "content-length": String(buf.length), "content-range": `bytes ${sent}-${end}/${size}`, "content-type": mime }, body: new Uint8Array(buf), cache: "no-store" });
    if (r.status === 308) { // chunk accepted, more to come; trust the server's own count
      const range = r.headers.get("range"); // "bytes=0-8388607"
      const m = range && /-(\d+)$/.exec(range);
      sent = m ? Number(m[1]) + 1 : end + 1;
      onProgress?.(sent);
      continue;
    }
    if (r.ok) {
      const j = (await r.json().catch(() => ({}))) as { id?: string };
      if (!j.id) throw new YouTubeError("YouTube finished the upload but sent no video id.");
      onProgress?.(size);
      return j.id;
    }
    throw new YouTubeError(await apiMessage(r, "YouTube stopped the upload"));
  }
  throw new YouTubeError("The upload ended before YouTube confirmed it.");
}

function readRange(file: string, start: number, end: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    createReadStream(file, { start, end }).on("data", (c) => parts.push(c as Buffer)).on("error", reject).on("end", () => resolve(Buffer.concat(parts)));
  });
}

async function apiMessage(r: Response, lead: string): Promise<string> {
  const j = (await r.json().catch(() => null)) as { error?: { message?: string; errors?: { reason?: string }[] } } | null;
  const reason = j?.error?.errors?.[0]?.reason;
  if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") return "YouTube's daily upload quota is used up. It resets at midnight Pacific time; try again then, or ask Google for more quota.";
  if (reason === "uploadLimitExceeded") return "This channel has reached YouTube's upload limit for now. Try again later.";
  if (reason === "youtubeSignupRequired") return "The Google account has no YouTube channel yet. Create one at youtube.com first.";
  return `${lead} (${r.status}${j?.error?.message ? `: ${j.error.message.slice(0, 160)}` : ""}).`;
}

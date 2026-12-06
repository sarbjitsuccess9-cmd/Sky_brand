import "server-only";
import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import type { ZodType } from "zod";
import { env } from "@/lib/env";
import { allow, clientIp } from "@/lib/rateLimit";
import { getSession, type Role, type Session } from "@/lib/session";
import { verifyAccessToken } from "@/features/appsupport/tokens";

// Shared plumbing for /api/v1 — see docs/modules/app.md.
//   success  → 200 { "data": …, "meta": { … } }
//   failure  → 4xx/5xx { "error": { "code": "not_found", "message": "…" } }
//   auth     → `Authorization: Bearer <token>` (native app) or the normal session cookie (PWA / WebView)
//   caching  → ETag + If-None-Match → 304; public data gets max-age, private data revalidates every time
//   limits   → per-IP (and per-user) fixed window from src/lib/rateLimit.ts → 429 + Retry-After

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const notFound = (what = "That") => new ApiError(404, "not_found", `${what} was not found.`);

export type Ctx<P = Record<string, string>> = { req: NextRequest; url: URL; session: Session | null; params: P };
export type Result = { data: unknown; meta?: Record<string, unknown>; status?: number };
export type RouteOpts = {
  /** true = any signed-in member; an array = only these roles. Omit for public endpoints. */
  auth?: true | Role[];
  /** "public": shared caches may keep it for `maxAge` s. "private" (default for auth'd): revalidate with ETag. "none": no-store. */
  cache?: "public" | "private" | "none";
  maxAge?: number;
  /** requests per minute per IP (default 120 reads / 30 writes) and per member */
  perMinute?: number;
};

const CORS_ORIGINS = () =>
  new Set([env.appUrl, "capacitor://localhost", "ionic://localhost", "http://localhost", "https://localhost", ...(process.env.API_CORS_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean)]);

function cors(req: NextRequest, h: Headers) {
  const o = req.headers.get("origin");
  h.append("Vary", "Origin");
  if (o && CORS_ORIGINS().has(o)) {
    h.set("Access-Control-Allow-Origin", o); // no credentials: cross-origin callers use Bearer tokens only
    h.set("Access-Control-Allow-Headers", "Authorization, Content-Type, If-None-Match");
    h.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    h.set("Access-Control-Expose-Headers", "ETag, Retry-After");
    h.set("Access-Control-Max-Age", "86400");
  }
}

const json = (req: NextRequest, body: unknown, status: number, extra: Record<string, string> = {}) => {
  const h = new Headers({ "Content-Type": "application/json; charset=utf-8", ...extra });
  cors(req, h);
  return new Response(JSON.stringify(body), { status, headers: h });
};
export const fail = (req: NextRequest, status: number, code: string, message: string, extra?: Record<string, string>) => json(req, { error: { code, message } }, status, extra);

/** Bearer token first (apps), then the cookie session (PWA / WebView). */
export async function apiSession(req: NextRequest): Promise<Session | null> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "");
  if (m) return verifyAccessToken(m[1]!.trim());
  return getSession();
}

export function route<P = Record<string, string>>(opts: RouteOpts, fn: (c: Ctx<P>) => Promise<Result>) {
  return async (req: NextRequest, rc?: { params: Promise<P> }): Promise<Response> => {
    try {
      const write = !["GET", "HEAD"].includes(req.method);
      const ip = await clientIp();
      const limit = opts.perMinute ?? (write ? 30 : 120);
      if (!allow(`v1:${req.method}:${new URL(req.url).pathname.split("/").slice(0, 4).join("/")}:${ip}`, limit, 60_000)) throw new ApiError(429, "rate_limited", "Too many requests. Please wait a minute and try again.");

      const session = await apiSession(req);
      if (opts.auth) {
        if (!session) throw new ApiError(401, "unauthorized", "Please sign in.");
        if (Array.isArray(opts.auth) && !opts.auth.includes(session.role)) throw new ApiError(403, "forbidden", "This is not available for your account type.");
        if (!allow(`v1:user:${session.role}:${session.uid}`, limit * 4, 60_000)) throw new ApiError(429, "rate_limited", "Too many requests. Please wait a minute and try again.");
      }

      const out = await fn({ req, url: new URL(req.url), session, params: (await rc?.params) ?? ({} as P) });
      const status = out.status ?? 200;
      const body = JSON.stringify(out.meta ? { data: out.data, meta: out.meta } : { data: out.data });
      const h = new Headers({ "Content-Type": "application/json; charset=utf-8", Vary: "Authorization, Cookie, Origin" });
      cors(req, h);
      const mode = opts.cache ?? (opts.auth ? "private" : "none");
      if (req.method === "GET" && status === 200 && mode !== "none") {
        const etag = `W/"${createHash("sha1").update(body).digest("base64url").slice(0, 27)}"`;
        h.set("ETag", etag);
        const age = opts.maxAge ?? 30;
        h.set("Cache-Control", mode === "public" && !session ? `public, max-age=${age}, stale-while-revalidate=${age * 2}` : "private, max-age=0, must-revalidate");
        if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: h });
      } else h.set("Cache-Control", "no-store");
      return new Response(body, { status, headers: h });
    } catch (e) {
      if (e instanceof ApiError) return fail(req, e.status, e.code, e.message, e.status === 429 ? { "Retry-After": "60" } : undefined);
      console.error(`[api/v1] ${req.method} ${new URL(req.url).pathname}`, (e as Error)?.message);
      return fail(req, 500, "server_error", "Something went wrong on our side. Please try again.");
    }
  };
}

/** OPTIONS handler for CORS preflight — export it from every route file that apps call from another origin. */
export function preflight(req: NextRequest) {
  const h = new Headers();
  cors(req, h);
  return new Response(null, { status: 204, headers: h });
}
export const OPTIONS = preflight;

export async function body<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "bad_json", "Send a JSON body.");
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new ApiError(422, "validation_failed", `${i?.path.join(".") || "body"}: ${i?.message ?? "invalid"}`);
  }
  return r.data;
}

/** ?page=1&limit=20 → { page, limit, offset }. */
export function paging(url: URL, def = 20, max = 50) {
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page"))) || 1);
  const limit = Math.min(max, Math.max(1, Math.floor(Number(url.searchParams.get("limit"))) || def));
  return { page, limit, offset: (page - 1) * limit };
}
export const pageMeta = (p: { page: number; limit: number }, total: number) => ({ page: p.page, limit: p.limit, total, has_more: p.page * p.limit < total });

export const intParam = (v: string | undefined, what = "id") => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, "bad_request", `Invalid ${what}.`);
  return n;
};

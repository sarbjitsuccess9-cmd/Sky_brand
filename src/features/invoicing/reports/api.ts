import "server-only";
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { exec, one } from "@/lib/db";
import { allowShared } from "@/lib/rateLimit";
import { planAtLeast } from "@/features/home/planRank";
import type { InvoicingAccess } from "../owner";
import type { Owner } from "../types";
import { invoicingContext, parseOwnerParam } from "./owner";
import type { Scope } from "./sql";

// Shared plumbing of /api/invoicing/**: auth (session cookie or API key), owner scoping, rate limit, consistent JSON.
// Success: { data, meta? }   Error: { error: { code, message } }   Docs: docs/modules/invoicing-reports.md

export type ApiCtx = {
  scope: Scope;
  /** The owner every write is done as (own account; staff always write as the company). */
  access: InvoicingAccess;
  /** Staff peeking at another owner (or all owners) → read-only. */
  readOnly: boolean;
  isStaff: boolean;
  canWrite: boolean;
};

export const json = <T,>(data: T, meta?: Record<string, unknown>, init?: ResponseInit) => NextResponse.json(meta ? { data, meta } : { data }, { ...init, headers: { "Cache-Control": "private, no-store", ...(init?.headers ?? {}) } });
export const apiError = (status: number, code: string, message: string, headers?: Record<string, string>) =>
  NextResponse.json({ error: { code, message } }, { status, headers: { "Cache-Control": "private, no-store", ...(headers ?? {}) } });

const ip = (req: NextRequest) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "local";

/** Resolves who is calling. Returns a Response (error) or the context. */
export async function apiAuth(req: NextRequest, need: "read" | "write" = "read"): Promise<ApiCtx | NextResponse> {
  const url = new URL(req.url);
  let owner: Owner | null = null;
  let actor: InvoicingAccess["actor"] | null = null;
  let plan = "";
  let name = "";
  let isStaff = false;
  let scopes = ["read", "write"];

  const bearer = /^Bearer\s+(\S{20,200})$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (bearer) {
    if (!await allowShared(`inv-api-key:${ip(req)}`, 300, 60_000)) return apiError(429, "rate_limited", "Too many requests. Try again in a minute.", { "Retry-After": "60" });
    const hash = createHash("sha256").update(bearer).digest("hex");
    const k = await one<{ id: number; owner_role: string; owner_id: number; scopes: string }>("SELECT id, owner_role, owner_id, scopes FROM inv_api_keys WHERE key_hash = ? AND is_revoked = 0", [hash]);
    if (!k) return apiError(401, "invalid_key", "That API key is not valid.");
    exec("UPDATE inv_api_keys SET last_used_at = NOW() WHERE id = ?", [k.id]).catch(() => undefined);
    owner = { role: k.owner_role as Owner["role"], id: k.owner_id };
    actor = { role: "api", id: k.id, name: "API key" };
    scopes = k.scopes.split(",").map((s) => s.trim());
    if (owner.role === "entrepreneur") {
      const e = await one<{ sky_plan: string | null; business_name: string | null; name: string | null; is_active: number }>("SELECT sky_plan, business_name, name, is_active FROM eb_vendor_list WHERE id = ?", [owner.id]);
      if (!e || !e.is_active) return apiError(403, "inactive", "This account isn't active.");
      plan = String(e.sky_plan ?? "spark");
      name = e.business_name || e.name || "";
    } else { plan = "empire"; name = "Sky Brand"; }
  } else {
    const c = await invoicingContext();
    if (!c) return apiError(401, "unauthenticated", "Sign in (or send an Authorization: Bearer key).");
    owner = c.owner;
    actor = { role: c.session.role, id: c.session.uid, name: c.session.name };
    plan = c.plan;
    name = c.ownerName;
    isStaff = c.isStaff;
    // Same-site protection for cookie sessions that write.
    if (need === "write") {
      const origin = req.headers.get("origin");
      if (origin && new URL(origin).host !== (req.headers.get("host") ?? "")) return apiError(403, "bad_origin", "Cross-site writes are not allowed.");
    }
  }
  if (!planAtLeast(plan, "ignite")) return apiError(402, "plan_required", "Invoicing comes with the Ignite plan and above.");
  if (!await allowShared(`inv-api:${owner.role}:${owner.id}`, 120, 60_000)) return apiError(429, "rate_limited", "Too many requests. Try again in a minute.", { "Retry-After": "60" });
  if (need === "write" && !scopes.includes("write")) return apiError(403, "read_only_key", "This API key can only read.");

  const access: InvoicingAccess = { owner, actor, allowed: true, plan, name };
  // Staff: ?owner=entrepreneur:201 or ?owner=all → read-only view of someone else's bills.
  const ownerParam = url.searchParams.get("owner");
  if (ownerParam && isStaff) {
    if (need === "write") return apiError(403, "read_only", "Staff can only read other owners' bills.");
    if (ownerParam === "all") return { scope: { kind: "all" }, access, readOnly: true, isStaff, canWrite: false };
    const o = parseOwnerParam(ownerParam);
    if (!o) return apiError(400, "bad_owner", "owner must look like entrepreneur:201 or all.");
    return { scope: { kind: "owner", owner: o }, access: { ...access, owner: o }, readOnly: true, isStaff, canWrite: false };
  }
  if (ownerParam && !isStaff) return apiError(403, "forbidden", "Only staff can read other owners.");
  return { scope: { kind: "owner", owner }, access, readOnly: false, isStaff, canWrite: scopes.includes("write") };
}

export const isRes = (x: unknown): x is NextResponse => x instanceof NextResponse;

export function pageParams(url: URL, defSize = 25, max = 200) {
  const page = Math.max(1, Math.min(100000, parseInt(url.searchParams.get("page") ?? "1", 10) || 1));
  const size = Math.max(1, Math.min(max, parseInt(url.searchParams.get("size") ?? url.searchParams.get("pageSize") ?? String(defSize), 10) || defSize));
  return { page, size };
}

export async function readJson(req: NextRequest): Promise<Record<string, unknown> | NextResponse> {
  try {
    const b = await req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : apiError(400, "bad_json", "Send a JSON object.");
  } catch {
    return apiError(400, "bad_json", "The body is not valid JSON.");
  }
}

export function fileResponse(body: string, name: string, ext: "csv" | "xls") {
  return new NextResponse(body, {
    headers: {
      "Content-Type": ext === "csv" ? "text/csv; charset=utf-8" : "application/vnd.ms-excel; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

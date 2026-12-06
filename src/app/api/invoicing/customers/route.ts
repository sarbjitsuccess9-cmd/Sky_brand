import type { NextRequest } from "next/server";
import { apiAuth, apiError, isRes, json, pageParams, readJson } from "@/features/invoicing/reports/api";
import { listCustomers } from "@/features/invoicing/queries";
import { saveCustomerRow } from "@/features/invoicing/service";

export const dynamic = "force-dynamic";

/** GET /api/invoicing/customers?q=&page=&size= */
export async function GET(req: NextRequest) {
  const c = await apiAuth(req);
  if (isRes(c)) return c;
  if (c.scope.kind !== "owner") return apiError(400, "owner_required", "Pass owner=role:id (not all) for customers.");
  const url = new URL(req.url);
  const { page, size } = pageParams(url, 20, 100);
  const r = await listCustomers(c.scope.owner, { q: url.searchParams.get("q") ?? "", page, pageSize: size });
  return json(r.rows, { page, size, total: r.total, pages: Math.max(1, Math.ceil(r.total / size)) });
}

/** POST /api/invoicing/customers { name, gstin?, pan?, mobile?, email?, stateCode?, billing?, shipping?, id? } — create or update. */
export async function POST(req: NextRequest) {
  const c = await apiAuth(req, "write");
  if (isRes(c)) return c;
  const body = await readJson(req);
  if (isRes(body)) return body;
  const r = await saveCustomerRow(c.access, body);
  if (!r.ok) return apiError(422, "invalid", r.error);
  return json({ id: r.id }, undefined, { status: 201 });
}

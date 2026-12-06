import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, isRes, json, readJson } from "@/features/invoicing/reports/api";
import { getBillRow } from "@/features/invoicing/reports/queries";
import { getInvoice } from "@/features/invoicing/queries";
import { cancelInvoice, setReturned, setTrashed } from "@/features/invoicing/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
const idOf = async (c: Ctx) => {
  const id = Number((await c.params).id);
  return Number.isInteger(id) && id > 0 ? id : 0;
};

/** GET /api/invoicing/invoices/:id — the bill with lines, payments and the seller block. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const c = await apiAuth(req);
  if (isRes(c)) return c;
  const id = await idOf(ctx);
  if (!id) return apiError(400, "bad_id", "Invalid id.");
  const row = await getBillRow(c.scope, id);
  if (!row) return apiError(404, "not_found", "Bill not found.");
  const owner = c.scope.kind === "owner" ? c.scope.owner : { role: row.ownerRole as "entrepreneur", id: row.ownerId };
  const full = await getInvoice(owner, id);
  if (!full) return apiError(404, "not_found", "Bill not found.");
  const { seller, ...rest } = full;
  return json({ ...rest, seller: { businessName: seller.businessName, gstin: seller.gstin, stateCode: seller.stateCode }, summary: row });
}

const patch = z.object({ action: z.enum(["return", "unreturn", "restore", "trash", "cancel"]), reason: z.string().trim().max(255).optional() });

/** PATCH /api/invoicing/invoices/:id  { action: "return" | "unreturn" | "trash" | "restore" | "cancel", reason? } */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const c = await apiAuth(req, "write");
  if (isRes(c)) return c;
  const id = await idOf(ctx);
  if (!id) return apiError(400, "bad_id", "Invalid id.");
  const body = await readJson(req);
  if (isRes(body)) return body;
  const p = patch.safeParse(body);
  if (!p.success) return apiError(422, "invalid", "action must be return, unreturn, trash, restore or cancel.");
  const a = p.data.action;
  const r = a === "return" || a === "unreturn" ? await setReturned(c.access, id, a === "return") : a === "cancel" ? await cancelInvoice(c.access, id, p.data.reason ?? "") : await setTrashed(c.access, id, a === "trash");
  if (!r.ok) return apiError(422, "failed", r.error);
  return json({ id, action: a });
}

/** DELETE /api/invoicing/invoices/:id — moves the bill to the trash (restore with PATCH). */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const c = await apiAuth(req, "write");
  if (isRes(c)) return c;
  const id = await idOf(ctx);
  if (!id) return apiError(400, "bad_id", "Invalid id.");
  const r = await setTrashed(c.access, id, true);
  if (!r.ok) return apiError(404, "not_found", r.error);
  return json({ id, trashed: true });
}

"use server";

import { revalidatePath } from "next/cache";
import { one } from "@/lib/db";
import { allowShared } from "@/lib/rateLimit";
import { field } from "@/lib/utils";
import { requirePermission } from "@/features/admin/access";
import type { ActionResult } from "@/features/admin/types";
import { roleForTopic } from "@/features/support/contact";
import { createRequest } from "@/features/support/requests-core";
import { tx } from "@/features/support/server";
import { emitEvent } from "@/features/automation/emit";
import { csAudit } from "../audit";
import { parseRole, ROLE_DEFS } from "../roles";
import { DESK_TOPICS } from "./topics";

const ok = (message: string): ActionResult => ({ ok: true, message, ts: Date.now() });
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });

/** One click from the desk: a request or call-back filed for this person and routed like any other (role, capacity, SLA). */
export async function createDeskRequestAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("support", "edit");
  await requirePermission("users360", "view");
  const role = parseRole(field(fd, "role"));
  const id = Number.parseInt(field(fd, "id"), 10);
  const kind = field(fd, "kind") === "callback" ? "callback" : "request";
  const topic = DESK_TOPICS.includes(field(fd, "topic")) ? field(fd, "topic") : "General help";
  const details = field(fd, "details").trim().slice(0, 1500);
  if (!role || !Number.isFinite(id)) return fail("Pick a person first.");
  if (details.length < 4) return fail("Write what the person needs, in a line or two.");
  if (!await allowShared(`desk-req:${s.uid}`, 60, 60 * 60_000)) return fail("That is a lot of requests in an hour — slow down.");
  const d = ROLE_DEFS[role];
  const p = await one<{ name: string; email: string | null; mobile: string | null }>(`SELECT ${d.name} AS name, ${d.email} AS email, ${d.mobile} AS mobile FROM ${d.table} WHERE id = ?`, [id]);
  if (!p) return fail("Account not found.");
  const { role: roleKey, sla, optionKey } = await roleForTopic(topic, kind === "callback" ? "callback" : undefined);
  const res = await createRequest(tx, {
    optionKey, kind, topic, roleKey, requesterRole: role, requesterId: id, name: p.name || "Member", phone: p.mobile || null, email: p.email || null,
    mode: kind === "callback" ? "phone" : "online", slaMinutes: sla, details: { note: details, filed_from: "support desk", filed_by_staff: s.uid },
  });
  await csAudit({ action: "request", role, id, field: `${kind}#${res.id}`, reason: topic });
  await emitEvent("support.request", { requestId: res.id, role, id, kind, topic }, { role: "admin", id: s.uid });
  revalidatePath("/admin/support/desk");
  return ok(res.result === "assigned" ? `${kind === "callback" ? "Call-back" : "Request"} #${res.id} filed and given to a specialist.` : `${kind === "callback" ? "Call-back" : "Request"} #${res.id} filed — waiting for the next free specialist.`);
}

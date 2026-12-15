"use server";

import { revalidatePath } from "next/cache";
import { one } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { notify, notifyStaff } from "@/features/notifications/notify";
import { field } from "@/lib/utils";
import { addNote, createCase, uploadCaseFile } from "./core";

// Client-side actions (entrepreneur in the Engine). The client is ALWAYS taken from the session — never from the form.
export type ClientResult = { ok?: boolean; error?: string; message?: string; id?: number; at?: number } | undefined;
const ok = (message: string): ClientResult => ({ ok: true, message, at: Date.now() });
const fail = (error: string): ClientResult => ({ ok: false, error, at: Date.now() });

async function myCase(uid: number, id: number) {
  return one<{ id: number; code: string; status: string; assignee_kind: string | null; assignee_id: number | null; type_name: string }>(
    "SELECT c.id, c.code, c.status, c.assignee_kind, c.assignee_id, t.name AS type_name FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id WHERE c.id = ? AND c.client_role = 'entrepreneur' AND c.client_id = ?",
    [id, uid],
  );
}

export async function clientUploadAction(_p: ClientResult, fd: FormData): Promise<ClientResult> {
  const s = await requireRole("entrepreneur", "/engine/documents");
  const c = await myCase(s.uid, Number(field(fd, "case")) || 0);
  if (!c) return fail("We couldn't find that case.");
  const r = await uploadCaseFile({ caseId: c.id, itemId: Number(field(fd, "item")) || null, file: fd.get("file") as File | null, actor: { kind: "client", id: s.uid }, note: field(fd, "note") || null });
  if (!r.ok) return fail(r.error ?? "Upload failed.");
  revalidatePath("/engine/documents", "layout");
  return ok("Got it — thank you. We'll check it and tell you if anything is needed.");
}

export async function clientNoteAction(_p: ClientResult, fd: FormData): Promise<ClientResult> {
  const s = await requireRole("entrepreneur", "/engine/documents");
  const c = await myCase(s.uid, Number(field(fd, "case")) || 0);
  if (!c) return fail("We couldn't find that case.");
  const body = field(fd, "body");
  if (!body) return fail("Write your message first.");
  await addNote(c.id, body, { kind: "client", id: s.uid }, true);
  const msg = { topic: "documents" as const, title: `Message on ${c.code}`, body: body.slice(0, 140), link: `/admin/documents/cases/${c.id}`, dedupe: `doc-msg:${c.id}`, kind: "document" };
  if (c.assignee_kind === "staff" && c.assignee_id) await notify({ ...msg, to: { role: "admin", id: c.assignee_id } });
  else if (c.assignee_kind === "pro" && c.assignee_id) await notify({ ...msg, link: "/pro/cases", to: { role: "pro", id: c.assignee_id } });
  else await notifyStaff(msg);
  revalidatePath("/engine/documents", "layout");
  return ok("Sent to your advisor.");
}

/** "Start a filing" for the kinds that don't have an Engine form (returns, renewals, agreements). */
export async function clientStartCaseAction(_p: ClientResult, fd: FormData): Promise<ClientResult> {
  const s = await requireRole("entrepreneur", "/engine/documents");
  const t = await one<{ id: number; name: string }>("SELECT id, name FROM sky_doc_types WHERE code = ? AND is_active = 1 AND registration_code IS NULL", [field(fd, "type")]);
  if (!t) return fail("Pick something from the list.");
  if (await one("SELECT id FROM sky_doc_cases WHERE type_id = ? AND client_role = 'entrepreneur' AND client_id = ? AND status NOT IN ('done','cancelled')", [t.id, s.uid])) return fail(`You already have a ${t.name} in progress.`);
  const r = await createCase({ typeId: t.id, clientId: s.uid, actor: { kind: "client", id: s.uid } });
  if (!r.ok) return fail(r.error);
  revalidatePath("/engine/documents", "layout");
  return { ok: true, message: `${t.name} started — your checklist is ready.`, id: r.id, at: Date.now() };
}

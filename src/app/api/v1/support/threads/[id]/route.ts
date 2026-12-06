import { z } from "zod";
import { exec } from "@/lib/db";
import { addMemberMessage, messagesAfter, ownThread, type Who } from "@/features/support/server";
import { OPTIONS, body, intParam, notFound, route } from "../../../_lib/http";

export { OPTIONS };
const who = (s: { role: string; uid: number; name: string; email: string }): Who => ({ kind: "member", role: s.role, id: s.uid, name: s.name, email: s.email });

// GET /api/v1/support/threads/7?after=0 — messages (poll with ?after=<last id> every few seconds). Marks the chat read.
export const GET = route<{ id: string }>({ auth: true, cache: "none", perMinute: 90 }, async ({ session, params, url }) => {
  const t = await ownThread(intParam(params.id), who(session!));
  if (!t) throw notFound("That chat");
  const after = Math.max(0, Number(url.searchParams.get("after")) || 0);
  const messages = await messagesAfter(t.id, after);
  if (t.unread_member) await exec("UPDATE sky_chat_threads SET unread_member = 0 WHERE id = ?", [t.id]);
  return { data: { id: t.id, topic: t.topic, status: t.status, messages } };
});
// POST — { message }
export const POST = route<{ id: string }>({ auth: true, perMinute: 20 }, async ({ req, session, params }) => {
  const t = await ownThread(intParam(params.id), who(session!));
  if (!t) throw notFound("That chat");
  const b = await body(req, z.object({ message: z.string().trim().min(1).max(2000) }));
  await addMemberMessage(t.id, b.message);
  return { status: 201, data: { ok: true } };
});

import { z } from "zod";
import { query } from "@/lib/db";
import { addMemberMessage, createThread } from "@/features/support/server";
import { OPTIONS, body, route } from "../../_lib/http";

export { OPTIONS };
// GET /api/v1/support/threads — the member's chats (live chat from /support). POST — start one: { topic?, message }.
export const GET = route({ auth: true }, async ({ session }) => ({
  data: await query(
    `SELECT id, topic, status, unread_member AS unread, last_message_at, created_at,
            (SELECT body FROM sky_chat_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_message
     FROM sky_chat_threads t WHERE member_role = ? AND member_id = ? ORDER BY last_message_at DESC LIMIT 30`,
    [session!.role, session!.uid],
  ),
}));
export const POST = route({ auth: true, perMinute: 10 }, async ({ req, session }) => {
  const b = await body(req, z.object({ topic: z.string().trim().max(40).default("general"), message: z.string().trim().min(1).max(2000) }));
  const s = session!;
  const id = await createThread({ topic: b.topic, context: "app", who: { kind: "member", role: s.role, id: s.uid, name: s.name, email: s.email }, name: s.name, phone: null, email: s.email });
  await addMemberMessage(id, b.message);
  return { status: 201, data: { id } };
});

import { z } from "zod";
import { markRead, unreadCount } from "@/features/appsupport/notifications";
import { OPTIONS, body, route } from "../../_lib/http";

export { OPTIONS };
// POST /api/v1/notifications/read { ids?: number[] } — omit ids to mark everything read. Returns the new unread count.
export const POST = route({ auth: true }, async ({ req, session }) => {
  const b = await body(req, z.object({ ids: z.array(z.number().int().positive()).max(200).optional() }));
  const who = { role: session!.role, id: session!.uid };
  const changed = await markRead(who, b.ids);
  return { data: { changed, unread: await unreadCount(who) } };
});

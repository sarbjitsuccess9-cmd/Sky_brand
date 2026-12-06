import { listNotifications, unreadCount } from "@/features/appsupport/notifications";
import { OPTIONS, pageMeta, paging, route } from "../_lib/http";

export { OPTIONS };
// GET /api/v1/notifications?unread=1&page=&limit= — the in-app inbox. meta.unread drives the badge.
export const GET = route({ auth: true }, async ({ session, url }) => {
  const pg = paging(url, 20, 50);
  const who = { role: session!.role, id: session!.uid };
  const [r, unread] = await Promise.all([listNotifications(who, { limit: pg.limit, offset: pg.offset, unreadOnly: url.searchParams.get("unread") === "1" }), unreadCount(who)]);
  return { data: r.items, meta: { ...pageMeta(pg, r.total), unread } };
});

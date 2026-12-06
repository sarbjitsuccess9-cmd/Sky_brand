import { unreadCount } from "@/features/appsupport/notifications";
import { OPTIONS, route } from "../_lib/http";

export { OPTIONS };
// GET /api/v1/me — who is signed in + the unread badge count.
export const GET = route({ auth: true }, async ({ session }) => {
  const s = session!;
  return { data: { id: s.uid, role: s.role, name: s.name, email: s.email, unread_notifications: await unreadCount({ role: s.role, id: s.uid }) } };
});

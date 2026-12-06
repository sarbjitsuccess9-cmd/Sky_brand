import { sendPush } from "@/features/appsupport/push";
import { OPTIONS, route } from "../../_lib/http";

export { OPTIONS };
// POST /api/v1/notifications/test — sends a test notification to the caller's own devices (3 per hour).
export const POST = route({ auth: true, perMinute: 3 }, async ({ session }) => {
  const r = await sendPush({ role: session!.role, id: session!.uid }, { title: "Test from Sky Brand", body: "Push notifications are working.", link: "/", topic: "general" });
  return { data: r };
});

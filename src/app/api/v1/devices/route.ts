import { z } from "zod";
import { listDevices, registerDevice, unregisterDevice } from "@/features/appsupport/devices";
import { OPTIONS, body, route } from "../_lib/http";

export { OPTIONS };
const reg = z.object({
  token: z.string().trim().min(20).max(512),
  platform: z.enum(["ios", "android", "web"]),
  app_version: z.string().trim().max(20).optional(),
  locale: z.string().trim().max(20).optional(),
  topics: z.array(z.enum(["orders", "support", "offers"])).max(3).optional(),
});

export const GET = route({ auth: true }, async ({ session }) => ({ data: await listDevices({ role: session!.role, id: session!.uid }) }));
// POST /api/v1/devices — register/refresh this phone's push token for the signed-in member.
export const POST = route({ auth: true }, async ({ req, session }) => {
  const b = await body(req, reg);
  const d = await registerDevice({ role: session!.role, id: session!.uid }, { token: b.token, platform: b.platform, appVersion: b.app_version, locale: b.locale, topics: b.topics });
  return { status: 201, data: { id: d?.id, platform: b.platform, topics: d?.topics.split(",").filter(Boolean) ?? [] } };
});
// DELETE /api/v1/devices { token } — call on sign-out.
export const DELETE = route({ auth: true }, async ({ req, session }) => {
  const b = await body(req, z.object({ token: z.string().trim().min(20).max(512) }));
  return { data: { removed: await unregisterDevice({ role: session!.role, id: session!.uid }, b.token) } };
});

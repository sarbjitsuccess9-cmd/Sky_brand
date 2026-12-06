import { mobileConfig } from "@/features/appsupport/config";
import { OPTIONS, route } from "../_lib/http";

export { OPTIONS };
// GET /api/v1/config?platform=android|ios&v=1.2.0 — maintenance, feature flags, store links and force-update decision.
export const GET = route({ cache: "public", maxAge: 30 }, async ({ url }) => {
  const platform = url.searchParams.get("platform") ?? "web";
  const v = url.searchParams.get("v");
  return { data: await mobileConfig(platform, v && /^\d+(\.\d+){0,2}$/.test(v) ? v : null) };
});

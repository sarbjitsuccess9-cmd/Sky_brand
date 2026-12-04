import { getAppConfig } from "@/features/appConfig/queries";

// GET /api/app-config — the public part of the app configuration, for the Capacitor shell (and anything else that
// needs to know about maintenance, minimum app version, feature switches, tab bar or support contacts).
export async function GET() {
  const c = await getAppConfig();
  const body = {
    maintenance: { site: c.maintenance.site, app: c.maintenance.app, message: c.maintenance.message, until: c.maintenance.until },
    app: c.app,
    flags: c.flags,
    support: c.support,
    announcement: c.announcement.on ? c.announcement : null,
    tabbar: c.tabbar,
    hero_slides: c.hero_slides,
  };
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60", "Access-Control-Allow-Origin": "*" } });
}

import "server-only";
import { getAppConfig } from "@/features/appConfig/queries";

/** "1.10.0" vs "1.9.2" → -1 | 0 | 1 (same rule as src/lib/native/version.ts). */
export function cmpVersion(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/**
 * GET /api/v1/config payload: the public /api/app-config values plus force-update semantics.
 * `required` = installed version < min_version → the app blocks with a store button. `available` = < latest_version → soft nudge.
 */
export async function mobileConfig(platform: string, version: string | null) {
  const c = await getAppConfig();
  const store = platform === "ios" ? c.app.ios_url : platform === "android" ? c.app.android_url : "";
  return {
    maintenance: { site: c.maintenance.site, app: c.maintenance.app, message: c.maintenance.message, until: c.maintenance.until },
    update: {
      required: version ? cmpVersion(version, c.app.min_version) < 0 : false,
      available: version ? cmpVersion(version, c.app.latest_version) < 0 : false,
      min: c.app.min_version,
      latest: c.app.latest_version,
      message: c.app.force_update_message,
      store_url: store,
    },
    stores: { android: c.app.android_url, ios: c.app.ios_url },
    flags: c.flags,
    support: c.support,
    announcement: c.announcement.on ? c.announcement : null,
    tabbar: c.tabbar,
    hero_slides: c.hero_slides,
  };
}

import "server-only";

// Domain-association files that make https://<domain>/… open inside the installed app (Android App Links, iOS Universal Links).
// Values come from env so nothing real is committed. See docs/MOBILE.md → "Deep links".
//   ANDROID_CERT_SHA256   comma-separated SHA-256 fingerprints (Play Console → App integrity → App signing key certificate)
//   APPLE_TEAM_ID         10-character Apple Developer Team ID
//   APP_ID                bundle / package id (default in.skybrand.app)
const appId = () => process.env.APP_ID || "in.skybrand.app";

export function assetLinks() {
  const prints = (process.env.ANDROID_CERT_SHA256 || "REPLACE_WITH_SHA256_FINGERPRINT_OF_YOUR_PLAY_APP_SIGNING_KEY")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: appId(), sha256_cert_fingerprints: prints } }];
}

export function appleAssociation() {
  const id = `${process.env.APPLE_TEAM_ID || "REPLACE_WITH_TEAMID"}.${appId()}`;
  return {
    applinks: {
      details: [
        {
          appIDs: [id],
          components: [
            { "/": "/admin/*", exclude: true, comment: "Staff panel stays in the browser" },
            { "/": "/api/*", exclude: true },
            { "/": "/*", comment: "Open every other Sky Brand page in the app" },
          ],
        },
      ],
    },
    webcredentials: { apps: [id] },
  };
}

export const wellKnownJson = (body: unknown) =>
  new Response(JSON.stringify(body, null, 2), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } });

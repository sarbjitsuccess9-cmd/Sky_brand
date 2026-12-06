import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { findByEmail, findByGoogle, linkGoogle, touchLogin } from "@/features/accounts/registry";
import { USER_TYPES, parseRole, type PublicRole } from "@/features/auth/userTypes";
import { TOKEN_TTL_SECONDS, signAccessToken } from "@/features/appsupport/tokens";
import { clientIp } from "@/lib/rateLimit";
import { ApiError, OPTIONS, body, route } from "../../_lib/http";

export { OPTIONS };
// Google blocks OAuth inside embedded WebViews, so the native app signs in with a native Google plugin and sends the ID token here.
// Accepts tokens issued for GOOGLE_MOBILE_CLIENT_IDS (comma list: Android + iOS + web client ids) or GOOGLE_CLIENT_ID. Existing accounts only.
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const schema = z.object({ id_token: z.string().min(20).max(4000), role: z.string().optional() });

export const POST = route({ perMinute: 20 }, async ({ req }) => {
  const b = await body(req, schema);
  const aud = (process.env.GOOGLE_MOBILE_CLIENT_IDS || process.env.GOOGLE_CLIENT_ID || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!aud.length) throw new ApiError(501, "not_configured", "Google sign-in is not set up on the server.");
  let p;
  try {
    p = (await jwtVerify(b.id_token, JWKS, { issuer: ["https://accounts.google.com", "accounts.google.com"], audience: aud })).payload;
  } catch {
    throw new ApiError(401, "invalid_token", "Google sign-in could not be verified.");
  }
  const sub = String(p.sub ?? "");
  const email = String(p.email ?? "").toLowerCase();
  if (!sub || !email || p.email_verified !== true) throw new ApiError(401, "invalid_token", "Your Google email is not verified.");
  const first = parseRole(b.role);
  for (const role of [first, ...USER_TYPES.map((t) => t.role).filter((r): r is PublicRole => r !== first)]) {
    const a = (await findByGoogle(role, sub)) ?? (await findByEmail(role, email));
    if (!a) continue;
    if (!a.active) throw new ApiError(403, "account_paused", a.blocked_reason || "This account is paused. Please contact support.");
    if (!a.google_id) await linkGoogle(role, a.id, sub);
    await touchLogin(role, a.id, await clientIp());
    const user = { uid: a.id, role, name: a.name || email.split("@")[0]!, email: a.email };
    return { data: { access_token: await signAccessToken(user), token_type: "Bearer", expires_in: TOKEN_TTL_SECONDS, user: { id: user.uid, role, name: user.name, email: user.email } } };
  }
  throw new ApiError(404, "no_account", "No Sky Brand account uses this Google email yet. Sign up first, then link Google.");
});

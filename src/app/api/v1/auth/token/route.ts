import { z } from "zod";
import { findForLogin, setPassword, touchLogin } from "@/features/accounts/registry";
import { USER_TYPES, parseRole, type PublicRole } from "@/features/auth/userTypes";
import { TOKEN_TTL_SECONDS, signAccessToken } from "@/features/appsupport/tokens";
import { hashPassword, verifyPassword } from "@/lib/password";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { ApiError, OPTIONS, body, route } from "../../_lib/http";

export { OPTIONS };
const schema = z.object({ email: z.string().trim().min(1).max(120), password: z.string().min(1).max(200), role: z.string().optional() });

// POST /api/v1/auth/token { email, password, role? } → { access_token, token_type, expires_in, user }
// Same account lookup + rate limits as the web login. `role` (customer, entrepreneur, vendor, retailer, network, franchise) is tried first.
export const POST = route({ perMinute: 20 }, async ({ req }) => {
  const b = await body(req, schema);
  const login = b.email.toLowerCase();
  const ip = await clientIp();
  if (!await allowShared(`login:ip:${ip}`, 30, 600_000) || !await allowShared(`login:id:${login}`, 8, 600_000)) throw new ApiError(429, "rate_limited", "Too many attempts. Try again in a few minutes.");
  const first = parseRole(b.role);
  const order: PublicRole[] = [first, ...USER_TYPES.map((t) => t.role).filter((r) => r !== first)];
  for (const role of order) {
    for (const a of await findForLogin(role, login)) {
      const v = await verifyPassword(b.password, a.password);
      if (!v.ok) continue;
      if (!a.active) throw new ApiError(403, "account_paused", a.blocked_reason || "This account is paused. Please contact support.");
      if (v.needsRehash) await setPassword(role, a.id, await hashPassword(b.password));
      await touchLogin(role, a.id, ip);
      const user = { uid: a.id, role, name: a.name || a.email.split("@")[0] || "Friend", email: a.email };
      return { data: { access_token: await signAccessToken(user), token_type: "Bearer", expires_in: TOKEN_TTL_SECONDS, user: { id: user.uid, role, name: user.name, email: user.email } } };
    }
  }
  throw new ApiError(401, "invalid_credentials", "That email and password don't match an account.");
});

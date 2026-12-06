import { TOKEN_TTL_SECONDS, signAccessToken } from "@/features/appsupport/tokens";
import { OPTIONS, route } from "../../_lib/http";

export { OPTIONS };
// POST /api/v1/auth/refresh (Bearer) → a fresh token for 30 more days.
export const POST = route({ auth: true }, async ({ session }) => ({
  data: { access_token: await signAccessToken(session!), token_type: "Bearer", expires_in: TOKEN_TTL_SECONDS },
}));

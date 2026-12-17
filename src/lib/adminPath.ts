// Staff sign-in address (pure, shared by env.ts and the proxy). Default /admin/login. Set ADMIN_LOGIN_PATH=/your-secret-word
// (ONE segment, 6-60 letters / digits / - / _) and the sign-in page moves there while /admin/login — and every /admin page for signed-out
// visitors — answers 404. Anything invalid falls back to the default so a typo can never lock everybody out.
export const DEFAULT_ADMIN_LOGIN = "/admin/login";
const RESERVED = /^\/(admin|api|engine|seller|account|login|signup|shop|blog|_next|media|uploads|network|franchise|pro|pros|learn|you|start|support|faq|about|legal|market)$/i;

export function resolveAdminLoginPath(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (/^\/[A-Za-z0-9][A-Za-z0-9_-]{5,59}$/.test(v) && !RESERVED.test(v)) return v;
  return DEFAULT_ADMIN_LOGIN;
}

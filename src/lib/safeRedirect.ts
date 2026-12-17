// Where may a "?next=" / "return=" value send someone? Only to a path on this site. Rejects absolute and protocol-relative URLs,
// backslashes (browsers treat "\" like "/"), and control characters (browsers strip TAB/CR/LF, so "/\t/evil.com" would become "//evil.com").
export function safePath(next: string | null | undefined, fallback = "/"): string {
  const v = String(next ?? "");
  if (!v || v.length > 500) return fallback;
  if (!v.startsWith("/") || v.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f\u2028\u2029]/.test(v)) return fallback;
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(v)) return fallback; // "/javascript:" style oddities
  try {
    const u = new URL(v, "http://sky.local");
    if (u.origin !== "http://sky.local") return fallback;
  } catch {
    return fallback;
  }
  return v;
}

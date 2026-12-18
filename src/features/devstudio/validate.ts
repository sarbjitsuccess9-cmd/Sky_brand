import { z } from "zod";
import { PLAN_CHOICES, type AssetKind } from "./types";

// Validators for every kind of design code. Pure functions → used by the server actions (authoritative) and by the editor (instant feedback).
// Returns an error sentence in plain language, or null when the code is fine.

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const COLOR = z.string().refine((v) => HEX.test(v) || /^rgba?\(\s*[\d.\s,%/]+\)$/i.test(v) || /^hsla?\(\s*[\d.\s,%/deg]+\)$/i.test(v), "Use a colour like #004099 or rgb(0 64 153)");
const KEY = /^[a-z0-9][a-z0-9-]{0,23}$/;

const TokensSchema = z.object({
  colors: z.record(z.string().regex(KEY), COLOR).optional(),
  radius: z.record(z.string().regex(KEY), z.string().regex(/^\d{1,3}(?:\.\d+)?(?:px|rem)$/, "Use a size like 14px or 1rem")).optional(),
});

const AuthSchema = z.object({
  google: z.boolean().optional(),
  simpleByDefault: z.boolean().optional(),
  mobile: z.enum(["optional", "required", "hidden"]).optional(),
  signupTitle: z.string().max(90).optional(),
  signupSubtitle: z.string().max(220).optional(),
  loginTitle: z.string().max(90).optional(),
  loginSubtitle: z.string().max(220).optional(),
});

const SECTION_TYPES = ["hero", "products", "categories", "banner", "story", "gallery", "testimonials", "faq", "contact", "newsletter"] as const;
const SectionsSchema = z.partialRecord(z.enum(SECTION_TYPES), z.object({ paid: z.boolean(), minPlan: z.enum(PLAN_CHOICES).nullable() }));

const TemplateSchema = z.looseObject({
  bg: COLOR,
  ink: COLOR,
  accent: COLOR,
  soft: COLOR,
  font: z.enum(["sans", "display", "serif"]),
  hero: z.string().min(2).max(24),
  radius: z.enum(["none", "sm", "md", "lg", "xl"]),
});

/** Custom CSS is injected into a <style> tag: keep it to styling only. */
export function validateCss(css: string): string | null {
  if (css.length > 60_000) return "That CSS is too long (limit 60 KB).";
  if (css.includes("<")) return "Remove the “<” character — CSS cannot contain HTML.";
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  if (/\/\*/.test(noComments)) return "A comment is not closed (missing */).";
  const noStrings = noComments.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  if (/\\/.test(noStrings)) return "Backslash escapes are only allowed inside quoted text.";
  if (/@import|@charset|@namespace|expression\s*\(|javascript:|vbscript:|-moz-binding|behavior\s*:/i.test(noStrings + css)) return "@import, scripts and legacy IE hooks are not allowed.";
  for (const m of css.matchAll(/url\(\s*(["']?)([^)"']*)\1\s*\)/gi)) {
    const u = (m[2] ?? "").trim();
    if (!(u.startsWith("/") && !u.startsWith("//")) && !/^https:\/\//i.test(u) && !/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(u)) return `The image address “${u.slice(0, 40)}” is not allowed — use /path, https:// or an embedded image.`;
  }
  if (/url\(\s*[^)'"\s/h d]/i.test(noStrings)) return "Put image addresses in url(\"…\") with quotes.";
  const open = (noStrings.match(/\{/g) ?? []).length;
  const close = (noStrings.match(/\}/g) ?? []).length;
  if (open !== close) return `Braces do not match: ${open} “{” and ${close} “}”.`;
  return null;
}

function validateJson<T extends z.ZodType>(code: string, schema: T): string | null {
  let data: unknown;
  try {
    data = JSON.parse(code);
  } catch (e) {
    return `Not valid JSON: ${(e as Error).message}`;
  }
  const r = schema.safeParse(data);
  if (r.success) return null;
  const i = r.error.issues[0];
  return `${i?.path.join(".") || "value"}: ${i?.message ?? "invalid"}`;
}

export function validateCode(kind: AssetKind, lang: "json" | "css", code: string): string | null {
  if (!code.trim()) return lang === "css" ? null : "Empty. Use “Reset to default” to go back to the original.";
  if (code.length > 200_000) return "That is too long.";
  if (lang === "css") return validateCss(code);
  switch (kind) {
    case "tokens": return validateJson(code, TokensSchema);
    case "auth": return validateJson(code, AuthSchema);
    case "sections": return validateJson(code, SectionsSchema);
    case "template": return validateJson(code, TemplateSchema);
    default: return validateJson(code, z.unknown());
  }
}

export type AuthOptions = z.infer<typeof AuthSchema>;
export type SectionRules = z.infer<typeof SectionsSchema>;
export type TokensJson = z.infer<typeof TokensSchema>;
export const parseAuth = (code: string): AuthOptions => { try { const r = AuthSchema.safeParse(JSON.parse(code)); return r.success ? r.data : {}; } catch { return {}; } };
export const parseSections = (code: string): SectionRules => { try { const r = SectionsSchema.safeParse(JSON.parse(code)); return r.success ? r.data : {}; } catch { return {}; } };
export const parseTokens = (code: string): TokensJson => { try { const r = TokensSchema.safeParse(JSON.parse(code)); return r.success ? r.data : {}; } catch { return {}; } };

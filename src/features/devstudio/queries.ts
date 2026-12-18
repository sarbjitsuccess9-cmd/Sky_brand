import "server-only";
import { exec, one, query } from "@/lib/db";
import { memo } from "@/lib/memo";
import { activeCode, type DesignAsset, type DesignVersion } from "./types";
import { parseAuth, parseSections, parseTokens, validateCode, type AuthOptions, type SectionRules } from "./validate";

const COLS = "id, asset_key, kind, title, description, lang, default_code, current_code, is_paid, min_plan, audience, status, version, DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') AS updated_at";

export async function listAssets(): Promise<DesignAsset[]> {
  await syncTemplateAssets();
  return query<DesignAsset>(`SELECT ${COLS} FROM sky_design_assets ORDER BY FIELD(kind,'tokens','css','logo','auth','sections','template','custom'), title`);
}

export const getAsset = (key: string) => one<DesignAsset>(`SELECT ${COLS} FROM sky_design_assets WHERE asset_key = ?`, [key]);

export const listVersions = (assetId: number) =>
  query<DesignVersion>("SELECT id, version, code, note, saved_by, DATE_FORMAT(saved_at, '%Y-%m-%d %H:%i') AS saved_at FROM sky_design_versions WHERE asset_id = ? ORDER BY version DESC LIMIT 40", [assetId]);

/** New store designs added after the seed get an asset too (default = their config today). Cheap: one INSERT IGNORE. */
export async function syncTemplateAssets(): Promise<void> {
  try {
    await exec(
      `INSERT IGNORE INTO sky_design_assets (asset_key, kind, title, description, lang, default_code, is_paid, audience)
       SELECT CONCAT('template.', slug), 'template', name, description, 'json', COALESCE(NULLIF(config, ''), '{}'), COALESCE(is_premium, 0), 'store' FROM website_templates`,
    );
  } catch { /* table not migrated yet */ }
}

/** The code that is live for a key (edit when live, else default). Cached 60 s; any write to the table drops it. */
async function live(key: string): Promise<string | null> {
  const a = await memo(`design:${key}`, 60_000, () => getAsset(key), ["sky_design_assets"]).catch(() => null);
  return a ? activeCode(a) : null;
}

// ── What the public site reads ─────────────────────────────────────────────────────────────────────────────────────────────

/** CSS for every page: token overrides (only values that differ from the defaults) + the logo look + the free-form site CSS. Re-validated here, so a bad row can never reach a page. */
export async function getSiteDesignCss(): Promise<string> {
  try {
    return await memo("design:css", 60_000, async () => {
      const rows = await query<DesignAsset>(`SELECT ${COLS} FROM sky_design_assets WHERE asset_key IN ('site.tokens','site.css','logo.style') OR (kind = 'custom' AND lang = 'css') ORDER BY id`);
      const by = new Map(rows.map((r) => [r.asset_key, r]));
      const parts: string[] = [];
      const t = by.get("site.tokens");
      if (t && t.current_code != null && t.status === "live" && !validateCode("tokens", "json", t.current_code)) {
        const cur = parseTokens(t.current_code);
        const def = parseTokens(t.default_code);
        const decl: string[] = [];
        for (const [k, v] of Object.entries(cur.colors ?? {})) if (def.colors?.[k] !== v) decl.push(`--color-${k}:${v}`);
        for (const [k, v] of Object.entries(cur.radius ?? {})) if (def.radius?.[k] !== v) decl.push(`--radius-${k}:${v}`);
        if (decl.length) parts.push(`:root:root{${decl.join(";")}}`);
      }
      const cssItems = ["logo.style", "site.css", ...rows.filter((r) => r.kind === "custom" && r.lang === "css").map((r) => r.asset_key)];
      for (const key of cssItems) {
        const a = by.get(key);
        if (a && a.current_code != null && a.status === "live" && a.current_code.trim() !== a.default_code.trim() && !validateCode(a.kind, "css", a.current_code)) parts.push(a.current_code);
      }
      return parts.join("\n");
    }, ["sky_design_assets"]);
  } catch {
    return "";
  }
}

export async function getAuthOptions(): Promise<AuthOptions> {
  const code = await live("auth.options");
  return code ? parseAuth(code) : {};
}

export async function getSectionRules(): Promise<SectionRules> {
  const code = await live("store.sections");
  return code ? parseSections(code) : {};
}

/** Paid flag + minimum plan for a store design (template). */
export async function getTemplateRule(slug: string): Promise<{ paid: boolean; minPlan: string | null }> {
  const a = await memo(`design:template:${slug}`, 60_000, () => getAsset(`template.${slug}`), ["sky_design_assets"]).catch(() => null);
  return { paid: !!a?.is_paid, minPlan: a?.min_plan ?? null };
}

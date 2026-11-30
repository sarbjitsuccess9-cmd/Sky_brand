import "server-only";
import { query } from "@/lib/db";

export type Template = { id: number; name: string; slug: string; description: string | null; preview_image: string | null; category: string | null; is_premium: number; config: string | null };

export async function listTemplates(): Promise<Template[]> {
  return query<Template>("SELECT id, name, slug, description, preview_image, category, is_premium, config FROM website_templates WHERE is_active = 1 ORDER BY id");
}

export type TemplateConfig = { bg: string; ink: string; accent: string; soft: string; font: string; hero: string; radius: string };
export function templateConfig(t: Pick<Template, "config"> | undefined): TemplateConfig {
  const d: TemplateConfig = { bg: "#ffffff", ink: "#0b1020", accent: "#1463ff", soft: "#f2f6ff", font: "sans", hero: "split", radius: "lg" };
  try {
    return { ...d, ...(t?.config ? (JSON.parse(t.config) as Partial<TemplateConfig>) : {}) };
  } catch {
    return d;
  }
}

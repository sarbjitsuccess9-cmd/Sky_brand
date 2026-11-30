"use server";

import { exec, one } from "@/lib/db";
import { getSession } from "@/lib/session";
import { parseSettings } from "./types";

/** Owner switches their storefront design (template). */
export async function changeDesignAction(slug: string, templateSlug: string): Promise<{ ok: boolean; error?: string; name?: string }> {
  const s = await getSession();
  if (!s || s.role !== "entrepreneur") return { ok: false, error: "Sign in to your business account to change the design." };
  const w = await one<{ id: number; user_id: number; settings: string | null }>("SELECT id, user_id, settings FROM user_websites WHERE subdomain = ? LIMIT 1", [slug]);
  if (!w || w.user_id !== s.uid) return { ok: false, error: "Only the owner of this store can change its design." };
  const t = await one<{ id: number; name: string; slug: string }>("SELECT id, name, slug FROM website_templates WHERE slug = ? AND is_active = 1 LIMIT 1", [templateSlug]);
  if (!t) return { ok: false, error: "That design isn't available." };
  const settings = parseSettings(w.settings);
  settings.template = t.slug;
  delete settings.accent; // an accent picked for the old design rarely suits the new one
  await exec("UPDATE user_websites SET template_id = ?, settings = ?, updated_at = NOW() WHERE id = ?", [t.id, JSON.stringify(settings), w.id]);
  return { ok: true, name: t.name };
}

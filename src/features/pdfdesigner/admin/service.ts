import "server-only";
import { exec, one, query } from "@/lib/db";
import { sanitizeDoc, newDoc, type Doc } from "../types";
import { getStarter } from "../queries";

/** Starter templates hold text, shapes and logo placeholders only — uploaded pictures belong to one owner, so they are dropped. */
function cleanStarter(raw: unknown): Doc | null {
  const d = sanitizeDoc(raw, 60);
  if (!d) return null;
  return { ...d, pages: d.pages.map((p) => ({ ...p, pdf: null, els: p.els.map((e) => (e.type === "image" ? { ...e, asset: null } : e)) })) };
}

export async function saveStarterDoc(id: number, input: { doc?: unknown; title?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const s = await getStarter(id);
  if (!s) return { ok: false, error: "That starter template was not found." };
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (input.doc !== undefined) {
    const d = cleanStarter(input.doc);
    if (!d) return { ok: false, error: "A starter needs at least one page." };
    sets.push("doc = ?", "kind = ?");
    vals.push(JSON.stringify(d), d.kind);
  }
  if (typeof input.title === "string" && input.title.trim()) { sets.push("title = ?"); vals.push(input.title.trim().slice(0, 160)); }
  if (!sets.length) return { ok: true };
  await exec(`UPDATE pd_starters SET ${sets.join(", ")} WHERE id = ?`, [...vals, id]);
  return { ok: true };
}

export async function createStarter(title: string, w: number, h: number, kind: "document" | "presentation"): Promise<number> {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "starter";
  let slug = base;
  for (let i = 2; await one("SELECT id FROM pd_starters WHERE slug = ?", [slug]); i++) slug = `${base}-${i}`;
  const { insertId } = await exec("INSERT INTO pd_starters (slug, title, category, kind, doc, sort_order, active) VALUES (?, ?, 'general', ?, ?, 200, 0)", [slug, title.slice(0, 160), kind, JSON.stringify(newDoc(w, h, kind))]);
  return insertId;
}

export async function duplicateStarter(id: number): Promise<number | null> {
  const s = await getStarter(id);
  if (!s) return null;
  let slug = `${s.slug}-copy`;
  for (let i = 2; await one("SELECT id FROM pd_starters WHERE slug = ?", [slug]); i++) slug = `${s.slug}-copy-${i}`;
  const { insertId } = await exec("INSERT INTO pd_starters (slug, title, category, description, kind, doc, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, ?, 0)", [slug.slice(0, 60), `${s.title} (copy)`.slice(0, 160), s.category, s.description, s.kind, s.doc, s.sort_order + 1]);
  return insertId;
}

export const starterStats = () =>
  query<{ starter_id: number; n: number }>("SELECT starter_id, COUNT(*) AS n FROM pd_templates WHERE starter_id IS NOT NULL AND deleted_at IS NULL GROUP BY starter_id");

export const recentOwners = () =>
  query<{ owner_role: string; owner_id: number; designs: number; last_at: string }>(
    "SELECT owner_role, owner_id, COUNT(*) AS designs, MAX(updated_at) AS last_at FROM pd_templates WHERE deleted_at IS NULL GROUP BY owner_role, owner_id ORDER BY last_at DESC LIMIT 15",
  );

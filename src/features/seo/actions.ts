"use server";

import { revalidatePath } from "next/cache";
import { publicChanged } from "@/lib/publicCache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exec, one, query, transaction } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { slugify } from "@/lib/format";
import { AI_BOTS, clearSeoCache, SEO_DEFAULTS } from "./settings";
import { readingMinutes } from "./markdown";
import { clearLlmsCache } from "./llms";
import { REFRESH_CHECKLIST, runDaily } from "./daily";
import { contentHash, parseFaqText } from "./contentUtil";
import { requirePermission } from "@/features/admin/access";

// Staff-only server actions for Admin → SEO. Every one starts with requirePermission("seo", "edit") and validates input with zod.
const str = (max: number) => z.string().trim().max(max);
const opt = (max: number) => str(max).optional().transform((v) => (v ? v : null));
const staff = () => requirePermission("seo", "edit");
const done = (path = "/admin/seo") => { revalidatePath(path); clearLlmsCache(); };

const lines = (v: string) => v.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const PostSchema = z.object({
  id: z.coerce.number().int().min(0).default(0),
  title: str(200).min(3),
  slug: str(160).optional(),
  type: z.enum(["post", "vlog", "faq", "guide", "comparison", "news"]),
  summary: opt(500),
  body: str(120000).optional().default(""),
  takeaways: str(4000).optional().default(""),
  faq: str(20000).optional().default(""),
  transcript: str(120000).optional().default(""),
  hero_image: opt(255), video_url: opt(400), poster: opt(255),
  duration_sec: z.coerce.number().int().min(0).max(86400).optional().transform((v) => v || null),
  search_intent: z.enum(["informational", "commercial", "transactional", "navigational"]).default("informational"),
  primary_keyword: opt(160),
  category: str(60).min(1).default("Getting started"),
  tags: opt(255), state: opt(80), city: opt(80),
  author_name: str(120).default("Sky Brand team"), author_title: opt(160),
  status: z.enum(["draft", "scheduled", "published"]),
  published_at: opt(30),
  review_due_at: opt(10),
  canonical_url: opt(300),
});

/** Create or edit a post. "Last updated" (updated_at) moves ONLY when the real content changes — never on a status/date/view change. */
export async function savePostAction(fd: FormData) {
  await staff();
  // Browsers submit textareas with CRLF; normalise so an unchanged save does not look like an edit.
  const p = PostSchema.parse(Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === "string" ? v.replace(/\r\n?/g, "\n") : v])));
  const take = lines(p.takeaways);
  const faq = parseFaqText(p.faq);
  const hash = contentHash(p.title, p.summary, p.body, p.transcript, take, faq);
  const mins = readingMinutes(p.body);
  const pub = p.published_at ? p.published_at.replace("T", " ").slice(0, 19) : null;
  let id = p.id;
  const slug = slugify(p.slug || p.title) || `post-${Date.now()}`;
  await transaction(async (conn) => {
    const cols = [slug, p.type, p.title, p.summary, JSON.stringify(take), p.body, JSON.stringify(faq), p.hero_image, p.video_url, p.poster, p.duration_sec, p.transcript || null, p.search_intent, p.primary_keyword, p.category, p.tags, p.state, p.city, p.author_name, p.author_title, p.status, mins, p.review_due_at, p.canonical_url];
    if (!id) {
      const r = await exec(
        `INSERT INTO sky_posts (slug, type, title, summary, key_takeaways, body, faq, hero_image, video_url, poster, duration_sec, transcript, search_intent, primary_keyword, category, tags, state, city, author_name, author_title, status, reading_minutes, review_due_at, canonical_url, published_at, updated_at, content_hash)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, ${p.status === "draft" ? "?" : "COALESCE(?, NOW())"}, ${p.status === "draft" ? "NULL" : "COALESCE(?, NOW())"}, ?)`,
        p.status === "draft" ? [...cols, pub, hash] : [...cols, pub, pub, hash],
        conn,
      );
      id = r.insertId;
    } else {
      const cur = await one<{ content_hash: string | null; published_at: string | null }>("SELECT content_hash, published_at FROM sky_posts WHERE id = ? FOR UPDATE", [id], conn);
      if (!cur) throw new Error("Post not found");
      const changed = cur.content_hash !== hash;
      await exec(
        `UPDATE sky_posts SET slug=?, type=?, title=?, summary=?, key_takeaways=?, body=?, faq=?, hero_image=?, video_url=?, poster=?, duration_sec=?, transcript=?, search_intent=?, primary_keyword=?, category=?, tags=?, state=?, city=?, author_name=?, author_title=?, status=?, reading_minutes=?, review_due_at=?, canonical_url=?,
           published_at = ${p.status === "draft" ? "published_at" : "COALESCE(?, published_at, NOW())"}, content_hash = ?${changed ? ", updated_at = NOW()" : ""} WHERE id = ?`,
        p.status === "draft" ? [...cols, hash, id] : [...cols, pub, hash, id],
        conn,
      );
    }
  });
  done("/admin/seo/content");
  revalidatePath("/blog");
  revalidatePath(`/blog/${slug}`);
  redirect(`/admin/seo/content/${id}?saved=1`);
}

export async function deletePostAction(fd: FormData) {
  await staff();
  const id = z.coerce.number().int().positive().parse(fd.get("id"));
  await exec("UPDATE sky_posts SET status = 'draft' WHERE id = ?", [id]); // unpublish, never hard-delete
  done("/admin/seo/content");
  revalidatePath("/blog/[slug]", "page");
}

/** One-click: question → draft post with a skeleton the editor fills in. */
export async function createPostFromQuestionAction(fd: FormData) {
  await staff();
  const id = z.coerce.number().int().positive().parse(fd.get("id"));
  const qn = await one<{ id: number; question: string; topic: string; intent: string }>("SELECT id, question, topic, intent FROM sky_seo_questions WHERE id = ?", [id]);
  if (!qn) return;
  let slug = slugify(qn.question.replace(/\?$/, ""));
  if (await one("SELECT 1 FROM sky_posts WHERE slug = ?", [slug])) slug = `${slug}-${Date.now() % 10000}`;
  const body = `## The short answer\nAnswer "${qn.question}" in two or three sentences here.\n\n## Step by step\n1. \n2. \n3. \n\n## Common mistakes\n- \n\n## What to do next\nLink to the relevant [guide](/blog) or [tool](/start).`;
  const r = await exec(
    `INSERT INTO sky_posts (slug, type, title, summary, key_takeaways, body, faq, search_intent, primary_keyword, category, status, question_id, reading_minutes)
     VALUES (?, 'post', ?, NULL, '[]', ?, ?, ?, ?, ?, 'draft', ?, 1)`,
    [slug, qn.question, body, JSON.stringify([{ q: qn.question, a: "" }]).replace(/"a":""/, '"a":"(write the short answer)"'), qn.intent, qn.question, qn.topic, qn.id],
  );
  await exec("UPDATE sky_seo_questions SET status = 'drafted', post_id = ? WHERE id = ?", [r.insertId, id]);
  done("/admin/seo/questions");
  redirect(`/admin/seo/content/${r.insertId}`);
}

export async function addQuestionAction(fd: FormData) {
  await staff();
  const d = z.object({ question: str(255).min(6), topic: str(60).default("Getting started"), priority: z.coerce.number().int().min(1).max(5).default(3), intent: z.enum(["informational", "commercial", "transactional", "navigational"]).default("informational") }).parse(Object.fromEntries(fd));
  await exec("INSERT IGNORE INTO sky_seo_questions (question, topic, intent, priority, source) VALUES (?,?,?,?, 'manual')", [d.question, d.topic || "Getting started", d.intent, d.priority]);
  done("/admin/seo/questions");
}

export async function setQuestionStatusAction(fd: FormData) {
  await staff();
  const d = z.object({ id: z.coerce.number().int().positive(), status: z.enum(["open", "drafted", "answered", "skipped"]) }).parse(Object.fromEntries(fd));
  await exec("UPDATE sky_seo_questions SET status = ? WHERE id = ?", [d.status, d.id]);
  done("/admin/seo/questions");
}

const SETTING_KEYS = new Set([...Object.keys(SEO_DEFAULTS), ...AI_BOTS.map((b) => b.key)]);
export async function saveSettingsAction(fd: FormData) {
  await staff();
  for (const [k, raw] of fd.entries()) {
    if (!SETTING_KEYS.has(k) || typeof raw !== "string") continue;
    let v = raw.trim().slice(0, 1000);
    if (k.startsWith("bot_")) v = v === "deny" ? "deny" : "allow";
    if (k === "ga_measurement_id" && v && !/^G-[A-Z0-9]{4,14}$/.test(v)) continue;
    if (k === "content_signal" && v && !/^[a-z-]+=(yes|no)(\s*,\s*[a-z-]+=(yes|no))*$/i.test(v)) continue;
    if (k === "gtm_id" && v && !/^GTM-[A-Z0-9]{4,10}$/.test(v)) continue;
    if (/^(local_min|stale)/.test(k)) v = String(Math.max(0, Math.min(10000, Number(v) || 0)));
    if (k.endsWith("_verification")) v = v.replace(/[^A-Za-z0-9_\-:.]/g, "");
    await exec("INSERT INTO sky_seo_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [k, v]);
  }
  clearSeoCache();
  done("/admin/seo/settings");
  revalidatePath("/robots.txt");
  revalidatePath("/", "layout"); // verification tags + analytics ids are in every cached public page
}

export async function saveSocialAction(fd: FormData) {
  await staff();
  const d = z.object({
    id: z.coerce.number().int().min(0).default(0),
    platform: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,30}$/),
    label: str(80).min(1), url: z.string().trim().url().max(300).refine((u) => /^https?:\/\//i.test(u)), handle: opt(80),
    sort_order: z.coerce.number().int().min(0).max(999).default(0),
  }).parse(Object.fromEntries(fd));
  const active = fd.get("is_active") ? 1 : 0;
  const placeholder = fd.get("is_placeholder") ? 1 : 0;
  await exec(
    `INSERT INTO sky_social_handles (platform, label, url, handle, is_active, is_placeholder, sort_order) VALUES (?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), url = VALUES(url), handle = VALUES(handle), is_active = VALUES(is_active), is_placeholder = VALUES(is_placeholder), sort_order = VALUES(sort_order)`,
    [d.platform, d.label, d.url, d.handle, active, placeholder, d.sort_order],
  );
  done("/admin/seo/settings");
  revalidatePath("/", "layout");
}

export async function deleteSocialAction(fd: FormData) {
  await staff();
  await exec("DELETE FROM sky_social_handles WHERE id = ?", [z.coerce.number().int().positive().parse(fd.get("id"))]);
  done("/admin/seo/settings");
  revalidatePath("/", "layout");
}

const SectionsSchema = z.array(z.object({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), heading: str(200).min(1), body: str(20000), href: z.string().max(200).optional(), tag: z.string().max(80).optional() })).min(1).max(40);

/** Save page content as a new version (old versions stay in sky_page_versions). Sections are edited as JSON. */
export async function savePageAction(fd: FormData) {
  await staff();
  const d = z.object({ slug: z.string().regex(/^[a-z0-9-]{2,80}$/), title: str(200).min(2), description: opt(400), sections: z.string().max(200000), status: z.enum(["draft", "published"]), effective_date: opt(10), admin_notes: opt(4000), note: opt(200) }).parse(Object.fromEntries(fd));
  let sections: z.infer<typeof SectionsSchema>;
  try { sections = SectionsSchema.parse(JSON.parse(d.sections)); } catch { redirect(`/admin/seo/pages/${d.slug}?error=sections`); }
  const json = JSON.stringify(sections);
  await transaction(async (conn) => {
    const cur = await one<{ id: number; version: number; sections: string; title: string }>("SELECT id, version, sections, title FROM sky_pages WHERE slug = ? FOR UPDATE", [d.slug], conn);
    if (!cur) throw new Error("Page not found");
    const changed = cur.sections !== json || cur.title !== d.title;
    const version = changed ? cur.version + 1 : cur.version;
    await exec("UPDATE sky_pages SET title=?, description=?, sections=?, status=?, effective_date=?, admin_notes=?, version=?, updated_at = IF(?, NOW(), updated_at) WHERE id=?", [d.title, d.description, json, d.status, d.effective_date, d.admin_notes, version, changed ? 1 : 0, cur.id], conn);
    if (changed) await exec("INSERT INTO sky_page_versions (page_id, version, title, sections, note) VALUES (?,?,?,?,?)", [cur.id, version, d.title, json, d.note], conn);
  });
  done("/admin/seo/pages");
  revalidatePath("/legal");
  publicChanged("content"); // about / FAQ / local pages / legal are cached public pages
  redirect(`/admin/seo/pages/${d.slug}?saved=1`);
}

export async function saveFactAction(fd: FormData) {
  await staff();
  const d = z.object({ id: z.coerce.number().int().min(0).default(0), competitor_id: z.coerce.number().int().positive(), claim: str(400).min(5), source_url: opt(300), source_note: opt(300), status: z.enum(["pending", "verified", "disputed", "retired"]), verify_by: str(10).min(8) }).parse(Object.fromEntries(fd));
  if (d.id) await exec("UPDATE sky_seo_facts SET claim=?, source_url=?, source_note=?, status=?, verify_by=?, verified_on = IF(?='verified', CURDATE(), verified_on) WHERE id=?", [d.claim, d.source_url, d.source_note, d.status, d.verify_by, d.status, d.id]);
  else await exec("INSERT INTO sky_seo_facts (competitor_id, claim, source_url, source_note, status, verify_by) VALUES (?,?,?,?,?,?)", [d.competitor_id, d.claim, d.source_url, d.source_note, d.status, d.verify_by]);
  if (d.status === "verified") await exec("UPDATE sky_competitors SET reviewed_on = CURDATE() WHERE id = ?", [d.competitor_id]);
  done("/admin/seo/compare");
  revalidatePath("/compare", "layout");
}

export async function saveCompetitorAction(fd: FormData) {
  await staff();
  const d = z.object({ id: z.coerce.number().int().positive(), intro: opt(4000), model_text: opt(4000), best_for: opt(2000), sky_better: str(4000).optional().default(""), status: z.enum(["draft", "published"]) }).parse(Object.fromEntries(fd));
  await exec("UPDATE sky_competitors SET intro=?, model_text=?, best_for=?, sky_better=?, status=? WHERE id=?", [d.intro, d.model_text, d.best_for, JSON.stringify(lines(d.sky_better)), d.status, d.id]);
  done("/admin/seo/compare");
  revalidatePath("/compare", "layout");
}

export async function toggleRefreshItemAction(fd: FormData) {
  await staff();
  const d = z.object({ id: z.coerce.number().int().positive(), key: z.string().max(30) }).parse(Object.fromEntries(fd));
  const r = await one<{ checklist: string | null }>("SELECT checklist FROM sky_seo_refresh WHERE id = ?", [d.id]);
  if (!r) return;
  const list = (JSON.parse(r.checklist || "null") as typeof REFRESH_CHECKLIST | null) ?? REFRESH_CHECKLIST;
  await exec("UPDATE sky_seo_refresh SET checklist = ? WHERE id = ?", [JSON.stringify(list.map((i) => (i.key === d.key ? { ...i, done: !i.done } : i))), d.id]);
  done("/admin/seo/content");
}

export async function closeRefreshAction(fd: FormData) {
  await staff();
  const d = z.object({ id: z.coerce.number().int().positive(), status: z.enum(["done", "dismissed"]) }).parse(Object.fromEntries(fd));
  // Closing does NOT touch the post's "last updated": only a real edit does.
  await exec("UPDATE sky_seo_refresh SET status = ?, done_at = NOW() WHERE id = ?", [d.status, d.id]);
  done("/admin/seo/content");
}

export async function runDailyNowAction() {
  await staff();
  await runDaily({ fetchPages: true });
  done("/admin/seo");
}

void query;

// ── Storefront SEO (entrepreneurs edit their own store / product fields) ─────────────────────
const StoreSeoSchema = z.object({
  scope: z.enum(["store", "product"]), ref_id: z.coerce.number().int().positive(),
  meta_title: opt(70), meta_description: opt(170), keywords: opt(200), og_image: opt(255),
});

/** Embed `StorefrontSeoEditor` in Engine → Storefront. Ownership is checked against the signed-in entrepreneur's id. */
export async function saveStoreSeoAction(fd: FormData) {
  const session = await requireRole("entrepreneur", "/engine");
  const d = StoreSeoSchema.parse(Object.fromEntries(fd));
  const owns = d.scope === "store"
    ? await one("SELECT 1 FROM user_websites WHERE id = ? AND user_id = ?", [d.ref_id, session.uid])
    : await one("SELECT 1 FROM product_list WHERE id = ? AND eb_vendor_id = ?", [d.ref_id, session.uid]);
  if (!owns) throw new Error("Not your store or product");
  const noindex = fd.get("noindex") ? 1 : 0;
  await exec(
    `INSERT INTO sky_seo_store (scope, ref_id, owner_id, meta_title, meta_description, keywords, og_image, noindex) VALUES (?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE meta_title = VALUES(meta_title), meta_description = VALUES(meta_description), keywords = VALUES(keywords), og_image = VALUES(og_image), noindex = VALUES(noindex)`,
    [d.scope, d.ref_id, session.uid, d.meta_title, d.meta_description, d.keywords, d.og_image, noindex],
  );
  revalidatePath("/engine/storefront");
}

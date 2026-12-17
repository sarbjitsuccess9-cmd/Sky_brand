"use server";

import { revalidatePath } from "next/cache";
import { exec, one, query } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { idSlug, parseIdSlug, slugify } from "@/lib/format";
import { field } from "@/lib/utils";
import { parseCsvObjects } from "./csv";
import { ENGINES, KW_INTENTS, KW_STATUSES, normTerm, TARGET_TYPES, type TargetType } from "./types";

// Admin → Keywords. Every action: requirePermission("keywords", …) first, validate, write, audit, revalidate, toast message.
const MODULE = "keywords";
const PATH = "/admin/keywords";
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (message: string) => {
  revalidatePath(PATH, "layout");
  return res(true, message);
};
const log = (action: string, targetId: string | number | null, detail: string, extra: { before?: unknown; after?: unknown } = {}) =>
  audit({ action, module: MODULE, targetType: "keyword", targetId, detail, ...extra });
const oneOf = <T extends readonly string[]>(list: T, v: string): v is T[number] => (list as readonly string[]).includes(v);
const intOrNull = (s: string, min: number, max: number) => {
  if (s === "") return null;
  const n = Math.round(Number(s.replace(/,/g, "")));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};

/* ── Keywords ─────────────────────────────────────────────────────────────────────────── */
function readKeyword(fd: FormData) {
  const term = field(fd, "term").replace(/\s+/g, " ").slice(0, 160);
  const intent = field(fd, "intent");
  const status = field(fd, "status");
  return {
    term,
    norm: normTerm(term),
    language: (field(fd, "language") || "en").toLowerCase().slice(0, 10),
    intent: oneOf(KW_INTENTS, intent) ? intent : "informational",
    status: oneOf(KW_STATUSES, status) ? status : "idea",
    difficulty: intOrNull(field(fd, "difficulty"), 0, 100),
    priority: intOrNull(field(fd, "priority"), 1, 5) ?? 3,
    volume: intOrNull(field(fd, "monthly_volume"), 0, 2_000_000_000),
    cluster: Number(field(fd, "cluster_id")) || null,
    owner: Number(field(fd, "owner_staff_id")) || null,
    notes: field(fd, "notes").slice(0, 4000) || null,
  };
}

export async function saveKeywordAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = Number(field(fd, "id")) || 0;
  const k = readKeyword(fd);
  if (k.norm.length < 2) return res(false, "Type the keyword or phrase people search for.");
  const dup = await one<{ id: number }>("SELECT id FROM sky_keywords WHERE term_norm = ? AND language = ? AND id <> ?", [k.norm, k.language, id]);
  if (dup) return res(false, "That keyword is already in the bank.");
  if (k.cluster && !(await one("SELECT id FROM sky_keyword_clusters WHERE id = ?", [k.cluster]))) return res(false, "Pick a cluster that exists.");
  if (id) {
    const before = await one("SELECT term, status, intent, priority, monthly_volume, cluster_id FROM sky_keywords WHERE id = ?", [id]);
    if (!before) return res(false, "Keyword not found.");
    await exec(
      `UPDATE sky_keywords SET term = ?, term_norm = ?, language = ?, intent = ?, difficulty = ?, priority = ?, monthly_volume = ?, status = ?, cluster_id = ?, owner_staff_id = ?, notes = ? WHERE id = ?`,
      [k.term, k.norm, k.language, k.intent, k.difficulty, k.priority, k.volume, k.status, k.cluster, k.owner, k.notes, id],
    );
    await log("keyword.update", id, k.term, { before, after: { term: k.term, status: k.status, intent: k.intent, priority: k.priority, monthly_volume: k.volume, cluster_id: k.cluster } });
    return done("Keyword saved");
  }
  const r = await exec(
    `INSERT INTO sky_keywords (term, term_norm, language, intent, difficulty, priority, monthly_volume, status, cluster_id, owner_staff_id, notes, source, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?)`,
    [k.term, k.norm, k.language, k.intent, k.difficulty, k.priority, k.volume, k.status, k.cluster, k.owner, k.notes, s.uid],
  );
  await log("keyword.create", r.insertId, k.term);
  return done("Keyword added to the bank");
}

export async function deleteKeywordAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = Number(field(fd, "id"));
  const k = await one<{ term: string }>("SELECT term FROM sky_keywords WHERE id = ?", [id]);
  if (!k) return res(false, "Keyword not found.");
  await exec("DELETE FROM sky_keyword_targets WHERE keyword_id = ?", [id]);
  await exec("DELETE FROM sky_keyword_ranks WHERE keyword_id = ?", [id]);
  await exec("DELETE FROM sky_keywords WHERE id = ?", [id]);
  await log("keyword.delete", id, k.term);
  return done(`"${k.term}" deleted`);
}

/** Bulk change for the ticked rows: status, cluster, owner, or delete. */
export async function bulkKeywordsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const op = field(fd, "op");
  await requirePermission(MODULE, op === "delete" ? "delete" : "edit");
  const ids = fd.getAll("ids").map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
  if (!ids.length) return res(false, "Tick at least one keyword first.");
  const val = field(fd, "value");
  if (op === "status") {
    if (!oneOf(KW_STATUSES, val)) return res(false, "Pick a status.");
    await exec("UPDATE sky_keywords SET status = ? WHERE id IN (?)", [val, ids]);
  } else if (op === "cluster") {
    const c = val === "none" ? null : Number(val);
    if (c && !(await one("SELECT id FROM sky_keyword_clusters WHERE id = ?", [c]))) return res(false, "Pick a cluster.");
    await exec("UPDATE sky_keywords SET cluster_id = ? WHERE id IN (?)", [c, ids]);
  } else if (op === "owner") {
    await exec("UPDATE sky_keywords SET owner_staff_id = ? WHERE id IN (?)", [Number(val) || null, ids]);
  } else if (op === "priority") {
    await exec("UPDATE sky_keywords SET priority = ? WHERE id IN (?)", [Math.min(5, Math.max(1, Number(val) || 3)), ids]);
  } else if (op === "delete") {
    await exec("DELETE FROM sky_keyword_targets WHERE keyword_id IN (?)", [ids]);
    await exec("DELETE FROM sky_keyword_ranks WHERE keyword_id IN (?)", [ids]);
    await exec("DELETE FROM sky_keywords WHERE id IN (?)", [ids]);
  } else return res(false, "Pick what to do with the selected keywords.");
  await log(`keyword.bulk.${op}`, null, `${ids.length} keyword(s)${val ? ` → ${val}` : ""}`);
  return done(`${ids.length} keyword${ids.length === 1 ? "" : "s"} updated`);
}

/* ── Clusters ─────────────────────────────────────────────────────────────────────────── */
export async function saveClusterAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = Number(field(fd, "id")) || 0;
  const name = field(fd, "name").slice(0, 120);
  if (name.length < 2) return res(false, "Give the cluster a name.");
  const dup = await one("SELECT id FROM sky_keyword_clusters WHERE name = ? AND id <> ?", [name, id]);
  if (dup) return res(false, "A cluster with that name exists.");
  if (id) await exec("UPDATE sky_keyword_clusters SET name = ?, topic = ?, description = ? WHERE id = ?", [name, field(fd, "topic").slice(0, 80), field(fd, "description").slice(0, 255) || null, id]);
  else await exec("INSERT INTO sky_keyword_clusters (name, topic, description) VALUES (?, ?, ?)", [name, field(fd, "topic").slice(0, 80), field(fd, "description").slice(0, 255) || null]);
  await audit({ action: id ? "keyword.cluster.update" : "keyword.cluster.create", module: MODULE, targetType: "keyword_cluster", targetId: id || null, detail: name });
  return done(id ? "Cluster saved" : "Cluster created");
}

export async function deleteClusterAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = Number(field(fd, "id"));
  const c = await one<{ name: string }>("SELECT name FROM sky_keyword_clusters WHERE id = ?", [id]);
  if (!c) return res(false, "Cluster not found.");
  await exec("UPDATE sky_keywords SET cluster_id = NULL WHERE cluster_id = ?", [id]);
  await exec("DELETE FROM sky_keyword_clusters WHERE id = ?", [id]);
  await audit({ action: "keyword.cluster.delete", module: MODULE, targetType: "keyword_cluster", targetId: id, detail: c.name });
  return done(`Cluster "${c.name}" deleted — its keywords are kept`);
}

/* ── Mapping a keyword to a page ──────────────────────────────────────────────────────── */
/** Turns what staff typed into a real site path (checked against the database where the target is an entity). */
export async function resolveTarget(type: TargetType, raw: string): Promise<{ ok: true; path: string; title: string | null } | { ok: false; error: string }> {
  await requirePermission(MODULE, "view");
  const ref = raw.trim();
  if (!ref) return { ok: false, error: "Say which page this keyword belongs to." };
  const cleanPath = (p: string) => {
    const x = p.split(/[?#]/)[0]!.replace(/\/{2,}/g, "/");
    return x.length > 1 ? x.replace(/\/$/, "") : x;
  };
  if (type === "page" || type === "other") {
    const p = ref.replace(/^https?:\/\/[^/]+/i, "");
    if (!p.startsWith("/") || /\s/.test(p) || p.length > 250) return { ok: false, error: "Use a site path that starts with /, for example /start." };
    return { ok: true, path: cleanPath(p), title: null };
  }
  if (type === "blog") {
    const slug = ref.replace(/^https?:\/\/[^/]+/i, "").replace(/^\/?blog\//, "").replace(/\/$/, "");
    const post = await one<{ slug: string; title: string }>("SELECT slug, title FROM sky_posts WHERE slug = ?", [slug]);
    return post ? { ok: true, path: `/blog/${post.slug}`, title: post.title } : { ok: false, error: "No blog post has that slug (Admin → SEO → Content)." };
  }
  if (type === "product") {
    const m = ref.match(/\/shop\/p\/([^/?#]+)/);
    const id = /^\d+$/.test(ref) ? Number(ref) : parseIdSlug(m?.[1] ?? ref);
    const p = id ? await one<{ id: number; name: string }>("SELECT id, name FROM product_list WHERE id = ? AND delete_flag = 0", [id]) : null;
    return p ? { ok: true, path: `/shop/p/${idSlug(p.id, p.name)}`, title: p.name } : { ok: false, error: "That product doesn't exist." };
  }
  if (type === "category") {
    const m = ref.match(/\/shop\/category\/([^/?#]+)/);
    const id = /^\d+$/.test(ref) ? Number(ref) : parseIdSlug(m?.[1] ?? ref);
    const c = id ? await one<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE id = ? AND delete_flag = 0", [id]) : null;
    return c ? { ok: true, path: `/shop/category/${idSlug(c.id, c.name)}`, title: c.name } : { ok: false, error: "That category doesn't exist." };
  }
  if (type === "city") {
    const parts = ref.replace(/^https?:\/\/[^/]+/i, "").replace(/^\/?in\//, "").split("/").map((x) => slugify(x)).filter(Boolean);
    if (parts.length < 1 || parts.length > 3) return { ok: false, error: "Write it as state/city, for example maharashtra/pune." };
    return { ok: true, path: `/in/${parts.join("/")}`, title: parts.join(" / ") };
  }
  const slug = ref.replace(/^https?:\/\/[^/]+/i, "").replace(/^\/?store\//, "").replace(/\/$/, "");
  const w = await one<{ subdomain: string }>("SELECT subdomain FROM user_websites WHERE subdomain = ?", [slug]);
  return w ? { ok: true, path: `/store/${w.subdomain}`, title: w.subdomain } : { ok: false, error: "No storefront has that address." };
}

export async function addTargetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const keywordId = Number(field(fd, "keyword_id"));
  const type = field(fd, "target_type");
  if (!oneOf(TARGET_TYPES, type)) return res(false, "Pick the kind of page.");
  const kw = await one<{ term: string }>("SELECT term FROM sky_keywords WHERE id = ?", [keywordId]);
  if (!kw) return res(false, "Keyword not found.");
  const t = await resolveTarget(type, field(fd, "target_ref"));
  if (!t.ok) return res(false, t.error);
  const primary = fd.get("is_primary") === null ? 1 : fd.get("is_primary") === "0" ? 0 : 1;
  const r = await exec("INSERT IGNORE INTO sky_keyword_targets (keyword_id, target_type, target_ref, target_path, target_title, is_primary) VALUES (?, ?, ?, ?, ?, ?)", [keywordId, type, field(fd, "target_ref").slice(0, 190), t.path, t.title, primary]);
  if (!r.affectedRows) return res(false, "That page is already mapped to this keyword.");
  await log("keyword.target.add", keywordId, `${kw.term} → ${t.path}`);
  const clash = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_keyword_targets WHERE keyword_id = ? AND is_primary = 1", [keywordId]);
  return done(primary && Number(clash?.n) > 1 ? `Mapped to ${t.path} — heads up: two pages now compete for "${kw.term}"` : `Mapped to ${t.path}`);
}

export async function removeTargetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = Number(field(fd, "id"));
  const t = await one<{ keyword_id: number; target_path: string }>("SELECT keyword_id, target_path FROM sky_keyword_targets WHERE id = ?", [id]);
  if (!t) return res(false, "Mapping not found.");
  await exec("DELETE FROM sky_keyword_targets WHERE id = ?", [id]);
  await log("keyword.target.remove", t.keyword_id, t.target_path);
  return done("Mapping removed");
}

/** Make one page the primary target and demote the others (resolves a cannibalisation warning). */
export async function makePrimaryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = Number(field(fd, "id"));
  const t = await one<{ keyword_id: number; target_path: string }>("SELECT keyword_id, target_path FROM sky_keyword_targets WHERE id = ?", [id]);
  if (!t) return res(false, "Mapping not found.");
  await exec("UPDATE sky_keyword_targets SET is_primary = (id = ?) WHERE keyword_id = ?", [id, t.keyword_id]);
  await log("keyword.target.primary", t.keyword_id, `Primary page is now ${t.target_path}`);
  return done("Done — only that page is the primary target now");
}

/* ── Rank tracker ─────────────────────────────────────────────────────────────────────── */
const parseDay = (s: string) => {
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? s.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!m) return null;
  const iso = m[1]!.length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 86_400_000 ? null : iso;
};

export async function addRankAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const keywordId = Number(field(fd, "keyword_id"));
  const kw = await one<{ term: string }>("SELECT term FROM sky_keywords WHERE id = ?", [keywordId]);
  if (!kw) return res(false, "Keyword not found.");
  const day = parseDay(field(fd, "tracked_on")) ?? new Date().toISOString().slice(0, 10);
  const pos = field(fd, "position").toLowerCase();
  const position = pos === "" || pos === "100+" || pos === "-" ? 0 : Math.round(Number(pos.replace("#", "")));
  if (!Number.isFinite(position) || position < 0 || position > 1000) return res(false, "Position must be a number from 1 to 100 (or leave it empty for “not in the first 100”).");
  const engine = oneOf(ENGINES, field(fd, "engine")) ? field(fd, "engine") : "google";
  await exec(
    `INSERT INTO sky_keyword_ranks (keyword_id, engine, tracked_on, position, url, source, created_by) VALUES (?, ?, ?, ?, ?, 'manual', ?)
     ON DUPLICATE KEY UPDATE position = VALUES(position), url = VALUES(url), created_by = VALUES(created_by)`,
    [keywordId, engine, day, position, field(fd, "url").slice(0, 255) || null, s.uid],
  );
  await log("keyword.rank.add", keywordId, `${kw.term}: ${position || "100+"} on ${day} (${engine})`);
  return done(`Position saved for ${day}`);
}

export async function deleteRankAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = Number(field(fd, "id"));
  const r = await one<{ keyword_id: number; tracked_on: string }>("SELECT keyword_id, tracked_on FROM sky_keyword_ranks WHERE id = ?", [id]);
  if (!r) return res(false, "Reading not found.");
  await exec("DELETE FROM sky_keyword_ranks WHERE id = ?", [id]);
  await log("keyword.rank.delete", r.keyword_id, `Reading of ${String(r.tracked_on).slice(0, 10)} removed`);
  return done("Reading removed");
}

async function readCsvInput(fd: FormData): Promise<string> {
  const f = fd.get("file");
  if (f && typeof f !== "string" && f.size > 0) {
    if (f.size > 2_000_000) throw new Error("The file is larger than 2 MB — split it.");
    return await f.text();
  }
  return field(fd, "csv");
}

/** CSV columns: keyword, date, position[, engine][, url]. */
export async function importRanksAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  let text = "";
  try {
    text = await readCsvInput(fd);
  } catch (e) {
    return res(false, e instanceof Error ? e.message : "Couldn't read the file.");
  }
  const { rows, missing } = parseCsvObjects(text, { keyword: ["term", "query", "phrase"], date: ["tracked_on", "day", "checked_on"], position: ["rank", "pos", "ranking"], engine: ["search_engine"], url: ["page", "landing_page"] });
  if (missing.length || !rows.length) return res(false, "I need a header row with at least: keyword, date, position.");
  const createMissing = fd.get("create_missing") === "on";
  const bank = new Map((await query<{ id: number; term_norm: string }>("SELECT id, term_norm FROM sky_keywords WHERE language = 'en' LIMIT 50000")).map((k) => [k.term_norm, k.id]));
  let saved = 0;
  let created = 0;
  const skipped: string[] = [];
  for (const r of rows.slice(0, 5000)) {
    const norm = normTerm(r.keyword ?? "");
    const day = parseDay(r.date ?? "");
    const p = (r.position ?? "").toLowerCase().replace("#", "");
    const position = p === "" || p === "100+" || p === "-" ? 0 : Math.round(Number(p));
    if (!norm || !day || !Number.isFinite(position) || position < 0 || position > 1000) { if (skipped.length < 5) skipped.push(norm || "(blank)"); continue; }
    let id = bank.get(norm);
    if (!id && createMissing) {
      id = (await exec("INSERT IGNORE INTO sky_keywords (term, term_norm, language, status, source, created_by) VALUES (?, ?, 'en', 'target', 'import', ?)", [norm, norm, s.uid])).insertId || (await one<{ id: number }>("SELECT id FROM sky_keywords WHERE term_norm = ? AND language = 'en'", [norm]))?.id;
      if (id) { bank.set(norm, id); created++; }
    }
    if (!id) { if (skipped.length < 5) skipped.push(norm); continue; }
    const engine = oneOf(ENGINES, (r.engine ?? "").toLowerCase()) ? r.engine!.toLowerCase() : "google";
    await exec(
      `INSERT INTO sky_keyword_ranks (keyword_id, engine, tracked_on, position, url, source, created_by) VALUES (?, ?, ?, ?, ?, 'import', ?)
       ON DUPLICATE KEY UPDATE position = VALUES(position), url = VALUES(url), source = 'import'`,
      [id, engine, day, position, (r.url ?? "").slice(0, 255) || null, s.uid],
    );
    saved++;
  }
  await log("keyword.rank.import", null, `${saved} reading(s) imported, ${created} keyword(s) created, ${rows.length - saved} skipped`);
  return done(`${saved} reading${saved === 1 ? "" : "s"} imported${created ? `, ${created} new keyword${created === 1 ? "" : "s"}` : ""}${rows.length - saved ? `. Skipped ${rows.length - saved}${skipped.length ? ` (e.g. ${skipped.join(", ")})` : ""}` : ""}`);
}

/* ── Import keywords (CSV) ────────────────────────────────────────────────────────────── */
/** CSV columns: keyword[, intent, volume, difficulty, priority, status, cluster, language, notes, target]. */
export async function importKeywordsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  let text = "";
  try {
    text = await readCsvInput(fd);
  } catch (e) {
    return res(false, e instanceof Error ? e.message : "Couldn't read the file.");
  }
  const { rows, missing } = parseCsvObjects(text, {
    keyword: ["term", "query", "phrase"], intent: ["search_intent"], volume: ["monthly_volume", "searches", "search_volume"], difficulty: ["kd", "keyword_difficulty"],
    priority: [], status: [], cluster: ["topic", "group"], language: ["lang"], notes: ["note", "comment"], target: ["target_page", "url", "page"],
  });
  if (missing.length || !rows.length) return res(false, "I need a header row with at least a “keyword” column.");
  const clusters = new Map((await query<{ id: number; name: string }>("SELECT id, name FROM sky_keyword_clusters")).map((c) => [c.name.toLowerCase(), c.id]));
  let added = 0;
  let updated = 0;
  let skipped = 0;
  let mapped = 0;
  for (const r of rows.slice(0, 5000)) {
    const norm = normTerm(r.keyword ?? "");
    if (norm.length < 2) { skipped++; continue; }
    const lang = (r.language || "en").toLowerCase().slice(0, 10);
    const intent = oneOf(KW_INTENTS, (r.intent ?? "").toLowerCase()) ? r.intent!.toLowerCase() : "informational";
    const status = oneOf(KW_STATUSES, (r.status ?? "").toLowerCase()) ? r.status!.toLowerCase() : "idea";
    let cluster: number | null = null;
    if (r.cluster) {
      cluster = clusters.get(r.cluster.toLowerCase()) ?? null;
      if (!cluster) {
        cluster = (await exec("INSERT IGNORE INTO sky_keyword_clusters (name) VALUES (?)", [r.cluster.slice(0, 120)])).insertId || (await one<{ id: number }>("SELECT id FROM sky_keyword_clusters WHERE name = ?", [r.cluster.slice(0, 120)]))?.id || null;
        if (cluster) clusters.set(r.cluster.toLowerCase(), cluster);
      }
    }
    const vals = [r.keyword!.replace(/\s+/g, " ").slice(0, 160), norm, lang, intent, intOrNull(r.difficulty ?? "", 0, 100), intOrNull(r.priority ?? "", 1, 5) ?? 3, intOrNull(r.volume ?? "", 0, 2_000_000_000), status, cluster, (r.notes ?? "").slice(0, 4000) || null, s.uid];
    const ins = await exec(
      `INSERT INTO sky_keywords (term, term_norm, language, intent, difficulty, priority, monthly_volume, status, cluster_id, notes, source, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'import', ?)
       ON DUPLICATE KEY UPDATE monthly_volume = COALESCE(VALUES(monthly_volume), monthly_volume), difficulty = COALESCE(VALUES(difficulty), difficulty),
         cluster_id = COALESCE(cluster_id, VALUES(cluster_id))`,
      vals,
    );
    if (ins.affectedRows === 1) added++; else updated++;
    if (r.target) {
      const kid = ins.insertId || (await one<{ id: number }>("SELECT id FROM sky_keywords WHERE term_norm = ? AND language = ?", [norm, lang]))?.id;
      const t = kid && r.target.startsWith("/") ? await resolveTarget("page", r.target) : null;
      if (kid && t?.ok) mapped += (await exec("INSERT IGNORE INTO sky_keyword_targets (keyword_id, target_type, target_ref, target_path, is_primary) VALUES (?, 'page', ?, ?, 1)", [kid, r.target.slice(0, 190), t.path])).affectedRows;
    }
  }
  await log("keyword.import", null, `${added} added, ${updated} updated, ${skipped} skipped, ${mapped} mapped`);
  return done(`${added} keyword${added === 1 ? "" : "s"} added, ${updated} updated${mapped ? `, ${mapped} mapped to pages` : ""}${skipped ? `, ${skipped} skipped` : ""}`);
}

/* ── Search-log mining ────────────────────────────────────────────────────────────────── */
export async function addFromSearchAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const qs = fd.getAll("q").map((x) => normTerm(String(x))).filter((x) => x.length >= 3).slice(0, 100);
  if (!qs.length) return res(false, "Tick at least one search.");
  let added = 0;
  for (const q of qs) {
    const vol = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_search_log WHERE q = ? AND created_at >= NOW() - INTERVAL 30 DAY", [q]);
    added += (await exec("INSERT IGNORE INTO sky_keywords (term, term_norm, language, intent, status, source, notes, created_by) VALUES (?, ?, 'en', 'informational', 'idea', 'search_log', ?, ?)", [q, q, `Searched ${vol?.n ?? 0}× on Sky Brand in the last 30 days.`, s.uid])).affectedRows;
  }
  await log("keyword.search.add", null, `${added} of ${qs.length} searches added as ideas`);
  return done(added ? `${added} search${added === 1 ? "" : "es"} added as keyword ideas` : "They were already in the bank");
}

/** One click: add the most-searched phrases that no keyword covers yet. */
export async function suggestFromSearchAction(_p: ActionResult, _fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const { mineSearches } = await import("./queries");
  const { rows } = await mineSearches(30, 60);
  const fresh = rows.filter((r) => !r.tracked && !r.dismissed && r.q.length >= 3 && r.searches >= 2).slice(0, 20);
  let added = 0;
  for (const r of fresh) added += (await exec("INSERT IGNORE INTO sky_keywords (term, term_norm, language, intent, status, source, notes, created_by) VALUES (?, ?, 'en', 'informational', 'idea', 'search_log', ?, ?)", [r.q, r.q, `Searched ${r.searches}× in 30 days${r.zero ? `; ${r.zero} found nothing` : ""}.`, s.uid])).affectedRows;
  await log("keyword.search.suggest", null, `${added} suggestion(s) added`);
  return done(added ? `${added} keyword idea${added === 1 ? "" : "s"} added from what people searched` : "Nothing new to suggest — every popular search is already covered");
}

export async function dismissSearchAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const qs = fd.getAll("q").map((x) => normTerm(String(x))).filter(Boolean).slice(0, 100);
  if (!qs.length) return res(false, "Tick at least one search.");
  for (const q of qs) await exec("INSERT IGNORE INTO sky_keyword_dismissed (q_norm, dismissed_by) VALUES (?, ?)", [q, s.uid]);
  await log("keyword.search.dismiss", null, `${qs.length} search(es) ignored`);
  return done(`${qs.length} search${qs.length === 1 ? "" : "es"} ignored`);
}

/** Hand zero-result or uncovered searches to the SEO question bank (Admin → SEO → Questions) so the daily job can surface them. */
export async function sendToQuestionBankAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  await requirePermission("seo", "edit");
  const qs = fd.getAll("q").map((x) => normTerm(String(x))).filter((x) => x.length >= 3).slice(0, 100);
  if (!qs.length) return res(false, "Tick at least one search.");
  let added = 0;
  for (const q of qs) {
    const question = (/^(how|what|why|when|where|can|do|is|which)\b/.test(q) ? q : `What should I know about ${q}?`).replace(/^./, (c) => c.toUpperCase()).slice(0, 255);
    added += (await exec("INSERT IGNORE INTO sky_seo_questions (question, topic, intent, priority, source, status) VALUES (?, 'Searches', 'informational', 4, 'keywords', 'open')", [question])).affectedRows;
  }
  await log("keyword.search.questions", null, `${added} question(s) sent to the SEO question bank`);
  revalidatePath("/admin/seo", "layout");
  return done(added ? `${added} question${added === 1 ? "" : "s"} added to the SEO question bank` : "They are already in the question bank");
}

/** The three buttons under the search-miner table (one form, the clicked button's value picks the action). */
export async function mineBulkAction(prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const intent = field(fd, "intent");
  if (intent === "add") return addFromSearchAction(prev, fd);
  if (intent === "dismiss") return dismissSearchAction(prev, fd);
  if (intent === "questions") return sendToQuestionBankAction(prev, fd);
  return res(false, "Pick what to do with the ticked searches.");
}

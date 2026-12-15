import "server-only";
import { one, query } from "@/lib/db";
import { normTerm, type KeywordRow, type KwStatus, type RankRow, type TargetRow } from "./types";
import { activeStaffSql } from "@/features/admin/staff/legacy";

// Keyword bank reads. Writes live in actions.ts. Docs: docs/modules/keywords-ads.md

export type KwFilter = { q?: string; status?: string; intent?: string; cluster?: string; owner?: string; mapped?: string; sort?: string; page?: number; pageSize?: number };

const SORTS: Record<string, string> = {
  updated: "k.updated_at DESC",
  term: "k.term ASC",
  volume: "(k.monthly_volume IS NULL), k.monthly_volume DESC",
  priority: "k.priority DESC, k.monthly_volume DESC",
  rank: "(lp.position IS NULL), (lp.position = 0), lp.position ASC",
  difficulty: "(k.difficulty IS NULL), k.difficulty ASC",
};

function where(f: KwFilter) {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.q?.trim()) {
    w.push("(k.term LIKE ? OR k.notes LIKE ?)");
    p.push(`%${f.q.trim()}%`, `%${f.q.trim()}%`);
  }
  if (f.status) { w.push("k.status = ?"); p.push(f.status); }
  if (f.intent) { w.push("k.intent = ?"); p.push(f.intent); }
  if (f.cluster === "none") w.push("k.cluster_id IS NULL");
  else if (Number(f.cluster)) { w.push("k.cluster_id = ?"); p.push(Number(f.cluster)); }
  if (Number(f.owner)) { w.push("k.owner_staff_id = ?"); p.push(Number(f.owner)); }
  if (f.mapped === "yes") w.push("EXISTS (SELECT 1 FROM sky_keyword_targets t WHERE t.keyword_id = k.id)");
  if (f.mapped === "no") w.push("NOT EXISTS (SELECT 1 FROM sky_keyword_targets t WHERE t.keyword_id = k.id)");
  if (f.mapped === "clash") w.push("(SELECT COUNT(*) FROM sky_keyword_targets t WHERE t.keyword_id = k.id AND t.is_primary = 1) > 1");
  return { sql: w.join(" AND "), p };
}

// Latest and previous rank per keyword (whichever engine was tracked last).
const RANK_JOIN = `
  LEFT JOIN sky_keyword_ranks lp ON lp.id = (SELECT r.id FROM sky_keyword_ranks r WHERE r.keyword_id = k.id ORDER BY r.tracked_on DESC, r.id DESC LIMIT 1)
  LEFT JOIN sky_keyword_ranks pp ON pp.id = (SELECT r.id FROM sky_keyword_ranks r WHERE r.keyword_id = k.id AND r.tracked_on < COALESCE(lp.tracked_on, '1970-01-01') AND r.engine = lp.engine ORDER BY r.tracked_on DESC, r.id DESC LIMIT 1)`;

const COLS = `k.id, k.term, k.language, k.intent, k.difficulty, k.priority, k.monthly_volume, k.status, k.cluster_id, c.name AS cluster_name, k.notes,
  k.owner_staff_id, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS owner_name, k.source, k.updated_at,
  (SELECT COUNT(*) FROM sky_keyword_targets t WHERE t.keyword_id = k.id) AS targets,
  (SELECT COUNT(*) FROM sky_keyword_targets t WHERE t.keyword_id = k.id AND t.is_primary = 1) AS primary_targets,
  lp.position AS last_pos, pp.position AS prev_pos, lp.tracked_on AS last_tracked`;
const FROM = `FROM sky_keywords k LEFT JOIN sky_keyword_clusters c ON c.id = k.cluster_id LEFT JOIN users u ON u.id = k.owner_staff_id ${RANK_JOIN}`;

const num = (r: KeywordRow): KeywordRow => ({
  ...r,
  difficulty: r.difficulty === null ? null : Number(r.difficulty),
  monthly_volume: r.monthly_volume === null ? null : Number(r.monthly_volume),
  priority: Number(r.priority),
  targets: Number(r.targets),
  primary_targets: Number(r.primary_targets),
  last_pos: r.last_pos === null ? null : Number(r.last_pos),
  prev_pos: r.prev_pos === null ? null : Number(r.prev_pos),
});

export async function listKeywords(f: KwFilter): Promise<{ rows: KeywordRow[]; total: number }> {
  const { sql, p } = where(f);
  const size = Math.min(500, f.pageSize ?? 25);
  const page = Math.max(1, f.page ?? 1);
  const total = await one<{ n: number }>(`SELECT COUNT(*) AS n ${FROM} WHERE ${sql}`, p);
  const rows = await query<KeywordRow>(`SELECT ${COLS} ${FROM} WHERE ${sql} ORDER BY ${SORTS[f.sort ?? ""] ?? SORTS.updated} LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size]);
  return { rows: rows.map(num), total: Number(total?.n ?? 0) };
}

/** Everything for the CSV export (capped). */
export async function exportKeywords(f: KwFilter): Promise<KeywordRow[]> {
  const { sql, p } = where(f);
  return (await query<KeywordRow>(`SELECT ${COLS} ${FROM} WHERE ${sql} ORDER BY k.term ASC LIMIT 20000`, p)).map(num);
}

export async function getKeyword(id: number): Promise<KeywordRow | null> {
  const r = await one<KeywordRow>(`SELECT ${COLS} ${FROM} WHERE k.id = ?`, [id]);
  return r ? num(r) : null;
}
export const listTargets = (keywordId: number) => query<TargetRow>("SELECT * FROM sky_keyword_targets WHERE keyword_id = ? ORDER BY is_primary DESC, id", [keywordId]);
export const listRanks = (keywordId: number, limit = 400) => query<RankRow>("SELECT * FROM sky_keyword_ranks WHERE keyword_id = ? ORDER BY tracked_on DESC, id DESC LIMIT ?", [keywordId, limit]);

export type ClusterRow = { id: number; name: string; topic: string; description: string | null; keywords: number; volume: number; mapped: number };
export const listClusters = () =>
  query<ClusterRow>(
    `SELECT c.id, c.name, c.topic, c.description, COUNT(k.id) AS keywords, COALESCE(SUM(k.monthly_volume), 0) AS volume,
            COALESCE(SUM(EXISTS (SELECT 1 FROM sky_keyword_targets t WHERE t.keyword_id = k.id)), 0) AS mapped
     FROM sky_keyword_clusters c LEFT JOIN sky_keywords k ON k.cluster_id = c.id GROUP BY c.id ORDER BY c.name`,
  ).then((r) => r.map((x) => ({ ...x, keywords: Number(x.keywords), volume: Number(x.volume), mapped: Number(x.mapped) })));

export async function keywordStats() {
  const r = await one<Record<string, number>>(
    `SELECT COUNT(*) AS total,
       COALESCE(SUM(status IN ('target','active')), 0) AS working,
       COALESCE(SUM(NOT EXISTS (SELECT 1 FROM sky_keyword_targets t WHERE t.keyword_id = k.id) AND status IN ('target','active')), 0) AS unmapped,
       COALESCE(SUM((SELECT COUNT(*) FROM sky_keyword_targets t WHERE t.keyword_id = k.id AND t.is_primary = 1) > 1), 0) AS clashes,
       COALESCE(SUM(monthly_volume), 0) AS volume
     FROM sky_keywords k`,
  );
  const tracked = await one<{ n: number; top10: number }>(
    `SELECT COUNT(*) AS n, COALESCE(SUM(position BETWEEN 1 AND 10), 0) AS top10 FROM sky_keyword_ranks r
     WHERE r.id = (SELECT r2.id FROM sky_keyword_ranks r2 WHERE r2.keyword_id = r.keyword_id ORDER BY r2.tracked_on DESC, r2.id DESC LIMIT 1)`,
  );
  return {
    total: Number(r?.total ?? 0), working: Number(r?.working ?? 0), unmapped: Number(r?.unmapped ?? 0), clashes: Number(r?.clashes ?? 0), volume: Number(r?.volume ?? 0),
    tracked: Number(tracked?.n ?? 0), top10: Number(tracked?.top10 ?? 0),
  };
}

export type Cannibal = { keyword_id: number; term: string; status: KwStatus; volume: number | null; pages: { path: string; title: string | null; type: string }[] };
/** Keywords that two or more different pages are meant to rank for. */
export async function cannibalisation(): Promise<Cannibal[]> {
  const rows = await query<{ keyword_id: number; term: string; status: KwStatus; monthly_volume: number | null; target_path: string; target_title: string | null; target_type: string }>(
    `SELECT k.id AS keyword_id, k.term, k.status, k.monthly_volume, t.target_path, t.target_title, t.target_type
     FROM sky_keywords k JOIN sky_keyword_targets t ON t.keyword_id = k.id AND t.is_primary = 1
     WHERE k.status <> 'retired' AND (SELECT COUNT(*) FROM sky_keyword_targets x WHERE x.keyword_id = k.id AND x.is_primary = 1) > 1
     ORDER BY k.monthly_volume DESC, k.term, t.id`,
  );
  const map = new Map<number, Cannibal>();
  for (const r of rows) {
    const c = map.get(r.keyword_id) ?? { keyword_id: r.keyword_id, term: r.term, status: r.status, volume: r.monthly_volume === null ? null : Number(r.monthly_volume), pages: [] };
    c.pages.push({ path: r.target_path, title: r.target_title, type: r.target_type });
    map.set(r.keyword_id, c);
  }
  return [...map.values()];
}

/** Key pages and published posts that no keyword points at yet. */
export async function unmappedPages(): Promise<{ path: string; title: string }[]> {
  const mapped = new Set((await query<{ p: string }>("SELECT DISTINCT target_path AS p FROM sky_keyword_targets")).map((r) => r.p));
  const posts = await query<{ slug: string; title: string }>("SELECT slug, title FROM sky_posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 200").catch(() => []);
  const pages = [["/", "Home"], ["/start", "Start your business"], ["/you", "Business Engine"], ["/shop", "Shop"], ["/faq", "FAQ"], ["/compare", "Compare"], ["/experts", "Experts"], ["/learn", "Academy"], ["/webinars", "Webinars"], ["/stores", "Stores"], ["/blog", "Blog"]] as const;
  return [...pages.map(([path, title]) => ({ path, title })), ...posts.map((p) => ({ path: `/blog/${p.slug}`, title: p.title }))].filter((p) => !mapped.has(p.path)).slice(0, 60);
}

/* ── Search-log mining ───────────────────────────────────────────────────────────────────── */
export type MinedSearch = { q: string; searches: number; avg_results: number; zero: number; last_at: string; tracked: string | null; dismissed: boolean };

export async function mineSearches(days = 30, limit = 100): Promise<{ rows: MinedSearch[]; total: number; zeroShare: number }> {
  const raw = await query<{ q: string; searches: number; avg_results: number; zero: number; last_at: string }>(
    `SELECT q, COUNT(*) AS searches, AVG(results) AS avg_results, SUM(results = 0) AS zero, MAX(created_at) AS last_at
     FROM sky_search_log WHERE created_at >= NOW() - INTERVAL ? DAY GROUP BY q ORDER BY searches DESC, last_at DESC LIMIT ?`,
    [days, 400],
  );
  const total = await one<{ n: number; z: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(results = 0), 0) AS z FROM sky_search_log WHERE created_at >= NOW() - INTERVAL ? DAY", [days]);
  const bank = (await query<{ term_norm: string }>("SELECT term_norm FROM sky_keywords LIMIT 20000")).map((k) => k.term_norm);
  const dismissed = new Set((await query<{ q_norm: string }>("SELECT q_norm FROM sky_keyword_dismissed")).map((d) => d.q_norm));
  const merged = new Map<string, MinedSearch>();
  for (const r of raw) {
    const n = normTerm(r.q);
    const m = merged.get(n);
    if (m) {
      m.searches += Number(r.searches);
      m.zero += Number(r.zero);
      continue;
    }
    const hit = bank.find((t) => t === n) ?? bank.find((t) => t.length >= 4 && n.length >= 4 && (n.includes(t) || t.includes(n)));
    merged.set(n, { q: n, searches: Number(r.searches), avg_results: Math.round(Number(r.avg_results)), zero: Number(r.zero), last_at: r.last_at, tracked: hit ?? null, dismissed: dismissed.has(n) });
  }
  const rows = [...merged.values()].sort((a, b) => b.searches - a.searches).slice(0, limit);
  return { rows, total: Number(total?.n ?? 0), zeroShare: total?.n ? Math.round((Number(total.z) / Number(total.n)) * 100) : 0 };
}

export const listStaffOptions = () => query<{ id: number; name: string }>(`SELECT id, TRIM(CONCAT(firstname, ' ', lastname)) AS name FROM users WHERE ${activeStaffSql("")} ORDER BY firstname LIMIT 200`);

/** Average position of tracked keywords per day (overview chart). */
export async function rankTrend(days = 90) {
  const rows = await query<{ day: string; avg_pos: number | null; n: number; top10: number }>(
    `SELECT tracked_on AS day, AVG(NULLIF(position, 0)) AS avg_pos, COUNT(*) AS n, COALESCE(SUM(position BETWEEN 1 AND 10), 0) AS top10
     FROM sky_keyword_ranks WHERE tracked_on >= CURDATE() - INTERVAL ? DAY GROUP BY tracked_on ORDER BY tracked_on`,
    [days],
  );
  return rows.map((r) => ({ day: String(r.day).slice(0, 10), avg: r.avg_pos === null ? null : Math.round(Number(r.avg_pos) * 10) / 10, n: Number(r.n), top10: Number(r.top10) }));
}

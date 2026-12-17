import "server-only";
import { exec, one, query } from "@/lib/db";
import { env } from "@/lib/env";
import { withDbLock } from "@/lib/lock";
import { absUrl, isPublicHttpsSite, siteUrl } from "./site";
import { getSeoSettings, seoNum } from "./settings";
import { allEntries } from "./sitemapData";
import { clearLlmsCache, getLlms } from "./llms";
import { listGuides, localBundle, localGate } from "./local";
import { wordCount, mdPlain } from "./markdown";
import { LIVE } from "./queries";
import { articleLd, breadcrumbLd, faqLd, organizationLd, videoLd, websiteLd } from "./jsonld";

// The daily SEO job (scripts/seo-daily.mjs → POST /api/seo/run). Idempotent: every step upserts or replaces today's rows.
type Issue = { severity: "error" | "warn" | "info"; check: string; url?: string; message: string };
export type DailySummary = Record<string, number | string | boolean>;

export const REFRESH_CHECKLIST = [
  { key: "facts", label: "Update facts, numbers, fees and thresholds against official sources", done: false },
  { key: "transcript", label: "Add or refresh the transcript / written version for any video", done: false },
  { key: "takeaways", label: "Check the summary and key takeaways still match the content", done: false },
  { key: "faq", label: "Add FAQs from the question bank or from search queries", done: false },
  { key: "links", label: "Add internal links to newer pages and fix broken ones", done: false },
];

const STATIC_ROUTES = new Set(["/", "/shop", "/start", "/business", "/learn", "/experts", "/webinars", "/warehousing", "/you", "/mlm", "/stores", "/support", "/compare", "/faq", "/blog", "/in", "/legal", "/what-we-provide", "/about", "/track", "/partner", "/programs", "/sales", "/signup", "/login", "/account", "/shop/deals", "/blog/vlogs"]);

async function pathExists(path: string): Promise<boolean | null> {
  const p = path.split("#")[0]!.split("?")[0]!.replace(/\/$/, "") || "/";
  if (STATIC_ROUTES.has(p)) return true;
  let m: RegExpMatchArray | null;
  if ((m = p.match(/^\/blog\/([a-z0-9-]+)$/))) return !!(await one(`SELECT 1 FROM sky_posts p WHERE p.slug = ? AND ${LIVE}`, [m[1]]));
  if ((m = p.match(/^\/shop\/p\/(\d+)/))) return !!(await one("SELECT 1 FROM product_list WHERE id = ? AND status = 1 AND delete_flag = 0", [m[1]]));
  if ((m = p.match(/^\/shop\/category\/(\d+)/))) return !!(await one("SELECT 1 FROM category_list WHERE id = ? AND delete_flag = 0", [m[1]]));
  if ((m = p.match(/^\/learn\/([a-z0-9-]+)$/))) return !!(await one("SELECT 1 FROM tutorials WHERE slug = ? AND status = 1", [m[1]]));
  if ((m = p.match(/^\/business\/(?:sector\/)?([a-z0-9-]+)$/))) return !!(await one("SELECT 1 FROM sky_business_types WHERE slug = ? UNION SELECT 1 FROM sky_business_sectors WHERE slug = ?", [m[1], m[1]]));
  if ((m = p.match(/^\/legal\/([a-z0-9-]+)$/))) return !!(await one("SELECT 1 FROM sky_pages WHERE slug = ? AND status = 'published'", [`legal-${m[1]}`]));
  if ((m = p.match(/^\/compare\/([a-z0-9-]+)$/))) return !!(await one("SELECT 1 FROM sky_competitors WHERE slug = ? AND status = 'published'", [m[1]]));
  if ((m = p.match(/^\/in\/([a-z0-9-]+)$/))) return !!(await one("SELECT 1 FROM sky_local_guides WHERE slug = ?", [m[1]]));
  if ((m = p.match(/^\/store\/([a-z0-9-]+)$/))) return !!(await one("SELECT 1 FROM user_websites WHERE subdomain = ? AND is_published = 1", [m[1]]));
  if ((m = p.match(/^\/experts\/([a-z0-9-]+)$/))) return !!(await one("SELECT 1 FROM consultants WHERE slug = ?", [m[1]]));
  return null; // unknown pattern: sample over HTTP
}

async function timed(path: string): Promise<{ status: number; ms: number; html: string }> {
  const t0 = Date.now();
  try {
    const r = await fetch(absUrl(path), { redirect: "follow", headers: { "user-agent": "SkyBrand-SEO-Health/1.0" }, signal: AbortSignal.timeout(20_000) });
    const html = r.headers.get("content-type")?.includes("html") ? await r.text() : "";
    return { status: r.status, ms: Date.now() - t0, html };
  } catch {
    return { status: 0, ms: Date.now() - t0, html: "" };
  }
}

export async function healthChecks(opts: { fetchPages: boolean }): Promise<Issue[]> {
  const out: Issue[] = [];
  const add = (severity: Issue["severity"], check: string, message: string, url?: string) => out.push({ severity, check, message, url });

  const posts = await query<{ id: number; slug: string; type: string; title: string; summary: string | null; body: string | null; transcript: string | null; hero_image: string | null; video_url: string | null; key_takeaways: string | null }>(
    `SELECT p.id, p.slug, p.type, p.title, p.summary, p.body, p.transcript, p.hero_image, p.video_url, p.key_takeaways FROM sky_posts p WHERE ${LIVE}`,
  );
  const titles = new Map<string, string[]>();
  for (const p of posts) {
    const u = `/blog/${p.slug}`;
    if (!p.summary || p.summary.length < 60) add("warn", "missing-meta", "Meta description (summary) missing or too short", u);
    else if (p.summary.length > 200) add("info", "meta-length", "Summary longer than 160 characters will be truncated in results", u);
    if (p.title.length > 70) add("info", "title-length", `Title is ${p.title.length} characters; aim for under 60-70`, u);
    if (p.type !== "vlog" && wordCount(mdPlain(p.body)) < 250) add("warn", "thin-content", "Fewer than 250 words — thin page", u);
    if (p.video_url && !(p.transcript && p.transcript.length > 200)) add("error", "vlog-transcript", "Video has no transcript on the page", u);
    if (!p.hero_image) add("info", "no-image", "No hero image (social cards fall back to a generated one)", u);
    const k = p.title.trim().toLowerCase();
    titles.set(k, [...(titles.get(k) ?? []), u]);
  }
  for (const [t, urls] of titles) if (urls.length > 1) add("error", "duplicate-title", `Duplicate title "${t.slice(0, 60)}" on ${urls.length} posts`, urls[0]);

  const pages = await query<{ slug: string; sections: string }>("SELECT slug, sections FROM sky_pages WHERE status = 'published'");
  for (const pg of pages) if (wordCount(mdPlain(pg.sections.replace(/"[a-z]+":/g, " "))) < 120) add("warn", "thin-content", "Page has very little text", `/${pg.slug}`);

  const stores = await query<{ subdomain: string; settings: string | null; d: string | null }>("SELECT w.subdomain, w.settings, e.business_description AS d FROM user_websites w JOIN eb_vendor_list e ON e.id = w.user_id WHERE w.is_published = 1 LIMIT 300");
  for (const s of stores) {
    let tag = "", intro = "";
    try { const j = JSON.parse(s.settings ?? "{}") as { tagline?: string; intro?: string }; tag = j.tagline ?? ""; intro = j.intro ?? ""; } catch { /* ignore */ }
    if (!tag && !intro && !s.d) add("warn", "store-meta", "Storefront has no tagline or intro, so its description is generic", `/store/${s.subdomain}`);
  }
  const prod = await one<{ n: number; imgless: number; nodesc: number }>("SELECT COUNT(*) AS n, SUM(image_path IS NULL OR image_path = '') AS imgless, SUM(description IS NULL OR CHAR_LENGTH(description) < 40) AS nodesc FROM product_list WHERE status = 1 AND delete_flag = 0");
  if (Number(prod?.nodesc)) add("warn", "product-meta", `${prod!.nodesc} of ${prod!.n} live products have a very short or missing description`);
  if (Number(prod?.imgless)) add("warn", "product-meta", `${prod!.imgless} live products have no image`);
  const dupStoreTitles = await query<{ meta_title: string; n: number }>("SELECT meta_title, COUNT(*) AS n FROM sky_seo_store WHERE meta_title IS NOT NULL AND meta_title <> '' GROUP BY meta_title HAVING n > 1");
  for (const d of dupStoreTitles) add("warn", "duplicate-title", `Meta title "${d.meta_title}" used by ${d.n} storefront entries`);

  // Local pages quality gate overview
  let idx = 0, noidx = 0;
  for (const g of await listGuides()) {
    const gate = await localGate("state", await localBundle(g.name), null, Boolean(g.guidance));
    gate.indexable ? idx++ : noidx++;
  }
  add("info", "local-gate", `${idx} state pages indexable, ${noidx} noindex (quality gate)`);

  // Internal links in post bodies (sampled)
  const links = new Set<string>();
  for (const p of posts) for (const m of (p.body ?? "").matchAll(/\]\((\/[^)\s]*)\)/g)) links.add(m[1]!);
  const unknown: string[] = [];
  for (const l of [...links].slice(0, 200)) {
    const ok = await pathExists(l);
    if (ok === false) add("error", "broken-link", `Internal link target does not exist: ${l}`);
    if (ok === null) unknown.push(l);
  }
  if (opts.fetchPages) for (const l of unknown.slice(0, 20)) { const r = await timed(l); if (r.status === 0 || r.status >= 400) add("error", "broken-link", `Internal link returns ${r.status || "no response"}: ${l}`); }

  // Speed + JSON-LD validity on key pages
  if (opts.fetchPages) {
    const sample = ["/", "/blog", "/faq", "/compare", "/what-we-provide", "/in", "/legal/terms", ...posts.slice(0, 2).map((p) => `/blog/${p.slug}`)];
    for (const u of sample) {
      const r = await timed(u);
      if (r.status === 0 || r.status >= 400) { add("error", "page-status", `Returned ${r.status || "no response"}`, u); continue; }
      if (r.ms > 4000) add("error", "slow-page", `Responded in ${r.ms} ms`, u);
      else if (r.ms > 1500) add("warn", "slow-page", `Responded in ${r.ms} ms (heuristic; dev servers compile on first hit)`, u);
      if (!/<link[^>]+rel="canonical"/.test(r.html)) add("warn", "no-canonical", "No canonical link in HTML", u);
      for (const m of r.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        try { JSON.parse(m[1]!); } catch { add("error", "jsonld-invalid", "JSON-LD block does not parse", u); }
      }
    }
  }

  // Local schema builders sanity (required fields)
  const probes: [string, Record<string, unknown> | null, string[]][] = [
    ["Organization", organizationLd({ name: "x", sameAs: [] }), ["name", "url"]],
    ["WebSite", websiteLd("x"), ["name", "url", "potentialAction"]],
    ["BlogPosting", articleLd({ headline: "h", description: "d", path: "/blog/x", author: "a", published: "2026-01-01T00:00:00" }), ["headline", "datePublished", "author"]],
    ["VideoObject", videoLd({ name: "n", description: "d", path: "/x", contentUrl: "/v.mp4", thumbnail: "/t.jpg", uploaded: "2026-01-01" }), ["name", "thumbnailUrl", "uploadDate"]],
    ["FAQPage", faqLd([{ q: "q", a: "a" }]), ["mainEntity"]],
    ["BreadcrumbList", breadcrumbLd([{ name: "Home", path: "/" }]), ["itemListElement"]],
  ];
  for (const [n, o, req] of probes) for (const k of req) if (!o || o[k] === undefined) add("error", "schema-builder", `${n} builder is missing ${k}`);
  return out;
}

async function upsertUrlState(runStart: string): Promise<{ total: number; fresh: number }> {
  const entries = await allEntries();
  const { createHash } = await import("node:crypto");
  for (let i = 0; i < entries.length; i += 400) {
    const slice = entries.slice(i, i + 400);
    await exec(
      `INSERT INTO sky_seo_url_state (url_hash, url, kind, lastmod) VALUES ${slice.map(() => "(?,?,?,?)").join(",")}
       ON DUPLICATE KEY UPDATE kind = VALUES(kind), lastmod = VALUES(lastmod), last_seen = NOW()`,
      slice.flatMap((e) => [createHash("md5").update(e.loc).digest("hex"), e.loc.slice(0, 500), e.kind, e.lastmod ?? null]),
    );
  }
  await exec("DELETE FROM sky_seo_url_state WHERE last_seen < ? - INTERVAL 30 DAY", [runStart]);
  const f = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_seo_url_state WHERE first_seen >= ?", [runStart]);
  return { total: entries.length, fresh: Number(f?.n ?? 0) };
}

/** IndexNow: only new/changed URLs, only when a key is configured and the site is a public https origin. Never localhost/private. */
async function pingIndexNow(): Promise<{ sent: number; skipped: string }> {
  const key = process.env.SEO_INDEXNOW_KEY ?? "";
  const s = await getSeoSettings();
  if (!key || !/^[A-Za-z0-9-]{8,128}$/.test(key)) return { sent: 0, skipped: "SEO_INDEXNOW_KEY not set" };
  if (s.indexnow_enabled === "0") return { sent: 0, skipped: "disabled in settings" };
  if (!isPublicHttpsSite()) return { sent: 0, skipped: "site URL is not a public https origin" };
  const host = new URL(siteUrl()).host;
  const rows = await query<{ url_hash: string; url: string; lastmod: string | null }>(
    "SELECT url_hash, url, lastmod FROM sky_seo_url_state WHERE pinged_at IS NULL OR (lastmod IS NOT NULL AND (pinged_mod IS NULL OR lastmod <> pinged_mod)) ORDER BY first_seen DESC LIMIT 10000",
  );
  const list = rows.filter((r) => { try { return new URL(r.url).host === host; } catch { return false; } });
  if (!list.length) return { sent: 0, skipped: "nothing new or changed" };
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation: `${siteUrl()}/${key}.txt`, urlList: list.map((r) => r.url) }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!res || res.status >= 300) return { sent: 0, skipped: `IndexNow responded ${res?.status ?? "no response"}` };
  for (let i = 0; i < list.length; i += 500) {
    const part = list.slice(i, i + 500);
    await exec(`UPDATE sky_seo_url_state SET pinged_at = NOW(), pinged_mod = lastmod WHERE url_hash IN (${part.map(() => "?").join(",")})`, part.map((r) => r.url_hash));
  }
  return { sent: list.length, skipped: "" };
}

async function refreshQueue(): Promise<number> {
  const days = await seoNum("stale_days", 180);
  const minViews = await seoNum("stale_min_views", 50);
  const stale = await query<{ id: number; why: string }>(
    `SELECT p.id, CONCAT(CASE WHEN p.review_due_at IS NOT NULL AND p.review_due_at <= CURDATE() THEN 'Review date reached' ELSE CONCAT('Not edited for ', DATEDIFF(NOW(), COALESCE(p.updated_at, p.published_at)), ' days') END,
            CASE WHEN p.views < ? THEN CONCAT(' · low engagement (', p.views, ' views)') ELSE '' END) AS why
     FROM sky_posts p WHERE ${LIVE}
       AND (COALESCE(p.updated_at, p.published_at) < NOW() - INTERVAL ? DAY OR (p.review_due_at IS NOT NULL AND p.review_due_at <= CURDATE()))
       AND NOT EXISTS (SELECT 1 FROM sky_seo_refresh r WHERE r.post_id = p.id AND r.status = 'open')`,
    [minViews, days],
  );
  for (const s of stale) await exec("INSERT INTO sky_seo_refresh (post_id, reason, checklist) VALUES (?, ?, ?)", [s.id, s.why, JSON.stringify(REFRESH_CHECKLIST)]);
  return stale.length;
}

async function questionsToday(): Promise<number> {
  // Zero-result site searches become candidate questions.
  await exec(
    `INSERT IGNORE INTO sky_seo_questions (question, topic, intent, priority, source)
     SELECT CONCAT(UPPER(LEFT(q, 1)), SUBSTRING(q, 2)), 'Site search', 'informational', 4, 'site-search'
     FROM sky_search_log WHERE created_at > NOW() - INTERVAL 14 DAY AND CHAR_LENGTH(q) BETWEEN 4 AND 120 GROUP BY q HAVING MAX(results) = 0 AND COUNT(*) >= 2`,
  );
  const have = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_seo_questions WHERE surfaced_on = CURDATE()");
  if (Number(have?.n) >= 5) return Number(have?.n);
  await exec(
    `UPDATE sky_seo_questions SET surfaced_on = CURDATE() WHERE status = 'open' AND (surfaced_on IS NULL OR surfaced_on < CURDATE())
     ORDER BY priority DESC, (source = 'site-search') DESC, surfaced_on IS NULL DESC, surfaced_on ASC, id ASC LIMIT ?`,
    [5 - Number(have?.n ?? 0)],
  );
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_seo_questions WHERE surfaced_on = CURDATE()");
  return Number(r?.n ?? 0);
}

export async function runDaily(opts: { fetchPages?: boolean } = {}): Promise<DailySummary> {
  const locked = await withDbLock("seo.daily", () => runDailyOnce(opts));
  return locked.ran ? locked.value : { skipped: true, note: "already running on another instance" };
}

async function runDailyOnce(opts: { fetchPages?: boolean }): Promise<DailySummary> {
  const started = await one<{ t: string }>("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s') AS t");
  const runStart = started!.t;
  await exec("INSERT INTO sky_seo_runs (run_date, started_at) VALUES (CURDATE(), NOW()) ON DUPLICATE KEY UPDATE started_at = NOW(), finished_at = NULL");
  const urls = await upsertUrlState(runStart);
  clearLlmsCache();
  const llms = (await getLlms(false)).length + (await getLlms(true)).length;
  const ping = await pingIndexNow();
  const refresh = await refreshQueue();
  const today = await questionsToday();
  const issues = await healthChecks({ fetchPages: opts.fetchPages !== false && process.env.SEO_DAILY_SKIP_FETCH !== "1" });
  await exec("DELETE FROM sky_seo_health WHERE run_date = CURDATE()");
  for (let i = 0; i < issues.length; i += 100) {
    const part = issues.slice(i, i + 100);
    await exec(`INSERT INTO sky_seo_health (run_date, severity, check_key, url, message) VALUES ${part.map(() => "(CURDATE(),?,?,?,?)").join(",")}`, part.flatMap((x) => [x.severity, x.check, x.url ?? null, x.message.slice(0, 400)]));
  }
  const summary: DailySummary = {
    urls: urls.total, newUrls: urls.fresh, llmsChars: llms, indexnowSent: ping.sent, indexnowNote: ping.skipped, newRefreshItems: refresh,
    questionsToday: today, errors: issues.filter((i) => i.severity === "error").length, warnings: issues.filter((i) => i.severity === "warn").length, appUrl: env.appUrl,
  };
  await exec("UPDATE sky_seo_runs SET finished_at = NOW(), summary = ? WHERE run_date = CURDATE()", [JSON.stringify(summary)]);
  return summary;
}

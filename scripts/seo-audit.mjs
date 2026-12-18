// SEO audit: crawls the sitemap of a running app and checks every page's <head> and JSON-LD.
//
//   BASE_URL=http://localhost:3470 node scripts/seo-audit.mjs            # sample of each sitemap chunk
//   BASE_URL=http://localhost:3470 node scripts/seo-audit.mjs --all       # every URL in the sitemap
//   node scripts/seo-audit.mjs --limit=60 --only=/compare,/pricing --json
//   node scripts/seo-audit.mjs --private                                   # also check that private pages are noindex
//
// Per page it checks: one <title> (<= 60 chars), meta description (120-160), one canonical (absolute, self-consistent), robots meta
// (index,follow for pages listed in the sitemap), exactly one <h1>, Open Graph + Twitter tags, JSON-LD that parses and has the
// fields Google needs for its type (Organization, WebSite, BreadcrumbList, FAQPage, Product, Offer, Article, ItemList, Course, Event…),
// cache headers on public pages, plus duplicate titles / descriptions across the crawl. Exit code 1 when any page fails.
// Pure Node 20+, no dependencies. Sitemap URLs carry the public origin (APP_URL); they are re-pointed at BASE_URL for fetching.

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => (args.find((a) => a.startsWith(`--${n}=`)) ?? "").split("=").slice(1).join("=") || d;
const BASE = (process.env.BASE_URL || opt("base", "http://localhost:3000")).replace(/\/$/, "");
const LIMIT = flag("all") ? Infinity : Number(opt("limit", "25"));
const CONC = Number(opt("concurrency", "6"));
const ONLY = opt("only", "").split(",").filter(Boolean);
const JSON_OUT = flag("json");
const T_MAX = 60, D_MIN = 120, D_MAX = 160;

const get = async (url, init) => {
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60000), headers: { "user-agent": "sky-seo-audit/1.0", ...(init?.headers ?? {}) } });
  return res;
};
const textOf = async (url) => { const r = await get(url); return { status: r.status, headers: r.headers, body: await r.text() }; };
const rebase = (u) => { try { const x = new URL(u); return BASE + x.pathname + x.search; } catch { return u; } };
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&#x2F;/g, "/");

async function sitemapUrls() {
  const idx = await textOf(`${BASE}/sitemap.xml`);
  if (idx.status !== 200) throw new Error(`/sitemap.xml returned ${idx.status}`);
  const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1]));
  const chunks = idx.body.includes("<sitemapindex") ? locs(idx.body) : [`${BASE}/sitemap.xml`];
  const out = [];
  for (const c of chunks) {
    const r = await textOf(rebase(c));
    if (r.status !== 200) { out.push({ kind: "?", url: c, error: `sitemap chunk ${r.status}` }); continue; }
    const kind = (c.match(/sitemap\/([a-z]+)-\d+/) ?? [])[1] ?? "sitemap";
    const urls = locs(r.body).filter((u) => !/\.(jpe?g|png|webp|mp4|svg)(\?|$)/i.test(u));
    // pick an even sample so large chunks (products, stores) are not just the first N
    const step = urls.length > LIMIT ? urls.length / LIMIT : 1;
    for (let i = 0; i < urls.length && out.filter((o) => o.kind === kind).length < LIMIT; i += step) out.push({ kind, url: urls[Math.floor(i)] });
  }
  return out;
}

const metaTag = (html, attr, name) => {
  const re = new RegExp(`<meta\\s+[^>]*${attr}=["']${name}["'][^>]*>`, "ig");
  return [...html.matchAll(re)].map((m) => { const c = m[0].match(/content=("([^"]*)"|'([^']*)')/i); return c ? decode(c[2] ?? c[3] ?? "") : ""; });
};
const linkTags = (html, rel) => [...html.matchAll(new RegExp(`<link\\s+[^>]*rel=["']${rel}["'][^>]*>`, "ig"))].map((m) => (m[0].match(/href=("([^"]*)"|'([^']*)')/i) ?? [])[2] ?? "");

const typesOf = (n) => (Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]]).filter(Boolean);
function* nodes(ld) {
  const walk = function* (x) {
    if (Array.isArray(x)) for (const i of x) yield* walk(i);
    else if (x && typeof x === "object") { if (x["@type"]) yield x; if (x["@graph"]) yield* walk(x["@graph"]); }
  };
  yield* walk(ld);
}
const has = (n, ...ks) => ks.filter((k) => n[k] === undefined || n[k] === null || n[k] === "" || (Array.isArray(n[k]) && !n[k].length));

function checkLd(n, fails) {
  for (const t of typesOf(n)) {
    const miss = (...k) => { const m = has(n, ...k); if (m.length) fails.push(`JSON-LD ${t}: missing ${m.join(", ")}`); };
    switch (t) {
      case "Organization": case "LocalBusiness": miss("name", "url"); break;
      case "WebSite": miss("name", "url"); break;
      case "BreadcrumbList": miss("itemListElement"); for (const i of n.itemListElement ?? []) if (!i.name && !i.item?.name) fails.push("JSON-LD BreadcrumbList item without name"); break;
      case "FAQPage": miss("mainEntity"); for (const q of n.mainEntity ?? []) if (!q.name || !q.acceptedAnswer?.text) fails.push("JSON-LD FAQPage question without name/answer"); break;
      case "Product": miss("name"); if (!n.offers && !n.review && !n.aggregateRating) fails.push("JSON-LD Product: needs offers, review or aggregateRating"); break;
      case "Offer": miss("price", "priceCurrency"); break;
      case "Article": case "BlogPosting": miss("headline", "datePublished"); break;
      case "ItemList": miss("itemListElement"); break;
      case "Course": miss("name", "description", "provider"); break;
      case "Event": miss("name", "startDate", "location"); break;
      case "VideoObject": miss("name", "thumbnailUrl", "uploadDate"); break;
      case "JobPosting": miss("title", "description", "datePosted", "hiringOrganization"); break;
      default: break;
    }
  }
}

async function auditPage(entry, { expectIndex }) {
  const url = rebase(entry.url);
  const fails = [], warns = [];
  const res = await get(url);
  const info = { url: entry.url, path: new URL(entry.url).pathname, kind: entry.kind, status: res.status, title: "", description: "", fails, warns, cache: res.headers.get("x-nextjs-cache") || "", cacheControl: res.headers.get("cache-control") || "" };
  if (res.status >= 300 && res.status < 400) { fails.push(`redirects (${res.status}) to ${res.headers.get("location")} — sitemap should list final URLs`); return info; }
  if (res.status !== 200) { fails.push(`HTTP ${res.status}`); return info; }
  const html = await res.text();
  const head = html.slice(0, html.indexOf("</head>") > 0 ? html.indexOf("</head>") : html.length);

  const titles = [...head.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => decode(m[1]).trim());
  info.title = titles[0] ?? "";
  if (titles.length !== 1) fails.push(`${titles.length} <title> tags`);
  else if (!info.title) fails.push("empty <title>");
  else if (info.title.length > T_MAX) fails.push(`title ${info.title.length} chars (> ${T_MAX})`);

  const descs = metaTag(head, "name", "description");
  info.description = descs[0] ?? "";
  if (descs.length !== 1) fails.push(`${descs.length} meta descriptions`);
  else if (info.description.length < D_MIN || info.description.length > D_MAX) fails.push(`description ${info.description.length} chars (want ${D_MIN}-${D_MAX})`);

  const canon = linkTags(head, "canonical");
  if (canon.length !== 1) fails.push(`${canon.length} canonical links`);
  else {
    if (!/^https?:\/\//i.test(canon[0])) fails.push(`canonical not absolute: ${canon[0]}`);
    try { const c = new URL(canon[0]); if (c.search) warns.push(`canonical has a query string: ${canon[0]}`); if (expectIndex && c.pathname.replace(/\/$/, "") !== info.path.replace(/\/$/, "")) warns.push(`canonical points elsewhere: ${c.pathname}`); } catch { fails.push("canonical is not a URL"); }
  }

  const robots = metaTag(head, "name", "robots").join(",").toLowerCase();
  const noindex = /noindex/.test(robots);
  if (expectIndex && noindex) fails.push(`robots meta is "${robots}" but the page is in the sitemap`);
  if (expectIndex && /nofollow/.test(robots)) fails.push(`robots meta has nofollow: "${robots}"`);
  if (!expectIndex && !noindex) fails.push(`private/thin page is indexable (robots: "${robots || "none"}")`);

  const h1 = (html.match(/<h1[\s>]/gi) ?? []).length;
  if (h1 !== 1) fails.push(`${h1} <h1> elements`);

  for (const p of ["og:title", "og:description", "og:image", "og:url", "og:type"]) if (!metaTag(head, "property", p)[0]) fails.push(`missing ${p}`);
  for (const n of ["twitter:card", "twitter:title", "twitter:description", "twitter:image"]) if (!metaTag(head, "name", n)[0]) fails.push(`missing ${n}`);
  const ogT = metaTag(head, "property", "og:title")[0];
  if (ogT && info.title && !info.title.startsWith(ogT) && !ogT.startsWith(info.title.replace(/ [·|–-] Sky Brand$/, ""))) warns.push(`og:title differs from title ("${ogT}")`);

  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  if (!blocks.length) fails.push("no JSON-LD");
  const seenTypes = new Set();
  for (const b of blocks) {
    let ld;
    try { ld = JSON.parse(b.replace(/\\u003c/gi, "<")); } catch (e) { fails.push(`invalid JSON-LD: ${e.message}`); continue; }
    if (!JSON.stringify(ld).includes("schema.org")) fails.push("JSON-LD without @context schema.org");
    for (const n of nodes(ld)) { typesOf(n).forEach((t) => seenTypes.add(t)); checkLd(n, fails); }
  }
  info.types = [...seenTypes];
  if (expectIndex && info.path !== "/" && blocks.length && !seenTypes.has("BreadcrumbList") && info.path.split("/").filter(Boolean).length > 1) warns.push("deep page without BreadcrumbList");

  if (!/<html[^>]*\blang=/i.test(html.slice(0, 600))) fails.push("<html> has no lang");
  if (!/<meta[^>]+name=["']viewport["']/i.test(head)) fails.push("no viewport meta");
  if (expectIndex && !/^public/i.test(info.cacheControl) && !/s-maxage|stale-while-revalidate|max-age=[1-9]/.test(info.cacheControl)) warns.push(`not cacheable (cache-control: ${info.cacheControl || "none"}, x-nextjs-cache: ${info.cache || "none"})`);
  return info;
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch (e) { out[k] = { url: items[k].url, path: items[k].url, kind: items[k].kind, fails: [`fetch error: ${e.message}`], warns: [] }; } } }));
  return out;
}

// Private areas must not be indexable (robots meta or X-Robots-Tag) — checked with --private
const PRIVATE = ["/login", "/signup", "/account", "/cart", "/checkout", "/engine", "/seller", "/admin/login", "/blog/preview/x"];

(async () => {
  let entries;
  try { entries = await sitemapUrls(); } catch (e) { console.error(`Cannot read the sitemap at ${BASE}: ${e.message}`); process.exit(2); }
  entries = entries.filter((e) => !e.error);
  if (ONLY.length) entries = entries.filter((e) => ONLY.some((o) => new URL(e.url).pathname.startsWith(o)));
  // every URL once
  const seen = new Set(); entries = entries.filter((e) => (seen.has(e.url) ? false : (seen.add(e.url), true)));
  console.error(`Auditing ${entries.length} URL(s) from ${BASE}/sitemap.xml …`);
  const results = await pool(entries, CONC, (e) => auditPage(e, { expectIndex: true }));

  // duplicates across the crawl
  const dup = (key, label) => {
    const m = new Map();
    for (const r of results) if (r[key]) (m.get(r[key]) ?? m.set(r[key], []).get(r[key])).push(r);
    for (const [v, rs] of m) if (rs.length > 1) for (const r of rs) r.fails.push(`duplicate ${label} shared with ${rs.length - 1} other page(s): "${v.slice(0, 60)}"`);
  };
  dup("title", "title"); dup("description", "meta description");

  let priv = [];
  if (flag("private")) {
    priv = await pool(PRIVATE.map((p) => ({ url: `${BASE}${p}`, kind: "private" })), 4, async (e) => {
      const r = await get(e.url); const html = r.status < 300 ? await r.text() : ""; const x = (r.headers.get("x-robots-tag") || "").toLowerCase();
      const robots = metaTag(html, "name", "robots").join(",").toLowerCase();
      const ok = r.status >= 300 || /noindex/.test(robots) || /noindex/.test(x);
      return { url: e.url, path: new URL(e.url).pathname, kind: "private", status: r.status, fails: ok ? [] : ["private page is indexable"], warns: [] };
    });
  }

  const all = [...results, ...priv];
  const bad = all.filter((r) => r.fails.length);
  if (JSON_OUT) { console.log(JSON.stringify({ base: BASE, checked: all.length, failing: bad.length, results: all }, null, 2)); }
  else {
    const byKind = {};
    for (const r of all) { const k = (byKind[r.kind] ??= { n: 0, bad: 0 }); k.n++; if (r.fails.length) k.bad++; }
    console.log(`\nSEO audit of ${BASE}: ${all.length} pages, ${all.length - bad.length} pass, ${bad.length} fail\n`);
    console.log("By sitemap kind:"); for (const [k, v] of Object.entries(byKind)) console.log(`  ${k.padEnd(12)} ${String(v.n).padStart(4)} pages  ${v.bad ? `${v.bad} failing` : "ok"}`);
    const tally = {};
    for (const r of bad) for (const f of r.fails) { const k = f.replace(/\d+/g, "N").replace(/"[^"]*"/g, '"…"').replace(/: .*/, ""); tally[k] = (tally[k] ?? 0) + 1; }
    if (bad.length) { console.log("\nFailure types:"); for (const [k, n] of Object.entries(tally).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${k}`); }
    for (const r of bad) { console.log(`\nFAIL ${r.path}  [${r.kind}]${r.title ? `  "${r.title}"` : ""}`); r.fails.forEach((f) => console.log(`   - ${f}`)); r.warns.forEach((w) => console.log(`   ~ ${w}`)); }
    const warned = all.filter((r) => !r.fails.length && r.warns.length);
    if (warned.length) { console.log(`\n${warned.length} page(s) pass with warnings:`); for (const r of warned.slice(0, 40)) { console.log(`  ${r.path}`); r.warns.forEach((w) => console.log(`     ~ ${w}`)); } }
    const types = {}; for (const r of results) for (const t of r.types ?? []) types[t] = (types[t] ?? 0) + 1;
    console.log("\nJSON-LD types seen:", Object.entries(types).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t}×${n}`).join("  "));
  }
  process.exit(bad.length ? 1 : 0);
})();

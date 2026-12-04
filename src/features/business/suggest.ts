// Business-type suggestions: weighted ranking with typo tolerance, entirely in the browser over the cached list (≈300 rows).
// Weights: name > keywords/synonyms > sector > description. Pure module — used by the wizard idea step and /business.

export type SuggestItem = { key: string; name: string; sector?: string | null; keywords?: string | null; tagline?: string | null };
type Entry<T> = { item: T; name: string[]; nameStr: string; kw: string[]; sector: string[]; desc: string[] };
export type SuggestIndex<T extends SuggestItem> = Entry<T>[];

const W = { name: 10, kw: 6, sector: 3, desc: 1 } as const;
const STOP = new Set(["a", "an", "the", "and", "or", "of", "for", "in", "to", "my", "i", "want", "start", "open", "business", "shop", "store"]);

const norm = (s: string | null | undefined) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/ph/g, "f")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const stem = (w: string) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const tokens = (s: string | null | undefined) =>
  norm(s)
    .split(" ")
    .filter(Boolean)
    .map(stem);

/** Edit distance, bailing out as soon as it exceeds `max`. */
function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j]! < rowMin) rowMin = cur[j]!;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

/** How well query token `q` matches one field's tokens: 1 exact · .85 prefix · .6 inside a word · ≤.5 typo. */
function match(q: string, field: string[]): number {
  let best = 0;
  const tol = q.length <= 4 ? 0 : q.length <= 7 ? 1 : 2; // short words are never "typos" of other words
  for (const t of field) {
    if (t === q) return 1;
    if (q.length >= 2 && t.startsWith(q)) best = Math.max(best, 0.85);
    else if (q.length >= 4 && t.includes(q)) best = Math.max(best, 0.6);
    else if (tol > 0 && t.length >= 3 && (q[0] === t[0] || q.length >= 6)) {
      const d = lev(q, t.slice(0, Math.max(q.length + 1, 0)), tol);
      const d2 = d > tol ? lev(q, t, tol) : d;
      const m = Math.min(d, d2);
      if (m <= tol) best = Math.max(best, 0.5 * (1 - m / (q.length + 1)));
    }
  }
  return best;
}

export function buildIndex<T extends SuggestItem>(items: T[]): SuggestIndex<T> {
  return items.map((item) => ({
    item,
    name: tokens(item.name),
    nameStr: norm(item.name),
    kw: tokens(item.keywords),
    sector: tokens(item.sector),
    desc: tokens(item.tagline),
  }));
}

/** Best matches first. Every meaningful word must match something; typos up to 1–2 letters are forgiven. */
export function suggest<T extends SuggestItem>(index: SuggestIndex<T>, query: string, limit = 8): { item: T; score: number }[] {
  const all = tokens(query);
  const words = all.filter((w) => !STOP.has(w));
  const qs = words.length ? words : all;
  if (!qs.length) return [];
  const phrase = norm(query);
  const out: { item: T; score: number }[] = [];
  for (const e of index) {
    let total = 0;
    let hit = 0;
    for (const q of qs) {
      const s = Math.max(match(q, e.name) * W.name, match(q, e.kw) * W.kw, match(q, e.sector) * W.sector, match(q, e.desc) * W.desc);
      if (s > 0) hit++;
      total += s;
    }
    if (hit < qs.length && !(qs.length >= 3 && hit >= qs.length - 1)) continue; // all words must match (one miss allowed on long queries)
    if (e.nameStr === phrase) total += 8;
    else if (e.nameStr.startsWith(phrase)) total += 4;
    else if (phrase.length > 2 && e.nameStr.includes(phrase)) total += 2;
    if (hit < qs.length) total *= 0.6;
    out.push({ item: e.item, score: total });
  }
  return out.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name)).slice(0, limit);
}

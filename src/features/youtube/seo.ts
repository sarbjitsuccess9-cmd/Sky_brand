// Pure helpers (no server-only) so the admin form can preview exactly what will be sent.
import { MAX_DESC, MAX_TITLE } from "./types";

/** YouTube rejects < and > in titles, descriptions and tags. */
export const clean = (s: string) => s.replace(/[<>]/g, "").replace(/\r\n/g, "\n").trim();

export function parseTags(raw: string): string[] {
  const out: string[] = [];
  let total = 0;
  for (const t of raw.split(/[,\n]/).map((x) => clean(x).replace(/\s+/g, " ")).filter(Boolean)) {
    if (t.length > 60 || out.some((o) => o.toLowerCase() === t.toLowerCase())) continue;
    if (total + t.length + 1 > 450) break; // the API's limit is 500 characters in all
    out.push(t); total += t.length + 1;
  }
  return out;
}

/**
 * Description scaffold that follows what YouTube and viewers read: the answer in the first two lines (shown before "show more"),
 * then a link back to the page on the site, then the channel's standing links and 3 hashtags. Staff edit it before publishing.
 */
export function buildDescription(o: { title: string; summary: string; pageUrl: string; siteUrl: string; tags: string[] }): string {
  const hashtags = o.tags.slice(0, 3).map((t) => "#" + t.replace(/[^\p{L}\p{N}]+/gu, "")).filter((h) => h.length > 2);
  const lines = [
    clean(o.summary) || clean(o.title),
    "",
    `Watch more and see the full guide: ${o.pageUrl}`,
    `Start your business on Sky Brand: ${o.siteUrl}/start`,
    `Shop on Sky Brand: ${o.siteUrl}/shop`,
    "",
    hashtags.join(" "),
  ];
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_DESC);
}

export const fitTitle = (t: string) => clean(t).slice(0, MAX_TITLE);

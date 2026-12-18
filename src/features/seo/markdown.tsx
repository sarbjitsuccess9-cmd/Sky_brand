import Link from "next/link";
import { slugify } from "@/lib/format";

// Markdown-lite: ## / ### headings, paragraphs, - and 1. lists, > quotes, | tables |, ---, **bold**, *italic*, `code`, [text](url).
// Rendered to React elements — raw HTML in the source is shown as text, never injected.

type Block =
  | { t: "h"; level: 2 | 3 | 4; text: string; id: string }
  | { t: "p"; text: string }
  | { t: "ul" | "ol"; items: string[] }
  | { t: "quote"; text: string }
  | { t: "table"; rows: string[][] }
  | { t: "hr" };

function parse(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const out: Block[] = [];
  const used = new Map<string, number>();
  const idFor = (text: string) => {
    const base = slugify(text.replace(/[*_`]/g, "")) || "section";
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    return n ? `${base}-${n + 1}` : base;
  };
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ t: "p", text: para.join(" ") });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const tr = line.trim();
    let m: RegExpMatchArray | null;
    if (!tr) { flush(); continue; }
    if ((m = tr.match(/^(#{2,4})\s+(.+)$/))) { flush(); out.push({ t: "h", level: m[1]!.length as 2 | 3 | 4, text: m[2]!, id: idFor(m[2]!) }); continue; }
    if (/^---+$/.test(tr)) { flush(); out.push({ t: "hr" }); continue; }
    if (/^[-*]\s+/.test(tr) || /^\d+[.)]\s+/.test(tr)) {
      flush();
      const ordered = /^\d+[.)]\s+/.test(tr);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/).test(lines[i]!)) { items.push(lines[i]!.replace(ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/, "")); i++; }
      i--;
      out.push({ t: ordered ? "ol" : "ul", items });
      continue;
    }
    if (tr.startsWith(">")) { flush(); const q: string[] = []; while (i < lines.length && lines[i]!.trim().startsWith(">")) { q.push(lines[i]!.trim().replace(/^>\s?/, "")); i++; } i--; out.push({ t: "quote", text: q.join(" ") }); continue; }
    if (tr.startsWith("|")) {
      flush();
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) {
        const cells = lines[i]!.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      i--;
      out.push({ t: "table", rows });
      continue;
    }
    para.push(tr);
  }
  flush();
  return out;
}

const SAFE_HREF = /^(\/(?!\/)|https?:\/\/|mailto:|tel:|#)/i;

function inline(text: string, key: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g);
  return parts.filter(Boolean).map((p, i) => {
    const k = `${key}-${i}`;
    let m: RegExpMatchArray | null;
    if ((m = p.match(/^\*\*([^*]+)\*\*$/))) return <strong key={k} className="font-semibold text-ink">{m[1]}</strong>;
    if ((m = p.match(/^\*([^*\n]+)\*$/))) return <em key={k}>{m[1]}</em>;
    if ((m = p.match(/^`([^`]+)`$/))) return <code key={k} className="rounded bg-mist px-1 py-0.5 font-mono text-[0.9em]">{m[1]}</code>;
    if ((m = p.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/))) {
      const href = m[2]!;
      if (!SAFE_HREF.test(href)) return m[1];
      const cls = "font-medium text-brand underline decoration-brand/30 underline-offset-2 hover:decoration-brand";
      return href.startsWith("/") ? <Link key={k} href={href} className={cls}>{m[1]}</Link> : <a key={k} href={href} className={cls} rel="noopener nofollow" target="_blank">{m[1]}</a>;
    }
    return p;
  });
}

export function Md({ source, className = "" }: { source: string | null | undefined; className?: string }) {
  if (!source) return null;
  return (
    <div className={className}>
      {parse(source).map((b, i) => {
        const k = `b${i}`;
        switch (b.t) {
          case "h":
            return b.level === 2 ? <h2 key={k} id={b.id} className="mt-10 scroll-mt-24 font-display text-2xl font-bold tracking-tight text-ink">{inline(b.text, k)}</h2>
              : b.level === 3 ? <h3 key={k} id={b.id} className="mt-7 scroll-mt-24 font-display text-xl font-bold text-ink">{inline(b.text, k)}</h3>
              : <h4 key={k} id={b.id} className="mt-5 scroll-mt-24 font-display text-base font-bold text-ink">{inline(b.text, k)}</h4>;
          case "p":
            return <p key={k} className="mt-4 text-[16px] leading-[1.75] text-ink/85">{inline(b.text, k)}</p>;
          case "ul":
            return <ul key={k} className="mt-4 list-disc space-y-1.5 pl-6 text-[16px] leading-[1.7] text-ink/85 marker:text-brand">{b.items.map((it, j) => <li key={j}>{inline(it, `${k}-${j}`)}</li>)}</ul>;
          case "ol":
            return <ol key={k} className="mt-4 list-decimal space-y-1.5 pl-6 text-[16px] leading-[1.7] text-ink/85 marker:font-semibold marker:text-brand">{b.items.map((it, j) => <li key={j}>{inline(it, `${k}-${j}`)}</li>)}</ol>;
          case "quote":
            return <blockquote key={k} className="mt-5 rounded-r-xl border-l-4 border-brand bg-brand-50 px-4 py-3 text-[15px] leading-relaxed text-ink/80">{inline(b.text, k)}</blockquote>;
          case "hr":
            return <hr key={k} className="my-8 border-line" />;
          case "table":
            return (
              <div key={k} className="relative mt-5 overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[480px] text-left text-[14px]">
                  <thead className="bg-mist text-[12px] uppercase tracking-wide text-muted"><tr>{b.rows[0]?.map((c, j) => <th key={j} className="px-3 py-2 font-semibold">{inline(c, `${k}h${j}`)}</th>)}</tr></thead>
                  <tbody>{b.rows.slice(1).map((r, ri) => <tr key={ri} className="border-t border-line">{r.map((c, j) => <td key={j} className="px-3 py-2 align-top text-ink/85">{inline(c, `${k}-${ri}-${j}`)}</td>)}</tr>)}</tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}

export const mdHeadings = (src: string | null | undefined) =>
  parse(src ?? "").flatMap((b) => (b.t === "h" && b.level <= 3 ? [{ id: b.id, text: b.text.replace(/[*_`]/g, ""), level: b.level }] : []));

export function mdPlain(src: string | null | undefined): string {
  return (src ?? "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`>]/g, "")
    .replace(/^\s*[-|]+\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const wordCount = (s: string | null | undefined) => (s ? s.trim().split(/\s+/).filter(Boolean).length : 0);
export const readingMinutes = (s: string | null | undefined) => Math.max(1, Math.round(wordCount(mdPlain(s)) / 220));

/** Same markdown as plain text with structure kept (for llms-full.txt). */
export const mdForLlm = (src: string | null | undefined) => (src ?? "").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)").trim();

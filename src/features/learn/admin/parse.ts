// Plain-text ⇄ JSON helpers for the course editor (so staff type lines, not JSON). Pure.
import type { Chapter, Faq, QuizQuestion, Resource } from "../queries";

const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
export const mmssToSec = (t: string) => t.split(":").reduce((n, p) => n * 60 + (Number(p) || 0), 0);
export const secToMmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export const parseList = (s: string) => lines(s);
export const parseChapters = (s: string): Chapter[] =>
  lines(s).map((l) => {
    const m = /^(\d+(?::\d{1,2}){0,2})\s+(.+)$/.exec(l);
    return m ? { t: mmssToSec(m[1]!), title: m[2]! } : null;
  }).filter((c): c is Chapter => !!c);
export const fmtChapters = (c: Chapter[]) => c.map((x) => `${secToMmss(x.t)} ${x.title}`).join("\n");

/** "Question? | Option A | Option B* | Option C" — the starred option is the right answer. */
export const parseQuiz = (s: string): QuizQuestion[] =>
  lines(s).map((l) => {
    const [q, ...opts] = l.split("|").map((x) => x.trim());
    const options = opts.map((o) => o.replace(/\*$/, "").trim()).filter(Boolean);
    const answer = Math.max(0, opts.findIndex((o) => o.endsWith("*")));
    return q && options.length >= 2 ? { q, options, answer } : null;
  }).filter((x): x is QuizQuestion => !!x);
export const fmtQuiz = (q: QuizQuestion[]) => q.map((x) => [x.q, ...x.options.map((o, i) => (i === x.answer ? `${o}*` : o))].join(" | ")).join("\n");

export const parseFaqs = (s: string): Faq[] => lines(s).map((l) => { const [q, ...a] = l.split("|"); return { q: (q ?? "").trim(), a: a.join("|").trim() }; }).filter((f) => f.q && f.a);
export const fmtFaqs = (f: Faq[]) => f.map((x) => `${x.q} | ${x.a}`).join("\n");
export const parseResources = (s: string): Resource[] => lines(s).map((l) => { const [t, ...u] = l.split("|"); return { title: (t ?? "").trim(), url: u.join("|").trim() }; }).filter((r) => r.title && /^(\/|https?:)/.test(r.url));
export const fmtResources = (r: Resource[]) => r.map((x) => `${x.title} | ${x.url}`).join("\n");

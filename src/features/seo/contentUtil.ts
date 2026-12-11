import { createHash } from "node:crypto";

// Pure helpers shared by the post editor and its server action.
/** "Q: question\nA: answer" blocks separated by blank lines. */
export function parseFaqText(v: string): { q: string; a: string }[] {
  return v.split(/\r?\n\s*\r?\n/).map((blk) => {
    const m = blk.match(/^\s*Q:\s*([\s\S]*?)\r?\n\s*A:\s*([\s\S]*)$/i);
    return m ? { q: m[1]!.trim(), a: m[2]!.trim() } : null;
  }).filter((x): x is { q: string; a: string } => !!x && !!x.q && !!x.a);
}
export const faqToText = (f: { q: string; a: string }[]) => f.map((x) => `Q: ${x.q}\nA: ${x.a}`).join("\n\n");

export const contentHash = (title: string, summary: string | null, body: string, transcript: string, take: string[], faq: { q: string; a: string }[]) =>
  createHash("md5").update(JSON.stringify([title, summary || "", body || "", transcript || "", take, faq])).digest("hex");


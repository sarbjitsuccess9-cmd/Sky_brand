// Pure, immutable document edits used by the editor (every function returns a new Doc, so undo is just "keep the old one").
import { uid, type Doc, type El, type Page } from "../types";

export const mapPage = (doc: Doc, pi: number, fn: (p: Page) => Page): Doc => ({ ...doc, pages: doc.pages.map((p, i) => (i === pi ? fn(p) : p)) });

export function patchEls(doc: Doc, pi: number, ids: string[], patch: Partial<El> | ((e: El) => Partial<El>)): Doc {
  const set = new Set(ids);
  return mapPage(doc, pi, (p) => ({ ...p, els: p.els.map((e) => (set.has(e.id) ? ({ ...e, ...(typeof patch === "function" ? patch(e) : patch) } as El) : e)) }));
}

export const addEl = (doc: Doc, pi: number, el: El): Doc => mapPage(doc, pi, (p) => ({ ...p, els: [...p.els, el] }));
export const removeEls = (doc: Doc, pi: number, ids: string[]): Doc => mapPage(doc, pi, (p) => ({ ...p, els: p.els.filter((e) => !ids.includes(e.id)) }));

export function cloneEls(els: El[], dx = 14, dy = 14): El[] {
  return els.map((e) => ({ ...e, id: uid(), x: e.x + dx, y: e.y + dy, name: e.name, ...(e.type === "image" || e.type === "logo" ? { adj: { ...e.adj } } : {}) }) as El);
}

export function reorder(doc: Doc, pi: number, ids: string[], how: "front" | "back" | "up" | "down"): Doc {
  return mapPage(doc, pi, (p) => {
    const set = new Set(ids);
    const picked = p.els.filter((e) => set.has(e.id));
    const rest = p.els.filter((e) => !set.has(e.id));
    if (how === "front") return { ...p, els: [...rest, ...picked] };
    if (how === "back") return { ...p, els: [...picked, ...rest] };
    const els = [...p.els];
    if (how === "up") {
      for (let i = els.length - 2; i >= 0; i--) if (set.has(els[i]!.id) && !set.has(els[i + 1]!.id)) [els[i], els[i + 1]] = [els[i + 1]!, els[i]!];
    } else {
      for (let i = 1; i < els.length; i++) if (set.has(els[i]!.id) && !set.has(els[i - 1]!.id)) [els[i], els[i - 1]] = [els[i - 1]!, els[i]!];
    }
    return { ...p, els };
  });
}

export const insertPage = (doc: Doc, at: number, page: Page): Doc => ({ ...doc, pages: [...doc.pages.slice(0, at), page, ...doc.pages.slice(at)] });
export function duplicatePage(doc: Doc, pi: number): Doc {
  const src = doc.pages[pi]!;
  const copy: Page = { ...src, id: uid("p"), els: src.els.map((e) => ({ ...e, id: uid(), ...(e.type === "image" || e.type === "logo" ? { adj: { ...e.adj } } : {}) }) as El) };
  return insertPage(doc, pi + 1, copy);
}
export function movePage(doc: Doc, from: number, to: number): Doc {
  if (to < 0 || to >= doc.pages.length || from === to) return doc;
  const pages = [...doc.pages];
  const [p] = pages.splice(from, 1);
  pages.splice(to, 0, p!);
  return { ...doc, pages };
}
export const removePage = (doc: Doc, pi: number): Doc => (doc.pages.length <= 1 ? doc : { ...doc, pages: doc.pages.filter((_, i) => i !== pi) });

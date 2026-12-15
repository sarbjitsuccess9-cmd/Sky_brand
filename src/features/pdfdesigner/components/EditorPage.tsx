import { notFound } from "next/navigation";
import { basePath, type PdOwner } from "../owner";
import { getBrand, getLimits, getTemplate, listAssets, listFonts } from "../queries";
import { sanitizeDoc } from "../types";
import { FONTS } from "../lib/fontDefs";
import { Editor } from "./Editor";

/** Loads one design for its owner (404 for anyone else) and opens the full-screen editor. */
export async function EditorPage({ owner, id }: { owner: PdOwner; id: number }) {
  const t = Number.isFinite(id) && id > 0 ? await getTemplate(owner, id) : null;
  if (!t) notFound();
  const limits = await getLimits(owner.tier);
  const [brand, assets, fonts] = await Promise.all([getBrand(owner), listAssets(owner, "image"), listFonts(true)]);
  let raw: unknown = null;
  try { raw = JSON.parse(t.doc); } catch { /* handled below */ }
  const doc = sanitizeDoc(raw, 300);
  if (!doc) notFound();
  const base = basePath(owner);
  return (
    <Editor
      kind="template"
      id={t.id}
      title={t.title}
      initialDoc={doc}
      brand={brand}
      assets={assets}
      limits={limits}
      fonts={fontList(fonts.map((f) => f.font_key))}
      backHref={base}
      brandHref={`${base}/brand`}
      saveUrl={`/api/pdfdesigner/templates/${t.id}`}
      uploadsEnabled
    />
  );
}

export function fontList(activeKeys: string[]) {
  const list = FONTS.filter((f) => activeKeys.includes(f.key));
  return (list.length ? list : FONTS.slice(0, 1)).map((f) => ({ key: f.key, label: f.label, italic: f.italic, group: f.group }));
}

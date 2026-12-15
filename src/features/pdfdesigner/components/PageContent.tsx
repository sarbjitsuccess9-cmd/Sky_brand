"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { brandValues, fillTokens, isPlainAdj, type Adj, type Brand, type El, type ImageEl, type Page, type ShapeEl, type TextEl } from "../types";
import { cssFamily, ensureFont, fontsVersion, layoutCached, onFontsLoaded } from "../lib/text";
import { loadAsset, processImage } from "../lib/image";
import { renderPdfPage } from "../lib/pdfjs";

const subscribe = (fn: () => void) => onFontsLoaded(fn);
export const useFontsVersion = () => useSyncExternalStore(subscribe, fontsVersion, () => 0);

type Pic = { url: string; w: number; h: number } | "none" | "loading";

/** Resolves a picture (plus its adjustments) to something an SVG <image> can show. */
function usePicture(id: number | null | undefined, adj: Adj): Pic {
  const [pic, setPic] = useState<Pic>("loading");
  const key = JSON.stringify(adj);
  useEffect(() => {
    if (!id) { setPic("none"); return; }
    let live = true;
    const a = JSON.parse(key) as Adj;
    const t = setTimeout(() => {
      loadAsset(id)
        .then(async (src) => {
          const p = isPlainAdj(a) ? { url: src.url } : await processImage(src, a);
          if (live) setPic({ url: p.url, w: src.w, h: src.h });
        })
        .catch(() => live && setPic("none"));
    }, isPlainAdj(JSON.parse(key) as Adj) ? 0 : 140);
    return () => { live = false; clearTimeout(t); };
  }, [id, key]);
  return pic;
}

function usePdfBg(asset: number | undefined, pageNo: number | undefined, px: number): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const bucket = px <= 220 ? 200 : px <= 700 ? 640 : 1400;
  useEffect(() => {
    if (!asset || !pageNo) { setUrl(null); return; }
    let live = true;
    renderPdfPage(asset, pageNo, bucket).then((u) => live && setUrl(u)).catch(() => live && setUrl(null));
    return () => { live = false; };
  }, [asset, pageNo, bucket]);
  return url;
}

const transform = (e: El) => `translate(${e.x + e.w / 2} ${e.y + e.h / 2}) rotate(${e.rot}) translate(${-e.w / 2} ${-e.h / 2})`;

function TextNode({ el, values, hideText, editing }: { el: TextEl; values: Record<string, string>; hideText: boolean; editing: boolean }) {
  useEffect(() => { void ensureFont(el.font); }, [el.font]);
  const fv = useFontsVersion();
  const text = fillTokens(el.text, values, true);
  const laid = useMemo(() => layoutCached(el, text), [el, text, fv]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <g data-el={el.id} transform={transform(el)} opacity={el.opacity} style={{ cursor: el.locked ? "default" : "move" }}>
      <rect width={el.w} height={el.h} fill={el.fill ?? "transparent"} />
      {editing && !el.text.trim() && <rect width={el.w} height={el.h} fill="none" stroke="#1463ff" strokeDasharray="4 3" strokeWidth={0.75} opacity={0.6} />}
      {!hideText &&
        laid.lines.map((l, i) =>
          l.text ? (
            <text
              key={i}
              x={l.x}
              y={l.y}
              fill={el.color}
              fontFamily={cssFamily(el.font)}
              fontSize={laid.size}
              fontWeight={el.bold ? 700 : 400}
              fontStyle={el.italic ? "italic" : "normal"}
              letterSpacing={el.letterSpacing || undefined}
              textDecoration={el.underline ? "underline" : undefined}
              style={{ whiteSpace: "pre", userSelect: "none" }}
            >
              {l.text}
            </text>
          ) : null,
        )}
    </g>
  );
}

function ImageNode({ el, brand, editing }: { el: ImageEl; brand: Brand; editing: boolean }) {
  const id = el.type === "logo" ? brand.logos[el.slot] : el.asset;
  const pic = usePicture(id, el.adj);
  const clipId = `pdc-${el.id}`;
  const r = el.shape === "rounded" ? Math.min(el.radius, el.w / 2, el.h / 2) : 0;
  const par = el.fit === "stretch" ? "none" : el.fit === "cover" ? "xMidYMid slice" : "xMidYMid meet";
  const empty = !id || pic === "none";
  return (
    <g data-el={el.id} transform={transform(el)} opacity={el.opacity} style={{ cursor: el.locked ? "default" : "move" }}>
      <defs>
        <clipPath id={clipId}>
          {el.shape === "circle" ? <ellipse cx={el.w / 2} cy={el.h / 2} rx={el.w / 2} ry={el.h / 2} /> : <rect width={el.w} height={el.h} rx={r} ry={r} />}
        </clipPath>
      </defs>
      <rect width={el.w} height={el.h} fill="transparent" />
      {!empty && pic !== "loading" && <image data-pic={id} href={pic.url} width={el.w} height={el.h} preserveAspectRatio={par} clipPath={`url(#${clipId})`} />}
      {empty && editing && (
        <g>
          <rect width={el.w} height={el.h} rx={r || 6} fill="#eef3ff" stroke="#1463ff" strokeDasharray="5 4" strokeWidth={1} />
          <text x={el.w / 2} y={el.h / 2} textAnchor="middle" dominantBaseline="middle" fontSize={Math.max(8, Math.min(el.w / 9, el.h / 3, 16))} fill="#1463ff" fontFamily="Inter, sans-serif" style={{ userSelect: "none" }}>
            {el.type === "logo" ? `Add your ${el.slot === "logo_white" ? "white logo" : el.slot === "icon" ? "icon" : el.slot === "partner" ? "partner logo" : "logo"} in Brand kit` : "Add a picture"}
          </text>
        </g>
      )}
    </g>
  );
}

function ShapeNode({ el }: { el: ShapeEl }) {
  const stroke = el.stroke && el.strokeW > 0 ? el.stroke : undefined;
  return (
    <g data-el={el.id} transform={transform(el)} opacity={el.opacity} style={{ cursor: el.locked ? "default" : "move" }}>
      {el.type === "line" ? (
        <>
          <rect width={el.w} height={Math.max(el.h, 14)} y={-(Math.max(el.h, 14) - el.h) / 2} fill="transparent" />
          <line x1={0} y1={el.h / 2} x2={el.w} y2={el.h / 2} stroke={el.stroke ?? "#05070d"} strokeWidth={Math.max(0.5, el.strokeW)} />
        </>
      ) : el.type === "ellipse" ? (
        <ellipse cx={el.w / 2} cy={el.h / 2} rx={el.w / 2} ry={el.h / 2} fill={el.fill ?? "none"} stroke={stroke} strokeWidth={stroke ? el.strokeW : 0} pointerEvents="all" />
      ) : (
        <rect width={el.w} height={el.h} rx={Math.min(el.radius, el.w / 2, el.h / 2)} fill={el.fill ?? "none"} stroke={stroke} strokeWidth={stroke ? el.strokeW : 0} pointerEvents="all" />
      )}
    </g>
  );
}

/** Everything drawn on one page, in page units. Used by the editor, thumbnails and presentation mode. */
export function PageContent({ page, brand, values, editing = false, hideTextOf = null, px = 600 }: { page: Page; brand: Brand; values?: Record<string, string>; editing?: boolean; hideTextOf?: string | null; px?: number }) {
  const vals = useMemo(() => ({ ...brandValues(brand), ...(values ?? {}) }), [brand, values]);
  const bg = usePdfBg(page.pdf?.asset, page.pdf?.page, px);
  return (
    <>
      <rect data-page="1" width={page.w} height={page.h} fill={page.bg} />
      {page.pdf && bg && <image href={bg} width={page.w} height={page.h} preserveAspectRatio="none" pointerEvents="none" />}
      {page.els.map((el) => {
        if (el.hidden) return null;
        if (el.type === "text") return <TextNode key={el.id} el={el} values={vals} hideText={hideTextOf === el.id} editing={editing} />;
        if (el.type === "image" || el.type === "logo") return <ImageNode key={el.id} el={el} brand={brand} editing={editing} />;
        return <ShapeNode key={el.id} el={el} />;
      })}
    </>
  );
}

/** A non-interactive page picture (thumbnail strip, template chooser, presentation). */
export function PageSvg({ page, brand, values, className, px = 200 }: { page: Page; brand: Brand; values?: Record<string, string>; className?: string; px?: number }) {
  return (
    <svg viewBox={`0 0 ${page.w} ${page.h}`} className={className} style={{ pointerEvents: "none", display: "block" }} role="img" aria-label="Page preview">
      <PageContent page={page} brand={brand} values={values} px={px} />
    </svg>
  );
}

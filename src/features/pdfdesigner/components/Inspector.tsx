"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceBetween, ArrowDownToLine, ArrowUpToLine, Bold, ChevronDown,
  ChevronUp, Copy, Italic, Lock, LockOpen, RotateCcw, Trash2, Underline, Upload, X, AlignLeft, AlignCenter, AlignRight,
} from "lucide-react";
import { BRAND_TOKENS, BRAND_TOKEN_LABEL, DEFAULT_ADJ, LOGO_SLOTS, PAGE_PRESETS, assetFileUrl, type Adj, type AssetInfo, type Brand, type Doc, type El, type ImageEl, type Limits, type LogoSlot, type Page, type ShapeEl, type TextEl } from "../types";
import { alignEls, distributeEls, type AlignMode } from "../lib/geometry";
import { patchEls, reorder } from "../lib/ops";
import { Btn, ColorField, IconBtn, NumField, Range, Row, Section, Seg, inputCls } from "./kit";

type Patch = Partial<El> | ((e: El) => Partial<El>);
type Props = {
  doc: Doc;
  page: Page;
  pageIdx: number;
  sel: El[];
  brand: Brand;
  assets: AssetInfo[];
  fonts: { key: string; label: string; italic: boolean; group: string }[];
  swatches: string[];
  limits: Limits;
  brandHref: string;
  patch: (p: Patch, key?: string) => void;
  applyDoc: (d: Doc, o?: { push?: boolean; key?: string }) => void;
  duplicate: () => void;
  remove: () => void;
  pickPicture: (elId?: string) => void;
  choosePicture: (a: AssetInfo, elId: string) => void;
  replaceLogo: (slot: LogoSlot) => void;
  removeAsset: (id: number) => Promise<void>;
  uploading: boolean;
  tokens: string[];
  setPage: (fn: (p: Page) => Page) => void;
  onEditText: (id: string) => void;
  onSelect: (ids: string[]) => void;
};

const isText = (e: El): e is TextEl => e.type === "text";
const isPic = (e: El): e is ImageEl => e.type === "image" || e.type === "logo";
const isShape = (e: El): e is ShapeEl => e.type === "rect" || e.type === "ellipse" || e.type === "line";

export function Inspector(p: Props) {
  const { sel } = p;
  if (sel.length === 0) return <PagePanel {...p} />;
  const one = sel.length === 1 ? sel[0]! : null;
  return (
    <div data-testid="inspector" className="text-ink">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <p className="text-[13px] font-bold">{one ? (isText(one) ? "Text" : one.type === "logo" ? "Logo" : one.type === "image" ? "Picture" : one.type === "ellipse" ? "Circle" : one.type === "line" ? "Line" : "Box") : `${sel.length} items selected`}</p>
        <button type="button" onClick={() => p.onSelect([])} className="text-[12px] font-semibold text-muted hover:text-ink">Done</button>
      </div>
      {one && isText(one) && <TextPanel {...p} el={one} />}
      {one && isPic(one) && <PicturePanel {...p} el={one} />}
      {one && isShape(one) && <ShapePanel {...p} el={one} />}
      <ArrangePanel {...p} />
    </div>
  );
}

// ---------------------------------------------------------------- page
function PagePanel({ page, doc, brand, brandHref, setPage, swatches, applyDoc, pageIdx }: Props) {
  const preset = PAGE_PRESETS.find((x) => x.w === page.w && x.h === page.h)?.key ?? "custom";
  return (
    <div data-testid="page-panel" className="text-ink">
      <Section title="Page">
        <Row label="Size">
          <select
            aria-label="Page size"
            value={preset}
            onChange={(e) => {
              const pr = PAGE_PRESETS.find((x) => x.key === e.target.value);
              if (pr) setPage((pg) => ({ ...pg, w: pr.w, h: pr.h }));
            }}
            className={inputCls}
          >
            {PAGE_PRESETS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            <option value="custom">Custom</option>
          </select>
        </Row>
        <Row label="Width × height">
          <NumField label="Page width" value={page.w} min={100} max={4000} onChange={(n) => setPage((pg) => ({ ...pg, w: Math.round(n) }))} />
          <NumField label="Page height" value={page.h} min={100} max={4000} onChange={(n) => setPage((pg) => ({ ...pg, h: Math.round(n) }))} />
        </Row>
        <Btn onClick={() => applyDoc({ ...doc, pages: doc.pages.map((pg) => (pg.pdf ? pg : { ...pg, w: page.w, h: page.h })) })} className="w-full">Use this size on every page</Btn>
        <Row label="Colour"><ColorField label="Page background" value={page.bg} onChange={(c) => c && setPage((pg) => ({ ...pg, bg: c }))} swatches={swatches} /></Row>
        {page.pdf && (
          <div className="rounded-lg bg-mist p-2.5 text-[12px] text-muted">
            This page uses page {page.pdf.page} of an uploaded PDF as its background.
            <button type="button" onClick={() => setPage((pg) => ({ ...pg, pdf: null }))} className="ml-1 font-semibold text-brand hover:underline">Remove background</button>
          </div>
        )}
        <p className="text-[12px] text-muted">Page {pageIdx + 1} of {doc.pages.length}. Click anything on the page to edit it, or use the toolbar to add text, pictures and logos.</p>
      </Section>
      <Section title="Brand kit">
        <p className="text-[12px] text-muted">Type these in any text box and they fill themselves from your Brand kit:</p>
        <div className="flex flex-wrap gap-1">
          {BRAND_TOKENS.map((t) => <code key={t} className="rounded-md bg-mist px-1.5 py-0.5 text-[11px]" title={BRAND_TOKEN_LABEL[t]}>{`{{${t}}}`}</code>)}
          <code className="rounded-md bg-mist px-1.5 py-0.5 text-[11px]">{`{{date}}`}</code>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {LOGO_SLOTS.map((s) => <span key={s.key} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${brand.logos[s.key] ? "bg-ok/10 text-ok" : "bg-mist text-muted"}`}>{s.label}{brand.logos[s.key] ? " ✓" : ""}</span>)}
        </div>
        <Link href={brandHref} className="inline-block text-[12.5px] font-semibold text-brand hover:underline">Open your Brand kit →</Link>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- text
function TextPanel({ el, patch, fonts, swatches, tokens, onEditText }: Props & { el: TextEl }) {
  const [custom, setCustom] = useState("");
  const f = fonts.find((x) => x.key === el.font);
  const insert = (t: string) => patch({ text: `${el.text}${el.text && !el.text.endsWith(" ") ? " " : ""}{{${t}}}` } as Partial<El>);
  return (
    <>
      <Section title="Words">
        <textarea
          aria-label="Text content"
          value={el.text}
          rows={3}
          onChange={(e) => patch({ text: e.target.value } as Partial<El>, "text")}
          className="w-full rounded-lg border border-line bg-white p-2.5 text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
        <div className="flex gap-1.5">
          <select aria-label="Insert placeholder" value="" onChange={(e) => e.target.value && insert(e.target.value)} className={inputCls}>
            <option value="">Insert placeholder…</option>
            {BRAND_TOKENS.map((t) => <option key={t} value={t}>{BRAND_TOKEN_LABEL[t]} {`{{${t}}}`}</option>)}
            <option value="date">Today&apos;s date {`{{date}}`}</option>
            {tokens.filter((t) => !(BRAND_TOKENS as readonly string[]).includes(t) && t !== "date" && t !== "year").map((t) => <option key={t} value={t}>Your field {`{{${t}}}`}</option>)}
          </select>
          <Btn onClick={() => onEditText(el.id)} title="Type on the page">Edit on page</Btn>
        </div>
        <div className="flex gap-1.5">
          <input aria-label="New fill-in field name" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 30))} placeholder="Add your own field, e.g. name" className={inputCls} />
          <Btn disabled={!custom} onClick={() => { insert(custom.toLowerCase()); setCustom(""); }}>Add</Btn>
        </div>
      </Section>
      <Section title="Style">
        <Row label="Font">
          <select aria-label="Font" value={el.font} onChange={(e) => patch({ font: e.target.value } as Partial<El>)} className={inputCls}>
            {[...new Set(fonts.map((x) => x.group))].map((g) => (
              <optgroup key={g} label={g}>{fonts.filter((x) => x.group === g).map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</optgroup>
            ))}
          </select>
        </Row>
        <Row label="Size">
          <NumField label="Font size" value={el.size} min={4} max={400} step={1} suffix="pt" onChange={(n) => patch({ size: n } as Partial<El>, "size")} />
          <div className="flex gap-1">
            <IconBtn label="Bold" active={el.bold} onClick={() => patch({ bold: !el.bold } as Partial<El>)}><Bold className="size-4" /></IconBtn>
            <IconBtn label="Italic" active={el.italic} disabled={f ? !f.italic : false} onClick={() => patch({ italic: !el.italic } as Partial<El>)}><Italic className="size-4" /></IconBtn>
            <IconBtn label="Underline" active={el.underline} onClick={() => patch({ underline: !el.underline } as Partial<El>)}><Underline className="size-4" /></IconBtn>
          </div>
        </Row>
        <Row label="Colour"><ColorField label="Text" value={el.color} onChange={(c) => c && patch({ color: c } as Partial<El>)} swatches={swatches} /></Row>
        <Row label="Align">
          <Seg label="Text align" value={el.align} onChange={(v) => patch({ align: v } as Partial<El>)} options={[{ v: "left", label: <AlignLeft className="size-4" />, title: "Left" }, { v: "center", label: <AlignCenter className="size-4" />, title: "Centre" }, { v: "right", label: <AlignRight className="size-4" />, title: "Right" }]} />
          <Seg label="Vertical align" value={el.vAlign} onChange={(v) => patch({ vAlign: v } as Partial<El>)} options={[{ v: "top", label: "Top", title: "Top" }, { v: "middle", label: "Mid", title: "Middle" }, { v: "bottom", label: "Low", title: "Bottom" }]} />
        </Row>
        <Row label="Line gap"><Range label="Line spacing" value={el.lineHeight} min={0.8} max={3} step={0.05} onChange={(n) => patch({ lineHeight: n } as Partial<El>, "lh")} /></Row>
        <Row label="Letter gap"><Range label="Letter spacing" value={el.letterSpacing} min={-2} max={20} step={0.25} onChange={(n) => patch({ letterSpacing: n } as Partial<El>, "ls")} /></Row>
        <Row label="Case">
          <Seg label="Text case" value={el.textTransform} onChange={(v) => patch({ textTransform: v } as Partial<El>)} options={[{ v: "none", label: "Aa", title: "As typed" }, { v: "upper", label: "AA", title: "UPPERCASE" }, { v: "lower", label: "aa", title: "lowercase" }, { v: "title", label: "Ab", title: "Title Case" }]} />
        </Row>
        <Row label="Fit">
          <Seg label="Fit" value={el.fit} onChange={(v) => patch({ fit: v } as Partial<El>)} options={[{ v: "wrap", label: "Wrap", title: "Wrap to the box" }, { v: "shrink", label: "Shrink", title: "Shrink text to fit the box" }, { v: "single", label: "1 line", title: "One line, shrink to the width" }]} />
        </Row>
        <Row label="Box fill"><ColorField label="Box fill" value={el.fill} allowNone onChange={(c) => patch({ fill: c } as Partial<El>)} swatches={swatches} /></Row>
        <Row label="Padding"><Range label="Padding" value={el.pad} min={0} max={60} onChange={(n) => patch({ pad: n } as Partial<El>, "pad")} /></Row>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------- picture / logo
function PicturePanel({ el, patch, brand, assets, swatches, pickPicture, choosePicture, replaceLogo, removeAsset, uploading, brandHref }: Props & { el: ImageEl }) {
  const adj = el.adj;
  const setAdj = (a: Partial<Adj>, key?: string) => patch({ adj: { ...adj, ...a } } as Partial<El>, key ? `adj-${key}` : undefined);
  const isLogo = el.type === "logo";
  const hasSrc = isLogo ? !!brand.logos[el.slot] : !!el.asset;
  return (
    <>
      <Section title={isLogo ? "Which logo" : "Picture"}>
        {isLogo ? (
          <>
            <Row label="Logo">
              <select aria-label="Logo variant" value={el.slot} onChange={(e) => patch({ slot: e.target.value } as Partial<El>)} className={inputCls}>
                {LOGO_SLOTS.map((s) => <option key={s.key} value={s.key}>{s.label}{brand.logos[s.key] ? "" : " (not added yet)"}</option>)}
              </select>
            </Row>
            <p className="text-[12px] text-muted">
              This box shows your Brand kit&apos;s <b>{LOGO_SLOTS.find((s) => s.key === el.slot)?.label.toLowerCase()}</b>. Change it once and every page of every design follows.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Btn onClick={() => replaceLogo(el.slot)} disabled={uploading}><Upload className="size-4" /> {hasSrc ? "Replace this logo" : "Upload this logo"}</Btn>
              <Link href={brandHref} className="inline-flex h-9 items-center rounded-lg px-3 text-[13px] font-semibold text-brand hover:bg-brand/5">Brand kit</Link>
            </div>
          </>
        ) : (
          <>
            <Btn onClick={() => pickPicture(el.id)} disabled={uploading} className="w-full"><Upload className="size-4" /> {el.asset ? "Replace picture" : "Upload a picture"}</Btn>
            {assets.length > 0 && (
              <div>
                <p className="mb-1 text-[11px] font-semibold text-faint">Your pictures</p>
                <div className="grid grid-cols-4 gap-1.5" data-testid="library">
                  {assets.slice(0, 24).map((a) => (
                    <div key={a.id} className="group relative">
                      <button type="button" title={a.name} onClick={() => choosePicture(a, el.id)} className={`block aspect-square w-full overflow-hidden rounded-lg border bg-mist ${el.asset === a.id ? "border-brand ring-2 ring-brand/30" : "border-line"}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={assetFileUrl(a.id)} alt={a.name} className="size-full object-cover" loading="lazy" />
                      </button>
                      <button type="button" aria-label={`Delete ${a.name}`} onClick={() => void removeAsset(a.id)} className="absolute right-0.5 top-0.5 hidden size-5 items-center justify-center rounded-full bg-ink/80 text-white group-hover:flex"><X className="size-3" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </Section>
      <Section title="Fit & shape">
        <Row label="Fit">
          <Seg label="Picture fit" value={el.fit} onChange={(v) => patch({ fit: v } as Partial<El>)} options={[{ v: "contain", label: "Fit", title: "Fit inside the box" }, { v: "cover", label: "Fill", title: "Fill the box (crops)" }, { v: "stretch", label: "Stretch", title: "Stretch to the box" }]} />
        </Row>
        <Row label="Shape">
          <Seg label="Picture shape" value={el.shape} onChange={(v) => patch({ shape: v } as Partial<El>)} options={[{ v: "rect", label: "Square", title: "Square corners" }, { v: "rounded", label: "Round", title: "Rounded corners" }, { v: "circle", label: "Circle", title: "Circle" }]} />
        </Row>
        {el.shape === "rounded" && <Row label="Corners"><Range label="Corner radius" value={el.radius} min={0} max={200} onChange={(n) => patch({ radius: n } as Partial<El>, "radius")} /></Row>}
      </Section>
      <Section title="Adjust" open={false}>
        <Row label="Brightness"><Range label="Brightness" value={adj.brightness} min={-100} max={100} onChange={(n) => setAdj({ brightness: n }, "b")} /></Row>
        <Row label="Contrast"><Range label="Contrast" value={adj.contrast} min={-100} max={100} onChange={(n) => setAdj({ contrast: n }, "c")} /></Row>
        <Row label="Saturation"><Range label="Saturation" value={adj.saturation} min={-100} max={100} onChange={(n) => setAdj({ saturation: n }, "s")} /></Row>
        <Row label="Hue"><Range label="Hue" value={adj.hue} min={-180} max={180} onChange={(n) => setAdj({ hue: n }, "h")} /></Row>
        <Row label="Tint">
          <ColorField label="Tint" value={adj.tint} allowNone onChange={(c) => setAdj({ tint: c })} swatches={["#ffffff", "#000000", ...swatches.slice(0, 4)]} />
        </Row>
        {adj.tint && <Row label="Tint amount"><Range label="Tint amount" value={adj.tintAmount} min={0} max={100} onChange={(n) => setAdj({ tintAmount: n }, "t")} /></Row>}
        <div className="flex gap-1.5">
          <Btn onClick={() => setAdj({ tint: "#ffffff", tintAmount: 100 })} title="Paint the whole picture white (e.g. a logo for dark pages)">Make it white</Btn>
          <Btn onClick={() => setAdj({ tint: "#000000", tintAmount: 100 })}>Make it black</Btn>
        </div>
        <label className="flex items-center gap-2 text-[13px] font-medium">
          <input type="checkbox" checked={adj.removeBg} onChange={(e) => setAdj({ removeBg: e.target.checked })} className="size-4 accent-[#1463ff]" aria-label="Remove background" />
          Remove the background
        </label>
        {adj.removeBg && (
          <>
            <Row label="Strength"><Range label="Background tolerance" value={adj.bgTol} min={0} max={100} onChange={(n) => setAdj({ bgTol: n }, "bg")} /></Row>
            <p className="text-[12px] text-muted">Clears the colour found at the picture&apos;s edges. Raise the strength if a halo is left; lower it if the picture itself starts to fade.</p>
          </>
        )}
        <Btn onClick={() => patch({ adj: { ...DEFAULT_ADJ } } as Partial<El>)}><RotateCcw className="size-4" /> Reset adjustments</Btn>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------- shape
function ShapePanel({ el, patch, swatches }: Props & { el: ShapeEl }) {
  return (
    <Section title="Shape">
      {el.type !== "line" && <Row label="Fill"><ColorField label="Fill" value={el.fill} allowNone onChange={(c) => patch({ fill: c } as Partial<El>)} swatches={swatches} /></Row>}
      <Row label={el.type === "line" ? "Colour" : "Outline"}><ColorField label="Outline" value={el.stroke} allowNone={el.type !== "line"} onChange={(c) => patch({ stroke: c } as Partial<El>)} swatches={swatches} /></Row>
      <Row label="Thickness"><Range label="Outline width" value={el.strokeW} min={0} max={40} step={0.5} onChange={(n) => patch({ strokeW: n } as Partial<El>, "sw")} /></Row>
      {el.type === "rect" && <Row label="Corners"><Range label="Corner radius" value={el.radius} min={0} max={200} onChange={(n) => patch({ radius: n } as Partial<El>, "rad")} /></Row>}
    </Section>
  );
}

// ---------------------------------------------------------------- arrange (every element)
function ArrangePanel({ sel, patch, duplicate, remove, applyDoc, doc, pageIdx, page }: Props) {
  const one = sel.length === 1 ? sel[0]! : null;
  const ids = sel.map((e) => e.id);
  const align = (m: AlignMode) => {
    const r = alignEls(sel, m, page);
    applyDoc(patchEls(doc, pageIdx, ids, (e) => r[e.id] ?? {}));
  };
  const dist = (axis: "x" | "y") => {
    const r = distributeEls(sel, axis);
    applyDoc(patchEls(doc, pageIdx, ids, (e) => r[e.id] ?? {}));
  };
  const order = (how: "front" | "back" | "up" | "down") => applyDoc(reorder(doc, pageIdx, ids, how));
  const locked = sel.every((e) => e.locked);
  return (
    <>
      {one && (
        <Section title="Position & size">
          <div className="grid grid-cols-2 gap-2">
            <Row label="X"><NumField label="X position" value={one.x} onChange={(n) => patch({ x: n }, "x")} suffix="pt" /></Row>
            <Row label="Y"><NumField label="Y position" value={one.y} onChange={(n) => patch({ y: n }, "y")} suffix="pt" /></Row>
            <Row label="Width"><NumField label="Width" value={one.w} min={2} onChange={(n) => patch({ w: n }, "w")} suffix="pt" /></Row>
            <Row label="Height"><NumField label="Height" value={one.h} min={1} onChange={(n) => patch({ h: n }, "h")} suffix="pt" /></Row>
          </div>
          <Row label="Rotate"><Range label="Rotation" value={Math.round(one.rot)} min={-180} max={180} onChange={(n) => patch({ rot: n }, "rot")} /></Row>
        </Section>
      )}
      <Section title="Arrange">
        <Row label="Opacity"><Range label="Opacity" value={Math.round((one?.opacity ?? sel[0]!.opacity) * 100)} min={0} max={100} onChange={(n) => patch({ opacity: n / 100 }, "op")} /></Row>
        <div>
          <p className="mb-1 text-[11px] font-semibold text-faint">{sel.length > 1 ? "Line up with each other" : "Line up on the page"}</p>
          <div className="flex flex-wrap gap-1">
            <IconBtn label="Align left" onClick={() => align("left")}><AlignStartVertical className="size-4" /></IconBtn>
            <IconBtn label="Align centre" onClick={() => align("centerX")}><AlignCenterVertical className="size-4" /></IconBtn>
            <IconBtn label="Align right" onClick={() => align("right")}><AlignEndVertical className="size-4" /></IconBtn>
            <IconBtn label="Align top" onClick={() => align("top")}><AlignStartHorizontal className="size-4" /></IconBtn>
            <IconBtn label="Align middle" onClick={() => align("middle")}><AlignCenterHorizontal className="size-4" /></IconBtn>
            <IconBtn label="Align bottom" onClick={() => align("bottom")}><AlignEndHorizontal className="size-4" /></IconBtn>
            {sel.length > 2 && <IconBtn label="Space evenly across" onClick={() => dist("x")}><AlignHorizontalSpaceBetween className="size-4" /></IconBtn>}
            {sel.length > 2 && <IconBtn label="Space evenly down" onClick={() => dist("y")}><AlignVerticalSpaceBetween className="size-4" /></IconBtn>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          <IconBtn label="Bring to front" onClick={() => order("front")}><ArrowUpToLine className="size-4" /></IconBtn>
          <IconBtn label="Bring forward" onClick={() => order("up")}><ChevronUp className="size-4" /></IconBtn>
          <IconBtn label="Send backward" onClick={() => order("down")}><ChevronDown className="size-4" /></IconBtn>
          <IconBtn label="Send to back" onClick={() => order("back")}><ArrowDownToLine className="size-4" /></IconBtn>
          <IconBtn label={locked ? "Unlock" : "Lock position"} active={locked} onClick={() => patch({ locked: !locked ? true : undefined })}>{locked ? <Lock className="size-4" /> : <LockOpen className="size-4" />}</IconBtn>
        </div>
        <div className="flex gap-1.5">
          <Btn onClick={duplicate} className="flex-1"><Copy className="size-4" /> Duplicate</Btn>
          <Btn variant="danger" onClick={remove} className="flex-1"><Trash2 className="size-4" /> Delete</Btn>
        </div>
      </Section>
    </>
  );
}

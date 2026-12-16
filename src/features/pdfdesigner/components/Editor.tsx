"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowLeft, Circle, Download, Hand, Image as ImageIcon,
  Layers, Loader2, Minus, MousePointer2, Presentation, Redo2, Ruler, Settings2, Square, Type, Undo2, Wand2, ZoomIn, ZoomOut, Stamp, FileStack, Maximize, X, SquareDashed,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/Toast";
import {
  docTokens, newImage, newPage, newShape, newText, type AssetInfo, type Brand, type Doc, type El, type Limits, type LogoSlot, type Page, type TextEl,
} from "../types";
import {
  aabb, angleTo, boxesIntersect, centerOf, clamp, handlePos, HANDLES, NO_GUIDES, normAngle, resizeBox, round2, snapMove, snapResize, unionBox, type Guides, type Handle,
} from "../lib/geometry";
import { addEl, cloneEls, duplicatePage, insertPage, mapPage, movePage, patchEls, removeEls, removePage, reorder } from "../lib/ops";
import { ensureFont, cssFamily } from "../lib/text";
import { inspectPdfFile } from "../lib/pdfjs";
import { probeFile } from "../lib/image";
import { exportPdf } from "../lib/export";
import { canvasToPngBlob, pageThumb, renderPageCanvas } from "../lib/png";
import { PageContent, PageSvg } from "./PageContent";
import { Inspector } from "./Inspector";
import { PagesPanel } from "./PagesPanel";
import { Present } from "./Present";
import { FillDialog } from "./FillDialog";
import { Btn, IconBtn } from "./kit";

type Tool = "select" | "box" | "hand";
export type EditorProps = {
  kind: "template" | "starter";
  id: number;
  title: string;
  initialDoc: Doc;
  brand: Brand;
  assets: AssetInfo[];
  limits: Limits;
  fonts: { key: string; label: string; italic: boolean; group: string }[];
  backHref: string;
  brandHref: string;
  saveUrl: string;
  uploadsEnabled: boolean;
};

type Gesture =
  | { k: "move"; base: Doc; ids: string[]; start: { x: number; y: number }; sx: number; sy: number; boxes: Record<string, { x: number; y: number }>; union: { x: number; y: number; w: number; h: number }; moved: boolean }
  | { k: "resize"; base: Doc; id: string; handle: Handle; startEl: El; keep: boolean }
  | { k: "rotate"; base: Doc; id: string; a0: number; rot0: number }
  | { k: "draw"; start: { x: number; y: number }; cur: { x: number; y: number }; tool: string }
  | { k: "marquee"; start: { x: number; y: number }; cur: { x: number; y: number }; additive: boolean; before: string[] }
  | { k: "pan"; sx: number; sy: number; left: number; top: number; moved: boolean; tap: boolean };

const SWATCH_BASE = ["#05070d", "#ffffff", "#1463ff", "#22d3ee", "#e11d48", "#f59e0b", "#16a34a", "#7c3aed", "#64748b", "#f4f1ea"];
const MAX_HISTORY = 120;

export function Editor(props: EditorProps) {
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // ---------- document + history ----------
  const [doc, setDocState] = useState<Doc>(props.initialDoc);
  const docRef = useRef(doc);
  const past = useRef<Doc[]>([]);
  const future = useRef<Doc[]>([]);
  const coalesce = useRef<{ key: string; at: number } | null>(null);
  const [, bump] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const pageIdxRef = useRef(0);
  pageIdxRef.current = pageIdx;
  const [sel, setSel] = useState<string[]>([]);
  const selRef = useRef<string[]>([]);
  selRef.current = sel;
  const [title, setTitle] = useState(props.title);
  const [brand, setBrand] = useState<Brand>(props.brand);
  const [assets, setAssets] = useState<AssetInfo[]>(props.assets);
  const [tool, setTool] = useState<Tool>("select");
  const [zoom, setZoom] = useState(0.8);
  const [fit, setFit] = useState(true);
  const [snapOn, setSnapOn] = useState(true);
  const [guides, setGuides] = useState<Guides>(NO_GUIDES);
  const [editing, setEditing] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ x: number; y: number; w: number; h: number; kind: "draw" | "marquee" } | null>(null);
  const [chooser, setChooser] = useState<{ box: { x: number; y: number; w: number; h: number } } | null>(null);
  const [hud, setHud] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"none" | "edit" | "pages" | "layers">("none");
  const [panelTab, setPanelTab] = useState<"design" | "layers" | "pages">("design");
  const [present, setPresent] = useState(false);
  const [fillOpen, setFillOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [save, setSave] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [coarse, setCoarse] = useState(false);

  const page: Page = doc.pages[Math.min(pageIdx, doc.pages.length - 1)]!;
  const pi = Math.min(pageIdx, doc.pages.length - 1);
  const selEls = useMemo(() => page.els.filter((e) => sel.includes(e.id)), [page, sel]);

  const apply = useCallback((next: Doc, o: { push?: boolean; key?: string } = {}) => {
    const cur = docRef.current;
    if (next === cur) return;
    if (o.push !== false) {
      const now = Date.now();
      const c = coalesce.current;
      if (!(o.key && c && c.key === o.key && now - c.at < 900)) {
        past.current.push(cur);
        if (past.current.length > MAX_HISTORY) past.current.shift();
        future.current = [];
      }
      coalesce.current = o.key ? { key: o.key, at: now } : null;
    }
    docRef.current = next;
    setDocState(next);
    setSave("dirty");
    bump((n) => n + 1);
  }, []);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(docRef.current);
    docRef.current = prev;
    setDocState(prev);
    setSave("dirty");
    coalesce.current = null;
    setSel((s) => s.filter((id) => prev.pages.some((p) => p.els.some((e) => e.id === id))));
    setPageIdx((i) => Math.min(i, prev.pages.length - 1));
    bump((n) => n + 1);
  }, []);
  const redo = useCallback(() => {
    const nxt = future.current.pop();
    if (!nxt) return;
    past.current.push(docRef.current);
    docRef.current = nxt;
    setDocState(nxt);
    setSave("dirty");
    coalesce.current = null;
    setSel((s) => s.filter((id) => nxt.pages.some((p) => p.els.some((e) => e.id === id))));
    setPageIdx((i) => Math.min(i, nxt.pages.length - 1));
    bump((n) => n + 1);
  }, []);

  /** Change the selected elements (sliders pass a key so one drag = one undo step). */
  const patchSel = useCallback((patch: Partial<El> | ((e: El) => Partial<El>), key?: string) => {
    const ids = selRef.current;
    if (!ids.length) return;
    apply(patchEls(docRef.current, pi, ids, patch), { key: key ? `${key}:${ids.join(",")}` : undefined });
  }, [apply, pi]);

  // ---------- fonts ----------
  useEffect(() => {
    const used = new Set<string>(["inter"]);
    for (const p of doc.pages) for (const e of p.els) if (e.type === "text") used.add(e.font);
    used.forEach((f) => void ensureFont(f));
  }, [doc]);

  // ---------- zoom / viewport ----------
  const scrollRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fitZoom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return 0.8;
    const pad = coarse ? 20 : 48;
    return clamp(Math.min((el.clientWidth - pad) / page.w, (el.clientHeight - pad) / page.h), 0.1, 4);
  }, [page.w, page.h, coarse]);
  useEffect(() => { setCoarse(window.matchMedia("(pointer: coarse)").matches); }, []);
  useLayoutEffect(() => {
    if (!fit) return;
    setZoom(fitZoom());
  }, [fit, fitZoom, page.id, sheet, panelTab, mounted]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { if (fit) setZoom(fitZoom()); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, fitZoom, mounted]);
  const setZoomTo = useCallback((z: number, focus?: { x: number; y: number }) => {
    const nz = clamp(z, 0.1, 5);
    const el = scrollRef.current;
    if (el && focus) {
      const pre = { x: (el.scrollLeft + focus.x) / zoomRef.current, y: (el.scrollTop + focus.y) / zoomRef.current };
      requestAnimationFrame(() => { el.scrollLeft = pre.x * nz - focus.x; el.scrollTop = pre.y * nz - focus.y; });
    }
    setFit(false);
    setZoom(nz);
  }, []);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  // ---------- creating things ----------
  const baseUnit = Math.min(page.w, page.h);
  const textSize = Math.max(10, Math.round(baseUnit * 0.04));
  const place = useCallback((el: El, opts: { edit?: boolean } = {}) => {
    apply(addEl(docRef.current, pi, el));
    setSel([el.id]);
    setTool("select");
    if (opts.edit && el.type === "text") setEditing(el.id);
  }, [apply, pi]);

  const centerBox = (w: number, h: number) => ({ x: round2((page.w - w) / 2), y: round2((page.h - h) / 2) });
  const addText = (box?: { x: number; y: number; w: number; h: number }) => {
    const w = box?.w ?? Math.min(page.w * 0.6, 340);
    const h = box?.h ?? Math.max(40, textSize * 2.4);
    const at = box ?? { ...centerBox(w, h), w, h };
    const t = newText(at.x, at.y, w, h, "Your text here");
    t.size = textSize;
    t.color = "#05070d";
    place(t, { edit: true });
  };
  const addLogo = (box?: { x: number; y: number; w: number; h: number }, slot?: LogoSlot) => {
    const w = box?.w ?? Math.min(page.w * 0.35, 220);
    const h = box?.h ?? w * 0.4;
    const at = box ?? { ...centerBox(w, h), w, h };
    const l = newImage("logo", at.x, at.y, w, h);
    l.slot = slot ?? (brand.logos.logo ? "logo" : (["logo_white", "icon", "partner"] as LogoSlot[]).find((s) => brand.logos[s]) ?? "logo");
    place(l);
  };
  const addShape = (type: "rect" | "ellipse" | "line", box?: { x: number; y: number; w: number; h: number }) => {
    const w = box?.w ?? (type === "line" ? Math.min(page.w * 0.5, 300) : Math.min(page.w * 0.35, 220));
    const h = box?.h ?? (type === "ellipse" ? w : 120);
    const at = box ?? { ...centerBox(w, h), w, h };
    const s = newShape(type, at.x, at.y, w, h);
    if (type !== "line") s.fill = brand.color || "#1463ff";
    else s.h = 4;
    place(s);
  };

  // ---------- uploads ----------
  const fileRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const pickTarget = useRef<{ elId?: string; at?: { x: number; y: number } } | null>(null);
  const logoSlotRef = useRef<LogoSlot>("logo");
  const [uploading, setUploading] = useState(false);

  const upload = useCallback(async (file: File, kind: "image" | "logo" | "pdf", slot?: LogoSlot): Promise<AssetInfo | null> => {
    setError(null);
    const maxMb = Math.min(10, props.limits.max_upload_mb);
    if (file.size > maxMb * 1024 * 1024) { setError(`That file is ${(file.size / 1048576).toFixed(1)} MB — your plan allows ${maxMb} MB.`); return null; }
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const okImg = /^(png|jpe?g|svg|webp|gif)$/.test(ext) || /^image\/(png|jpeg|svg\+xml|webp|gif)$/.test(file.type);
    if (kind === "pdf" ? !(ext === "pdf" || file.type === "application/pdf") : !okImg) { setError(kind === "pdf" ? "Please choose a PDF file." : "Please choose a PNG, JPG, SVG, WebP or GIF picture."); return null; }
    setUploading(true);
    try {
      const dim = kind === "pdf" ? { w: 0, h: 0 } : await probeFile(file).catch(() => ({ w: 0, h: 0 }));
      const fd = new FormData();
      fd.set("file", file, file.name);
      fd.set("kind", kind);
      if (slot) fd.set("slot", slot);
      fd.set("w", String(dim.w));
      fd.set("h", String(dim.h));
      const r = await fetch("/api/pdfdesigner/assets", { method: "POST", body: fd, credentials: "same-origin" });
      const j = (await r.json().catch(() => null)) as { ok: boolean; error?: string; asset?: AssetInfo } | null;
      if (!r.ok || !j?.ok || !j.asset) { setError(j?.error ?? "The upload did not work. Please try again."); return null; }
      return j.asset;
    } catch {
      setError("The upload did not work. Check your connection and try again.");
      return null;
    } finally {
      setUploading(false);
    }
  }, [props.limits.max_upload_mb]);

  const placePicture = useCallback((a: AssetInfo, target?: { elId?: string; at?: { x: number; y: number } }) => {
    const cur = docRef.current;
    const idx = Math.min(pageIdxRef.current, cur.pages.length - 1);
    const p = cur.pages[idx]!;
    const existing = target?.elId ? p.els.find((e) => e.id === target.elId) : undefined;
    if (existing && existing.type === "image") {
      apply(patchEls(cur, idx, [existing.id], { asset: a.id } as Partial<El>));
      setSel([existing.id]);
      return;
    }
    const nat = a.width && a.height ? a.width / a.height : 1.4;
    const w = Math.min(p.w * 0.6, 320);
    const h = Math.min(w / nat, p.h * 0.7);
    const x = target?.at ? target.at.x - w / 2 : (p.w - w) / 2;
    const y = target?.at ? target.at.y - h / 2 : (p.h - h) / 2;
    const el = newImage("image", round2(x), round2(y), round2(w), round2(h));
    el.asset = a.id;
    apply(addEl(cur, idx, el));
    setSel([el.id]);
    setTool("select");
  }, [apply]);

  /** Upload a picture and either put it into an empty picture box or drop it on the page. */
  const addPicture = useCallback(async (file: File, target?: { elId?: string; at?: { x: number; y: number } }) => {
    const a = await upload(file, "image");
    if (!a) return;
    setAssets((xs) => [a, ...xs]);
    placePicture(a, target);
  }, [upload, placePicture]);

  const openPicker = (elId?: string) => {
    pickTarget.current = elId ? { elId } : null;
    fileRef.current?.click();
  };

  const uploadBrandLogo = useCallback(async (file: File, slot: LogoSlot) => {
    const a = await upload(file, "logo", slot);
    if (!a) return;
    setBrand((b) => ({ ...b, logos: { ...b.logos, [slot]: a.id } })); // every logo box on every page now shows the new file
    toast({ kind: "success", title: "Logo updated everywhere", body: "All pages of all your designs now use this logo." });
  }, [upload, toast]);

  const addPdfPages = useCallback(async (file: File) => {
    setBusy("Reading your PDF…");
    setError(null);
    try {
      const info = await inspectPdfFile(file).catch(() => null);
      if (!info) { setError("That PDF could not be opened. If it is password-protected, remove the password first."); return; }
      if (docRef.current.pages.length + info.pages.length > props.limits.max_pages) { setError(`Your plan allows ${props.limits.max_pages} pages per design. This would make ${docRef.current.pages.length + info.pages.length}.`); return; }
      if (info.pages.length > props.limits.max_pdf_pages) { setError(`Your plan opens PDFs up to ${props.limits.max_pdf_pages} pages.`); return; }
      const a = await upload(file, "pdf");
      if (!a) return;
      const newPages: Page[] = info.pages.map((s, i) => ({ ...newPage(s.w, s.h), pdf: { asset: a.id, page: i + 1 } }));
      let d = docRef.current;
      const at = pi + 1;
      newPages.forEach((p, i) => (d = insertPage(d, at + i, p)));
      apply(d);
      setPageIdx(at);
      setSel([]);
      toast({ kind: "success", title: `${newPages.length} page${newPages.length === 1 ? "" : "s"} added`, body: "Each PDF page is now a background. Add logos and text on top." });
    } finally {
      setBusy(null);
    }
  }, [apply, pi, props.limits.max_pages, props.limits.max_pdf_pages, toast, upload]);

  // ---------- saving ----------
  const saving = useRef(false);
  const again = useRef(false);
  const thumbFor = useRef<string>("");
  const doSave = useCallback(async (withThumb = false) => {
    if (saving.current) { again.current = true; return; }
    saving.current = true;
    setSave("saving");
    try {
      const d = docRef.current;
      let thumb: string | undefined;
      const first = d.pages[0]!;
      const sig = `${first.id}:${JSON.stringify(first)}:${JSON.stringify(brand.logos)}`;
      if ((withThumb || thumbFor.current !== sig) && props.kind === "template") {
        try { thumb = await pageThumb(first, brand, 260); thumbFor.current = sig; } catch { /* the list shows an icon instead */ }
      }
      const r = await fetch(props.saveUrl, { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ title, doc: d, thumb }) });
      const j = (await r.json().catch(() => null)) as { ok: boolean; error?: string } | null;
      if (!r.ok || !j?.ok) { setSave("error"); setError(j?.error ?? "Could not save — your work stays on this screen. Trying again soon."); }
      else if (docRef.current === d || !again.current) setSave(docRef.current === d ? "saved" : "dirty");
    } catch {
      setSave("error");
    } finally {
      saving.current = false;
      if (again.current) { again.current = false; void doSave(); }
    }
  }, [brand, props.kind, props.saveUrl, title]);
  const saveRef = useRef(doSave);
  saveRef.current = doSave;
  useEffect(() => {
    if (save !== "dirty") return;
    const t = setTimeout(() => void saveRef.current(), 1100);
    return () => clearTimeout(t);
  }, [save, doc, title]);
  useEffect(() => { setSave((s) => (s === "saved" ? s : s)); }, []);
  const firstTitle = useRef(true);
  useEffect(() => { if (firstTitle.current) { firstTitle.current = false; return; } setSave("dirty"); }, [title]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (save === "dirty" || save === "saving") { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  // ---------- gestures ----------
  const g = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; z0: number } | null>(null);
  const spaceDown = useRef(false);

  const toPage = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    const s = r.width / page.w;
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s, s };
  };
  const th = () => 7 / zoomRef.current;

  const otherBoxes = (excl: string[]) => page.els.filter((e) => !e.hidden && !excl.includes(e.id)).map((e) => aabb(e));

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (editing) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { svgRef.current!.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d0: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1, z0: zoomRef.current };
      if (g.current?.k === "move" || g.current?.k === "resize" || g.current?.k === "rotate") { docRef.current = g.current.base; setDocState(g.current.base); }
      g.current = null;
      setGuides(NO_GUIDES);
      return;
    }
    const p = toPage(e);
    const target = e.target as Element;
    const handle = target.closest("[data-handle]")?.getAttribute("data-handle") as Handle | null;
    const isRot = !!target.closest("[data-rot]");
    const elId = target.closest("[data-el]")?.getAttribute("data-el") ?? null;
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    setChooser(null);

    if (e.button === 1 || spaceDown.current || tool === "hand") {
      const sc = scrollRef.current!;
      g.current = { k: "pan", sx: e.clientX, sy: e.clientY, left: sc.scrollLeft, top: sc.scrollTop, moved: false, tap: false };
      return;
    }
    if (tool === "box") {
      g.current = { k: "draw", start: { x: p.x, y: p.y }, cur: { x: p.x, y: p.y }, tool: "box" };
      return;
    }
    const only = selEls.length === 1 ? selEls[0]! : null;
    if (handle && only && !only.locked) {
      g.current = { k: "resize", base: docRef.current, id: only.id, handle, startEl: only, keep: only.type === "image" || only.type === "logo" };
      return;
    }
    if (isRot && only && !only.locked) {
      g.current = { k: "rotate", base: docRef.current, id: only.id, a0: angleTo(only, p), rot0: only.rot };
      return;
    }
    if (elId) {
      const el = page.els.find((x) => x.id === elId);
      if (!el) return;
      let ids = sel;
      if (additive) ids = sel.includes(elId) ? sel.filter((i) => i !== elId) : [...sel, elId];
      else if (!sel.includes(elId)) ids = [elId];
      setSel(ids);
      const movable = page.els.filter((x) => ids.includes(x.id) && !x.locked);
      if (!movable.length || additive) return;
      const bx = unionBox(movable.map((m) => aabb(m)))!;
      g.current = { k: "move", base: docRef.current, ids: movable.map((m) => m.id), start: { x: p.x, y: p.y }, sx: e.clientX, sy: e.clientY, boxes: Object.fromEntries(movable.map((m) => [m.id, { x: m.x, y: m.y }])), union: bx, moved: false };
      return;
    }
    // empty space
    if (e.pointerType === "touch" || e.pointerType === "pen") {
      const sc = scrollRef.current!;
      g.current = { k: "pan", sx: e.clientX, sy: e.clientY, left: sc.scrollLeft, top: sc.scrollTop, moved: false, tap: true };
      return;
    }
    g.current = { k: "marquee", start: { x: p.x, y: p.y }, cur: { x: p.x, y: p.y }, additive, before: additive ? sel : [] };
    if (!additive) setSel([]);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1;
      const sc = scrollRef.current!;
      const r = sc.getBoundingClientRect();
      setZoomTo(pinch.current.z0 * (d / pinch.current.d0), { x: (a!.x + b!.x) / 2 - r.left, y: (a!.y + b!.y) / 2 - r.top });
      return;
    }
    const gs = g.current;
    if (!gs) return;
    const p = toPage(e);
    if (gs.k === "pan") {
      const dx = e.clientX - gs.sx;
      const dy = e.clientY - gs.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) gs.moved = true;
      const sc = scrollRef.current!;
      sc.scrollLeft = gs.left - dx;
      sc.scrollTop = gs.top - dy;
      return;
    }
    if (gs.k === "marquee" || gs.k === "draw") {
      gs.cur = { x: p.x, y: p.y };
      const b = { x: Math.min(gs.start.x, p.x), y: Math.min(gs.start.y, p.y), w: Math.abs(p.x - gs.start.x), h: Math.abs(p.y - gs.start.y) };
      setPreview({ ...b, kind: gs.k });
      if (gs.k === "marquee") {
        const hit = page.els.filter((el) => !el.hidden && !el.locked && boxesIntersect(aabb(el), b)).map((el) => el.id);
        setSel([...new Set([...gs.before, ...hit])]);
      }
      return;
    }
    if (gs.k === "move") {
      let dx = p.x - gs.start.x;
      let dy = p.y - gs.start.y;
      if (!gs.moved) {
        if (Math.hypot(e.clientX - gs.sx, e.clientY - gs.sy) < 3) return;
        gs.moved = true;
      }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      let g2 = NO_GUIDES;
      if (snapOn && !e.altKey) {
        const mv = { x: gs.union.x + dx, y: gs.union.y + dy, w: gs.union.w, h: gs.union.h };
        const s = snapMove(mv, otherBoxes(gs.ids), page, th());
        dx += s.dx; dy += s.dy; g2 = s.guides;
      }
      setGuides(g2);
      let d = gs.base;
      d = patchEls(d, pi, gs.ids, (el) => ({ x: round2(gs.boxes[el.id]!.x + dx), y: round2(gs.boxes[el.id]!.y + dy) }));
      apply(d, { push: false });
      return;
    }
    if (gs.k === "resize") {
      const el = gs.startEl;
      const keep = gs.keep ? !e.shiftKey : e.shiftKey;
      let b = resizeBox(el, gs.handle, { x: p.x, y: p.y }, { keepAspect: keep && !el.rot ? true : keep, min: 6, fromCenter: e.altKey });
      let g2 = NO_GUIDES;
      if (snapOn && !el.rot && !keep && !e.altKey) {
        const s = snapResize(b, gs.handle, otherBoxes([el.id]), page, th());
        b = s.box; g2 = s.guides;
      }
      setGuides(g2);
      apply(patchEls(gs.base, pi, [el.id], { x: round2(b.x), y: round2(b.y), w: round2(b.w), h: round2(b.h) }), { push: false });
      setHud(`${Math.round(b.w)} × ${Math.round(b.h)}`);
      return;
    }
    if (gs.k === "rotate") {
      const el = page.els.find((x) => x.id === gs.id);
      if (!el) return;
      let r = normAngle(gs.rot0 + (angleTo(el, p) - gs.a0));
      const snap = Math.round(r / 15) * 15;
      if (e.shiftKey || Math.abs(r - snap) < 4) r = snap;
      apply(patchEls(gs.base, pi, [gs.id], { rot: round2(r) }), { push: false });
      setHud(`${Math.round(r)}°`);
    }
  };

  const endGesture = (e: React.PointerEvent<SVGSVGElement>, cancel = false) => {
    pointers.current.delete(e.pointerId);
    try { svgRef.current?.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pinch.current) { if (pointers.current.size < 2) pinch.current = null; return; }
    const gs = g.current;
    g.current = null;
    setGuides(NO_GUIDES);
    setHud(null);
    setPreview(null);
    if (!gs) return;
    if (gs.k === "pan") {
      if (gs.tap && !gs.moved && !cancel) setSel([]);
      return;
    }
    if (gs.k === "move" || gs.k === "resize" || gs.k === "rotate") {
      if (docRef.current !== gs.base) {
        if (cancel) { docRef.current = gs.base; setDocState(gs.base); return; }
        past.current.push(gs.base);
        if (past.current.length > MAX_HISTORY) past.current.shift();
        future.current = [];
        coalesce.current = null;
        bump((n) => n + 1);
      }
      return;
    }
    if (gs.k === "draw" && !cancel) {
      const dx = Math.abs(gs.cur.x - gs.start.x);
      const dy = Math.abs(gs.cur.y - gs.start.y);
      const tiny = dx < 8 && dy < 8;
      const box = tiny
        ? { x: round2(gs.start.x - 90), y: round2(gs.start.y - 50), w: 180, h: 100 }
        : { x: round2(Math.min(gs.start.x, gs.cur.x)), y: round2(Math.min(gs.start.y, gs.cur.y)), w: round2(dx), h: round2(dy) };
      setChooser({ box });
      setTool("select");
    }
  };

  // wheel zoom (ctrl / pinch on trackpads)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setZoomTo(zoomRef.current * (e.deltaY < 0 ? 1.1 : 0.9), { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setZoomTo, mounted]);

  // ---------- commands ----------
  const clip = useRef<El[]>([]);
  const pasteN = useRef(0);
  const duplicate = useCallback(() => {
    const cur = docRef.current.pages[pi]!.els.filter((e) => sel.includes(e.id));
    if (!cur.length) return;
    const copies = cloneEls(cur);
    let d = docRef.current;
    copies.forEach((c) => (d = addEl(d, pi, c)));
    apply(d);
    setSel(copies.map((c) => c.id));
  }, [apply, pi, sel]);
  const remove = useCallback(() => {
    if (!sel.length) return;
    apply(removeEls(docRef.current, pi, sel));
    setSel([]);
  }, [apply, pi, sel]);
  const nudge = useCallback((dx: number, dy: number) => {
    apply(patchEls(docRef.current, pi, sel, (e) => (e.locked ? {} : { x: round2(e.x + dx), y: round2(e.y + dy) })), { key: `nudge:${sel.join(",")}` });
  }, [apply, pi, sel]);

  const stateRef = useRef({ duplicate, remove, nudge, undo, redo, sel, editing, selEls, tool });
  stateRef.current = { duplicate, remove, nudge, undo, redo, sel, editing, selEls, tool };
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
    const down = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (document.querySelector('[data-testid="present"]')) return; // slideshow owns the keyboard
      if (e.key === " " && !typing(e.target)) { spaceDown.current = true; e.preventDefault(); return; }
      if (typing(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? s.redo() : s.undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); s.redo(); return; }
      if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); s.duplicate(); return; }
      if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); setSel(docRef.current.pages[pi]!.els.filter((x) => !x.hidden && !x.locked).map((x) => x.id)); return; }
      if (mod && e.key.toLowerCase() === "c") { clip.current = s.selEls; pasteN.current = 0; return; }
      if (mod && e.key.toLowerCase() === "v" && clip.current.length) {
        e.preventDefault();
        pasteN.current++;
        const copies = cloneEls(clip.current, 14 * pasteN.current, 14 * pasteN.current);
        let d = docRef.current;
        copies.forEach((c) => (d = addEl(d, pi, c)));
        apply(d);
        setSel(copies.map((c) => c.id));
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") { if (s.sel.length) { e.preventDefault(); s.remove(); } return; }
      if (e.key === "Escape") { setTool("select"); setChooser(null); setSel([]); return; }
      if (e.key === "Enter" && s.selEls.length === 1 && s.selEls[0]!.type === "text") { e.preventDefault(); setEditing(s.selEls[0]!.id); return; }
      const step = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowLeft") { e.preventDefault(); s.nudge(-step, 0); }
      else if (e.key === "ArrowRight") { e.preventDefault(); s.nudge(step, 0); }
      else if (e.key === "ArrowUp") { e.preventDefault(); s.nudge(0, -step); }
      else if (e.key === "ArrowDown") { e.preventDefault(); s.nudge(0, step); }
    };
    const up = (e: KeyboardEvent) => { if (e.key === " ") spaceDown.current = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [apply, pi]);

  // paste a picture from the clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (!(e.target instanceof HTMLElement) || e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (f) { e.preventDefault(); void addPicture(f); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addPicture]);

  // ---------- export ----------
  const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  const slug = (title || "design").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";
  const logUse = (kind: "pdf" | "png", pages: number, bytes: number) => {
    if (props.kind !== "template") return;
    void fetch("/api/pdfdesigner/exports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templateId: props.id, kind, pages, bytes }) }).catch(() => {});
  };
  const exportNow = async () => {
    setError(null);
    setBusy("Building your PDF…");
    try {
      const bytes = await exportPdf(docRef.current, { brand, title, onProgress: (d, t) => setBusy(`Building your PDF… page ${d} of ${t}`) });
      download(new Blob([bytes as BlobPart], { type: "application/pdf" }), `${slug}.pdf`);
      logUse("pdf", docRef.current.pages.length, bytes.length);
      toast({ kind: "success", title: "PDF ready", body: `${docRef.current.pages.length} page${docRef.current.pages.length === 1 ? "" : "s"} downloaded.` });
    } catch (e) {
      console.error(e);
      setError("The PDF could not be built. If a picture or background looks broken, remove it and try again.");
    } finally {
      setBusy(null);
    }
  };
  const exportPng = async () => {
    setBusy("Making the picture…");
    try {
      const c = await renderPageCanvas(page, brand, { scale: Math.min(3, 2400 / Math.max(page.w, page.h)) });
      download(await canvasToPngBlob(c), `${slug}-page-${pi + 1}.png`);
      logUse("png", 1, 0);
    } catch {
      setError("The picture could not be made.");
    } finally {
      setBusy(null);
    }
  };

  const goBack = async () => {
    if (save !== "saved") await doSave(true);
  };

  // ---------- derived ----------
  const only = selEls.length === 1 ? selEls[0]! : null;
  const showHandles = !!only && !only.locked && !editing;
  const hs = (coarse ? 13 : 8) / zoom;
  const swatches = useMemo(() => [...new Set([brand.color, brand.color2, ...SWATCH_BASE])].filter(Boolean), [brand.color, brand.color2]);
  const tokens = useMemo(() => docTokens(doc), [doc]);
  const editingEl = editing ? page.els.find((e) => e.id === editing && e.type === "text") as TextEl | undefined : undefined;
  const wPx = page.w * zoom;
  const hPx = page.h * zoom;

  // ---------- drop files on the canvas ----------
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) { void addPdfPages(f); return; }
    const p = svgRef.current ? toPage(e) : undefined;
    void addPicture(f, p ? { at: { x: p.x, y: p.y } } : undefined);
  };

  const inspector = (
    <Inspector
      doc={doc}
      page={page}
      pageIdx={pi}
      sel={selEls}
      brand={brand}
      assets={assets}
      fonts={props.fonts}
      swatches={swatches}
      limits={props.limits}
      brandHref={props.brandHref}
      patch={patchSel}
      applyDoc={apply}
      duplicate={duplicate}
      remove={remove}
      pickPicture={(elId) => openPicker(elId)}
      choosePicture={(a, elId) => placePicture(a, { elId })}
      replaceLogo={(slot) => { logoSlotRef.current = slot; logoRef.current?.click(); }}
      removeAsset={async (id) => {
        const r = await fetch(`/api/pdfdesigner/assets/${id}`, { method: "DELETE" });
        if (r.ok) setAssets((xs) => xs.filter((a) => a.id !== id));
      }}
      uploading={uploading}
      tokens={tokens}
      setPage={(fn) => apply(mapPage(docRef.current, pi, fn))}
      onEditText={(id) => setEditing(id)}
      onSelect={setSel}
    />
  );

  const pagesPanel = (
    <PagesPanel
      doc={doc}
      brand={brand}
      current={pi}
      onSelect={(i) => { setPageIdx(i); setSel([]); setEditing(null); }}
      onAdd={() => {
        if (doc.pages.length >= props.limits.max_pages) { setError(`Your plan allows ${props.limits.max_pages} pages per design.`); return; }
        apply(insertPage(docRef.current, pi + 1, newPage(page.w, page.h)));
        setPageIdx(pi + 1);
        setSel([]);
      }}
      onDuplicate={(i) => {
        if (doc.pages.length >= props.limits.max_pages) { setError(`Your plan allows ${props.limits.max_pages} pages per design.`); return; }
        apply(duplicatePage(docRef.current, i));
        setPageIdx(i + 1);
        setSel([]);
      }}
      onDelete={(i) => {
        if (doc.pages.length <= 1) return;
        apply(removePage(docRef.current, i));
        setPageIdx(Math.max(0, Math.min(i, doc.pages.length - 2)));
        setSel([]);
      }}
      onMove={(i, to) => { apply(movePage(docRef.current, i, to)); setPageIdx(to); }}
      onFromPdf={() => pdfRef.current?.click()}
      uploadsEnabled={props.uploadsEnabled}
    />
  );

  if (!mounted) return null;

  const tools: { id: string; label: string; icon: React.ReactNode; active?: boolean; run: () => void }[] = [
    { id: "select", label: "Select", icon: <MousePointer2 className="size-4" />, active: tool === "select", run: () => setTool("select") },
    { id: "box", label: "Draw a box", icon: <SquareDashed className="size-4" />, active: tool === "box", run: () => setTool(tool === "box" ? "select" : "box") },
    { id: "text", label: "Text", icon: <Type className="size-4" />, run: () => addText() },
    ...(props.uploadsEnabled ? [{ id: "image", label: "Picture", icon: <ImageIcon className="size-4" />, run: () => openPicker() }] : []),
    { id: "logo", label: "Logo", icon: <Stamp className="size-4" />, run: () => addLogo() },
    { id: "rect", label: "Box", icon: <Square className="size-4" />, run: () => addShape("rect") },
    { id: "ellipse", label: "Circle", icon: <Circle className="size-4" />, run: () => addShape("ellipse") },
    { id: "line", label: "Line", icon: <Minus className="size-4" />, run: () => addShape("line") },
    { id: "hand", label: "Move page", icon: <Hand className="size-4" />, active: tool === "hand", run: () => setTool(tool === "hand" ? "select" : "hand") },
  ];

  const saveLabel = { saved: "Saved", dirty: "Unsaved changes…", saving: "Saving…", error: "Not saved — retrying" }[save];

  const ui = (
    <div data-testid="pd-editor" className="fixed inset-0 z-[90] flex flex-col bg-[#e9ecf2] text-ink" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      {/* header */}
      <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-line bg-white px-2 sm:gap-2 sm:px-3">
        <Link href={props.backHref} onClick={() => void goBack()} aria-label="Back to my designs" className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-mist">
          <ArrowLeft className="size-5" />
        </Link>
        <input aria-label="Design name" value={title} onChange={(e) => setTitle(e.target.value.slice(0, 160))} className="h-9 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-[14px] font-semibold hover:border-line focus:border-brand focus:bg-white focus:outline-none sm:max-w-[320px] sm:flex-none" />
        <span data-testid="save-status" className={cn("hidden whitespace-nowrap text-[12px] sm:inline", save === "error" ? "text-sale" : "text-muted")}>{saveLabel}</span>
        <div className="ml-auto flex items-center gap-1">
          <IconBtn label="Undo (Ctrl+Z)" onClick={undo} disabled={!past.current.length}><Undo2 className="size-4" /></IconBtn>
          <IconBtn label="Redo (Ctrl+Y)" onClick={redo} disabled={!future.current.length}><Redo2 className="size-4" /></IconBtn>
          <div className="mx-1 hidden items-center gap-1 md:flex">
            <IconBtn label="Zoom out" onClick={() => setZoomTo(zoom / 1.2)}><ZoomOut className="size-4" /></IconBtn>
            <button type="button" aria-label="Fit page" onClick={() => setFit(true)} className="h-9 min-w-[58px] rounded-lg border border-line bg-white px-2 text-[12px] font-semibold tabular-nums hover:border-ink">{Math.round(zoom * 100)}%</button>
            <IconBtn label="Zoom in" onClick={() => setZoomTo(zoom * 1.2)}><ZoomIn className="size-4" /></IconBtn>
          </div>
          <IconBtn label={snapOn ? "Snapping on" : "Snapping off"} active={snapOn} onClick={() => setSnapOn((v) => !v)} className="hidden sm:inline-flex"><Ruler className="size-4" /></IconBtn>
          <IconBtn label="Present (slides)" onClick={() => setPresent(true)} className="hidden sm:inline-flex"><Presentation className="size-4" /></IconBtn>
          {props.kind === "template" && <Btn onClick={() => setFillOpen(true)} className="hidden md:inline-flex"><FileStack className="size-4" /> Make copies</Btn>}
          <details className="relative">
            <summary aria-label="More actions" className="flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[13px] font-semibold hover:border-ink [&::-webkit-details-marker]:hidden"><Settings2 className="size-4" /><span className="hidden sm:inline">More</span></summary>
            <div className="absolute right-0 top-11 z-30 w-56 overflow-hidden rounded-xl border border-line bg-white p-1 shadow-lift" onClick={(e) => (e.currentTarget.parentElement as HTMLDetailsElement).removeAttribute("open")}>
              <MenuBtn onClick={() => setPresent(true)}><Presentation className="size-4" /> Present as slides</MenuBtn>
              {props.kind === "template" && <MenuBtn onClick={() => setFillOpen(true)}><FileStack className="size-4" /> Make copies for…</MenuBtn>}
              <MenuBtn onClick={() => void exportPng()}><ImageIcon className="size-4" /> Download this page (PNG)</MenuBtn>
              <MenuBtn onClick={() => setSnapOn((v) => !v)}><Ruler className="size-4" /> Snapping {snapOn ? "on" : "off"}</MenuBtn>
              <MenuBtn onClick={() => setFit(true)}><Maximize className="size-4" /> Fit page to screen</MenuBtn>
            </div>
          </details>
          <button type="button" data-testid="export-pdf" onClick={() => void exportNow()} disabled={!!busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3 text-[13px] font-semibold text-white hover:bg-brand-600 disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}<span className="hidden xs:inline sm:inline">Download PDF</span>
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" data-testid="pd-error" className="flex items-start gap-2 border-b border-sale/30 bg-sale/5 px-3 py-2 text-[13px] text-sale">
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss" className="shrink-0"><X className="size-4" /></button>
        </div>
      )}
      {busy && <div role="status" className="border-b border-brand/20 bg-brand/5 px-3 py-1.5 text-[12px] font-medium text-brand">{busy}</div>}

      <div className="flex min-h-0 flex-1">
        {/* pages (desktop) */}
        <aside className="hidden w-[148px] shrink-0 overflow-y-auto border-r border-line bg-white lg:block" aria-label="Pages">{pagesPanel}</aside>

        {/* canvas column */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-white px-2 py-1.5" role="toolbar" aria-label="Tools">
            {tools.map((t) => (
              <button
                key={t.id}
                type="button"
                data-tool={t.id}
                aria-label={t.label}
                aria-pressed={t.active}
                title={t.label}
                onClick={t.run}
                className={cn("flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-semibold transition-colors", t.active ? "border-brand bg-brand/10 text-brand" : "border-transparent hover:bg-mist")}
              >
                {t.icon}
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            ))}
            {uploading && <span className="ml-2 flex items-center gap-1 text-[12px] text-muted"><Loader2 className="size-3.5 animate-spin" /> Uploading…</span>}
          </div>

          <div ref={scrollRef} data-testid="canvas-scroll" className="relative min-h-0 flex-1 overflow-auto" style={{ touchAction: "none" }}>
            <div className="flex min-h-full min-w-full items-center justify-center" style={{ padding: coarse ? 10 : 24 }}>
              <div ref={wrapRef} className="relative shrink-0 shadow-[0_8px_40px_-12px_rgba(5,7,13,0.35)]" style={{ width: wPx, height: hPx }}>
                <svg
                  ref={svgRef}
                  data-testid="pd-canvas"
                  data-zoom={zoom}
                  data-page-w={page.w}
                  data-page-h={page.h}
                  viewBox={`0 0 ${page.w} ${page.h}`}
                  width={wPx}
                  height={hPx}
                  className="block select-none bg-white"
                  style={{ touchAction: "none", cursor: tool === "box" ? "crosshair" : tool === "hand" ? "grab" : "default" }}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={(e) => endGesture(e)}
                  onPointerCancel={(e) => endGesture(e, true)}
                  onDoubleClick={(e) => {
                    const id = (e.target as Element).closest("[data-el]")?.getAttribute("data-el");
                    const el = id ? page.els.find((x) => x.id === id) : null;
                    if (el?.type === "text" && !el.locked) { setSel([el.id]); setEditing(el.id); }
                    else if (el?.type === "image" && !el.asset) openPicker(el.id);
                  }}
                  onClick={(e) => {
                    const id = (e.target as Element).closest("[data-el]")?.getAttribute("data-el");
                    const el = id ? page.els.find((x) => x.id === id) : null;
                    if (el && el.type === "image" && !el.asset && !g.current && sel.length === 1 && props.uploadsEnabled) openPicker(el.id);
                  }}
                >
                  <PageContent page={page} brand={brand} editing hideTextOf={editing} px={wPx} />

                  {/* overlays */}
                  <g pointerEvents="none">
                    {guides.x.map((x, i) => <line key={`gx${i}`} x1={x} x2={x} y1={0} y2={page.h} stroke="#ff2d95" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
                    {guides.y.map((y, i) => <line key={`gy${i}`} y1={y} y2={y} x1={0} x2={page.w} stroke="#ff2d95" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
                    {selEls.map((el) => (
                      <rect key={el.id} data-sel={el.id} x={0} y={0} width={el.w} height={el.h} transform={`translate(${el.x + el.w / 2} ${el.y + el.h / 2}) rotate(${el.rot}) translate(${-el.w / 2} ${-el.h / 2})`} fill="none" stroke={el.locked ? "#64748b" : "#1463ff"} strokeWidth={1.5} strokeDasharray={selEls.length > 1 ? "5 3" : undefined} vectorEffect="non-scaling-stroke" />
                    ))}
                    {preview && <rect x={preview.x} y={preview.y} width={preview.w} height={preview.h} fill={preview.kind === "draw" ? "rgba(20,99,255,0.10)" : "rgba(20,99,255,0.08)"} stroke="#1463ff" strokeWidth={1.25} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />}
                  </g>
                  {showHandles && only && (
                    <g transform={`translate(${only.x + only.w / 2} ${only.y + only.h / 2}) rotate(${only.rot})`}>
                      {(only.type === "line" ? (["w", "e"] as Handle[]) : HANDLES).filter((h) => {
                        // Small boxes: edge handles would cover the box itself and steal the drag — keep corners only.
                        if (only.type === "line") return true;
                        const bigPx = (coarse ? hs * 1.6 : hs) * zoom;
                        if (h === "n" || h === "s") return only.h * zoom >= bigPx * 2.4;
                        if (h === "e" || h === "w") return only.w * zoom >= bigPx * 2.4;
                        return true;
                      }).map((h) => {
                        const pos = handlePos(only, h);
                        const isCorner = h.length === 2;
                        const big = Math.min(coarse ? hs * 1.6 : hs, isCorner && only.type !== "line" ? Math.min(only.w, only.h) * 0.32 : Infinity);
                        return (
                          <g key={h} data-handle={h} style={{ cursor: handleCursor(h, only.rot) }}>
                            <rect x={pos.x - big} y={pos.y - big} width={big * 2} height={big * 2} fill="transparent" />
                            <rect x={pos.x - hs / 2} y={pos.y - hs / 2} width={hs} height={hs} rx={hs * 0.2} fill="#fff" stroke="#1463ff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                          </g>
                        );
                      })}
                      <g data-rot="1" style={{ cursor: "grab" }}>
                        <line x1={0} y1={-only.h / 2} x2={0} y2={-only.h / 2 - 26 / zoom} stroke="#1463ff" strokeWidth={1.25} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                        <circle cx={0} cy={-only.h / 2 - 26 / zoom} r={(coarse ? 15 : 10) / zoom} fill="transparent" />
                        <circle cx={0} cy={-only.h / 2 - 26 / zoom} r={hs * 0.62} fill="#fff" stroke="#1463ff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                      </g>
                    </g>
                  )}
                  {hud && only && (
                    <g pointerEvents="none" transform={`translate(${centerOf(only).x} ${only.y + only.h + 18 / zoom})`}>
                      <rect x={-34 / zoom} y={-10 / zoom} width={68 / zoom} height={20 / zoom} rx={6 / zoom} fill="#05070d" />
                      <text textAnchor="middle" y={4 / zoom} fontSize={11 / zoom} fill="#fff" fontFamily="Inter, sans-serif">{hud}</text>
                    </g>
                  )}
                </svg>

                {/* in-place text editing */}
                {editingEl && (
                  <TextOverlay
                    el={editingEl}
                    zoom={zoom}
                    onChange={(text) => apply(patchEls(docRef.current, pi, [editingEl.id], { text } as Partial<El>), { key: `text:${editingEl.id}` })}
                    onDone={() => setEditing(null)}
                  />
                )}

                {/* what is this box? */}
                {chooser && (
                  <div className="absolute z-20 w-[200px] overflow-hidden rounded-xl border border-line bg-white p-1 shadow-lift" style={{ left: clamp(chooser.box.x * zoom, 4, Math.max(4, wPx - 208)), top: clamp((chooser.box.y + chooser.box.h) * zoom + 8, 4, Math.max(4, hPx - 190)) }} data-testid="box-chooser">
                    <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-faint">What goes in this box?</p>
                    <MenuBtn onClick={() => { addText(chooser.box); setChooser(null); }}><Type className="size-4" /> Text</MenuBtn>
                    <MenuBtn onClick={() => {
                      const el = newImage("image", chooser.box.x, chooser.box.y, chooser.box.w, chooser.box.h);
                      place(el);
                      setChooser(null);
                      if (props.uploadsEnabled) openPicker(el.id);
                    }}><ImageIcon className="size-4" /> Picture</MenuBtn>
                    <MenuBtn onClick={() => { addLogo(chooser.box); setChooser(null); }}><Stamp className="size-4" /> Logo placeholder</MenuBtn>
                    <MenuBtn onClick={() => { addShape("rect", chooser.box); setChooser(null); }}><Square className="size-4" /> Shape</MenuBtn>
                    <button type="button" onClick={() => setChooser(null)} className="mt-0.5 w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] text-muted hover:bg-mist">Cancel</button>
                  </div>
                )}
              </div>
            </div>
            {tool === "box" && <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center"><span className="rounded-full bg-ink px-3 py-1 text-[12px] font-medium text-white shadow-lift">Drag on the page to draw a box</span></div>}
          </div>
        </main>

        {/* inspector (desktop) */}
        <aside className="hidden w-[320px] shrink-0 flex-col border-l border-line bg-white lg:flex" aria-label="Properties">
          <div role="tablist" className="flex shrink-0 border-b border-line">
            {([["design", "Design", <Wand2 key="d" className="size-3.5" />], ["layers", "Layers", <Layers key="l" className="size-3.5" />], ["pages", "Pages", <FileStack key="p" className="size-3.5" />]] as const).map(([k, label, icon]) => (
              <button key={k} role="tab" aria-selected={panelTab === k} type="button" onClick={() => setPanelTab(k)} className={cn("flex flex-1 items-center justify-center gap-1.5 py-2.5 text-[12.5px] font-semibold", panelTab === k ? "border-b-2 border-brand text-brand" : "text-muted hover:text-ink")}>{icon}{label}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {panelTab === "design" && inspector}
            {panelTab === "layers" && <LayersPanel page={page} sel={sel} setSel={setSel} patch={(ids, p) => apply(patchEls(docRef.current, pi, ids, p))} order={(id, how) => apply(reorder(docRef.current, pi, [id], how))} />}
            {panelTab === "pages" && pagesPanel}
          </div>
        </aside>
      </div>

      {/* phone: bottom sheet + bar */}
      <div className="shrink-0 border-t border-line bg-white lg:hidden">
        {sheet !== "none" && (
          <div className="max-h-[46vh] min-h-[200px] overflow-y-auto border-b border-line" data-testid="phone-sheet">
            {sheet === "edit" && inspector}
            {sheet === "pages" && pagesPanel}
            {sheet === "layers" && <LayersPanel page={page} sel={sel} setSel={setSel} patch={(ids, p) => apply(patchEls(docRef.current, pi, ids, p))} order={(id, how) => apply(reorder(docRef.current, pi, [id], how))} />}
          </div>
        )}
        <div className="flex items-center justify-around gap-1 px-1 py-1 pb-safe">
          {([["edit", "Edit", <Wand2 key="e" className="size-4" />], ["pages", `Pages ${pi + 1}/${doc.pages.length}`, <FileStack key="p" className="size-4" />], ["layers", "Layers", <Layers key="l" className="size-4" />]] as const).map(([k, label, icon]) => (
            <button key={k} type="button" aria-pressed={sheet === k} onClick={() => setSheet(sheet === k ? "none" : k)} className={cn("flex h-11 min-w-[72px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold", sheet === k ? "bg-brand/10 text-brand" : "text-muted")}>{icon}{label}</button>
          ))}
          <button type="button" aria-label="Zoom out" onClick={() => setZoomTo(zoom / 1.25)} className="flex h-11 w-11 items-center justify-center rounded-lg text-muted"><ZoomOut className="size-4" /></button>
          <button type="button" aria-label="Zoom in" onClick={() => setZoomTo(zoom * 1.25)} className="flex h-11 w-11 items-center justify-center rounded-lg text-muted"><ZoomIn className="size-4" /></button>
          <button type="button" aria-label="Fit page" onClick={() => setFit(true)} className="flex h-11 w-11 items-center justify-center rounded-lg text-muted"><Maximize className="size-4" /></button>
        </div>
      </div>

      {/* hidden inputs */}
      <input ref={fileRef} data-testid="file-picture" type="file" hidden accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif,.png,.jpg,.jpeg,.svg,.webp,.gif" onChange={(e) => { const f = e.target.files?.[0]; const t = pickTarget.current; e.target.value = ""; if (f) void addPicture(f, t ?? undefined); pickTarget.current = null; }} />
      <input ref={logoRef} data-testid="file-logo" type="file" hidden accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif,.png,.jpg,.jpeg,.svg,.webp,.gif" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void uploadBrandLogo(f, logoSlotRef.current); }} />
      <input ref={pdfRef} data-testid="file-pdf" type="file" hidden accept="application/pdf,.pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void addPdfPages(f); }} />

      {present && <Present doc={doc} brand={brand} start={pi} onClose={() => setPresent(false)} />}
      {fillOpen && <FillDialog doc={doc} brand={brand} title={title} templateId={props.id} limits={props.limits} onClose={() => setFillOpen(false)} />}
    </div>
  );
  return createPortal(ui, document.body);
}

function handleCursor(h: Handle, rot: number) {
  const base: Record<Handle, number> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 };
  const a = (((base[h] + rot) % 360) + 360) % 360;
  const k = Math.round(a / 45) % 8;
  return ["ns-resize", "nesw-resize", "ew-resize", "nwse-resize", "ns-resize", "nesw-resize", "ew-resize", "nwse-resize"][k]!;
}

function MenuBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium hover:bg-mist">
      {children}
    </button>
  );
}

function TextOverlay({ el, zoom, onChange, onDone }: { el: TextEl; zoom: number; onChange: (t: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus();
    t.select();
  }, []);
  return (
    <textarea
      ref={ref}
      data-testid="text-overlay"
      aria-label="Edit text"
      value={el.text}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onDone}
      onKeyDown={(e) => {
        if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) { e.preventDefault(); onDone(); }
        e.stopPropagation();
      }}
      spellCheck={false}
      className="absolute resize-none overflow-hidden border-0 bg-white/85 outline-2 outline-brand"
      style={{
        left: el.x * zoom, top: el.y * zoom, width: el.w * zoom, height: el.h * zoom, transform: `rotate(${el.rot}deg)`, transformOrigin: "center",
        fontFamily: cssFamily(el.font), fontSize: el.size * zoom, fontWeight: el.bold ? 700 : 400, fontStyle: el.italic ? "italic" : "normal", lineHeight: el.lineHeight, letterSpacing: el.letterSpacing * zoom,
        color: el.color, textAlign: el.align, padding: el.pad * zoom, textTransform: el.textTransform === "upper" ? "uppercase" : el.textTransform === "lower" ? "lowercase" : el.textTransform === "title" ? "capitalize" : "none",
      }}
    />
  );
}

function LayersPanel({ page, sel, setSel, patch, order }: { page: Page; sel: string[]; setSel: (ids: string[]) => void; patch: (ids: string[], p: Partial<El>) => void; order: (id: string, how: "up" | "down") => void }) {
  const list = [...page.els].reverse();
  if (!list.length) return <p className="p-4 text-[13px] text-muted">Nothing on this page yet. Add text, a picture or a logo from the toolbar.</p>;
  return (
    <ul className="divide-y divide-line" data-testid="layers">
      {list.map((e) => (
        <li key={e.id} className={cn("flex items-center gap-1 px-2 py-1.5", sel.includes(e.id) && "bg-brand/5")}>
          <button type="button" onClick={() => setSel([e.id])} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-[13px]">
            <span className="flex size-6 shrink-0 items-center justify-center rounded bg-mist text-muted">{e.type === "text" ? <Type className="size-3.5" /> : e.type === "image" ? <ImageIcon className="size-3.5" /> : e.type === "logo" ? <Stamp className="size-3.5" /> : <Square className="size-3.5" />}</span>
            <span className="truncate">{e.name || (e.type === "text" ? e.text.replace(/\s+/g, " ").slice(0, 28) || "Text" : e.type === "logo" ? "Logo" : e.type === "image" ? "Picture" : e.type === "ellipse" ? "Circle" : e.type === "line" ? "Line" : "Box")}</span>
          </button>
          <button type="button" aria-label={e.hidden ? "Show" : "Hide"} onClick={() => patch([e.id], { hidden: !e.hidden })} className="px-1.5 text-[11px] font-semibold text-muted hover:text-ink">{e.hidden ? "Show" : "Hide"}</button>
          <button type="button" aria-label={e.locked ? "Unlock" : "Lock"} onClick={() => patch([e.id], { locked: !e.locked })} className="px-1.5 text-[11px] font-semibold text-muted hover:text-ink">{e.locked ? "Unlock" : "Lock"}</button>
          <button type="button" aria-label="Bring forward" onClick={() => order(e.id, "up")} className="px-1 text-muted hover:text-ink">↑</button>
          <button type="button" aria-label="Send back" onClick={() => order(e.id, "down")} className="px-1 text-muted hover:text-ink">↓</button>
        </li>
      ))}
    </ul>
  );
}

export { PageSvg };

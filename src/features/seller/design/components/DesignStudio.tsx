"use client";

import { startTransition, useActionState, useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Download, ImagePlus, Save, Sparkles, Trash2, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { Field, btnClass } from "../../ui/kit";
import { useActionToast } from "../../ui/client";
import { saveDesignAction } from "../actions";

// A small canvas editor: pick a mockup (t-shirt, mug, box, tote, bottle, plain or a product photo),
// add text, logos and badges, drag them into place, then download the PNG or save it to a product.

const S = 1080; // export size (square, marketplace-friendly)

type Mockup = "plain" | "tshirt" | "mug" | "box" | "tote" | "bottle" | "photo";
type Font = "sans" | "serif" | "mono" | "display";
type Base = { id: string; x: number; y: number; scale: number };
type TextLayer = Base & { kind: "text"; text: string; color: string; size: number; font: Font; bold: boolean };
type ImageLayer = Base & { kind: "image"; src: string; w: number; h: number };
type BadgeLayer = Base & { kind: "badge"; text: string; color: string; bg: string };
type Layer = TextLayer | ImageLayer | BadgeLayer;

const FONTS: Record<Font, string> = {
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "'Courier New', Menlo, monospace",
  display: "Impact, 'Arial Black', 'Helvetica Neue', sans-serif",
};
const MOCKUPS: { value: Mockup; label: string }[] = [
  { value: "plain", label: "Poster" },
  { value: "tshirt", label: "T-shirt" },
  { value: "mug", label: "Mug" },
  { value: "box", label: "Box" },
  { value: "tote", label: "Tote bag" },
  { value: "bottle", label: "Bottle" },
  { value: "photo", label: "Product photo" },
];
const BACKGROUNDS = [
  ["#f5f7fa", "#e3e6ed"],
  ["#1463ff", "#0a1f5c"],
  ["#141824", "#31374a"],
  ["#ffe8d6", "#ffb38a"],
  ["#d9f99d", "#4ade80"],
  ["#fde68a", "#f97316"],
  ["#e9d5ff", "#7c3aed"],
  ["#ffffff", "#ffffff"],
];
const PRODUCT_COLOURS = ["#ffffff", "#141824", "#1463ff", "#ef4444", "#f59e0b", "#10b981", "#a78bfa", "#c2b8a3"];
const BADGES = [
  { text: "NEW", bg: "#1463ff", color: "#ffffff" },
  { text: "SALE −20%", bg: "#ef4444", color: "#ffffff" },
  { text: "FREE DELIVERY", bg: "#10b981", color: "#ffffff" },
  { text: "HANDMADE", bg: "#141824", color: "#ffffff" },
  { text: "BESTSELLER", bg: "#f59e0b", color: "#141824" },
  { text: "MADE IN INDIA", bg: "#ffffff", color: "#141824" },
];

/** Where designs sit on each mockup (centre). */
const PRINT_CENTER: Record<Mockup, [number, number]> = {
  plain: [540, 540],
  tshirt: [540, 520],
  mug: [500, 580],
  box: [470, 640],
  tote: [540, 660],
  bottle: [540, 640],
  photo: [540, 540],
};

let uid = 0;
const nid = () => `l${Date.now().toString(36)}${(uid++).toString(36)}`;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `rgb(${c((n >> 16) & 255)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

function drawMockup(ctx: CanvasRenderingContext2D, m: Mockup, colour: string) {
  ctx.save();
  // Soft floor shadow
  if (m !== "plain" && m !== "photo") {
    const g = ctx.createRadialGradient(540, 960, 10, 540, 960, 360);
    g.addColorStop(0, "rgba(0,0,0,.22)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(540, 960, 360, 46, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const body = (path: () => void) => {
    path();
    const lg = ctx.createLinearGradient(240, 0, 840, 0);
    lg.addColorStop(0, shade(colour, -0.08));
    lg.addColorStop(0.45, colour);
    lg.addColorStop(1, shade(colour, -0.14));
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0,0,0,.12)";
    ctx.stroke();
  };
  if (m === "tshirt") {
    body(() => {
      ctx.beginPath();
      ctx.moveTo(430, 190);
      ctx.quadraticCurveTo(540, 290, 650, 190);
      ctx.lineTo(800, 235);
      ctx.lineTo(965, 370);
      ctx.lineTo(880, 480);
      ctx.lineTo(785, 420);
      ctx.lineTo(790, 930);
      ctx.lineTo(290, 930);
      ctx.lineTo(295, 420);
      ctx.lineTo(200, 480);
      ctx.lineTo(115, 370);
      ctx.lineTo(280, 235);
      ctx.closePath();
    });
    ctx.beginPath();
    ctx.moveTo(430, 190);
    ctx.quadraticCurveTo(540, 300, 650, 190);
    ctx.lineWidth = 14;
    ctx.strokeStyle = shade(colour, -0.12);
    ctx.stroke();
  } else if (m === "mug") {
    ctx.lineWidth = 56;
    ctx.strokeStyle = shade(colour, -0.1);
    ctx.beginPath();
    ctx.ellipse(745, 560, 120, 150, 0, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    body(() => roundRect(ctx, 280, 300, 440, 560, 40));
    ctx.fillStyle = shade(colour, -0.2);
    ctx.beginPath();
    ctx.ellipse(500, 310, 220, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (m === "box") {
    ctx.fillStyle = shade(colour, -0.22);
    ctx.beginPath();
    ctx.moveTo(760, 380);
    ctx.lineTo(900, 300);
    ctx.lineTo(900, 790);
    ctx.lineTo(760, 900);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(colour, 0.06);
    ctx.beginPath();
    ctx.moveTo(180, 380);
    ctx.lineTo(320, 300);
    ctx.lineTo(900, 300);
    ctx.lineTo(760, 380);
    ctx.closePath();
    ctx.fill();
    body(() => {
      ctx.beginPath();
      ctx.rect(180, 380, 580, 520);
    });
  } else if (m === "tote") {
    ctx.lineWidth = 26;
    ctx.strokeStyle = shade(colour, -0.15);
    for (const cx of [430, 650]) {
      ctx.beginPath();
      ctx.arc(cx, 400, 90, Math.PI, 0);
      ctx.stroke();
    }
    body(() => {
      ctx.beginPath();
      ctx.moveTo(280, 400);
      ctx.lineTo(800, 400);
      ctx.lineTo(830, 930);
      ctx.lineTo(250, 930);
      ctx.closePath();
    });
  } else if (m === "bottle") {
    ctx.fillStyle = "#141824";
    roundRect(ctx, 480, 130, 120, 90, 18);
    ctx.fill();
    body(() => {
      ctx.beginPath();
      ctx.moveTo(500, 215);
      ctx.lineTo(580, 215);
      ctx.lineTo(585, 300);
      ctx.quadraticCurveTo(700, 330, 700, 430);
      ctx.lineTo(700, 880);
      ctx.quadraticCurveTo(700, 930, 650, 930);
      ctx.lineTo(430, 930);
      ctx.quadraticCurveTo(380, 930, 380, 880);
      ctx.lineTo(380, 430);
      ctx.quadraticCurveTo(380, 330, 495, 300);
      ctx.closePath();
    });
    ctx.fillStyle = "rgba(255,255,255,.18)";
    roundRect(ctx, 405, 420, 36, 420, 18);
    ctx.fill();
  }
  ctx.restore();
}

type Box = { x: number; y: number; w: number; h: number };

function layerBox(ctx: CanvasRenderingContext2D, l: Layer): Box {
  if (l.kind === "text") {
    const size = l.size * l.scale;
    ctx.font = `${l.bold ? 800 : 500} ${size}px ${FONTS[l.font]}`;
    const lines = l.text.split("\n");
    const w = Math.max(...lines.map((s) => ctx.measureText(s).width), 10);
    const h = size * 1.15 * lines.length;
    return { x: l.x - w / 2, y: l.y - h / 2, w, h };
  }
  if (l.kind === "badge") {
    const size = 40 * l.scale;
    ctx.font = `800 ${size}px ${FONTS.sans}`;
    const w = ctx.measureText(l.text).width + size * 1.4;
    const h = size * 1.8;
    return { x: l.x - w / 2, y: l.y - h / 2, w, h };
  }
  const w = l.w * l.scale;
  const h = l.h * l.scale;
  return { x: l.x - w / 2, y: l.y - h / 2, w, h };
}

export function DesignStudio({ products, shop }: { products: { id: number; name: string; image: string }[]; shop: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const [mockup, setMockup] = useState<Mockup>("tshirt");
  const [bg, setBg] = useState<[string, string]>(["#f5f7fa", "#e3e6ed"]);
  const [colour, setColour] = useState("#ffffff");
  const [photo, setPhoto] = useState<string>(products[0]?.image ?? "");
  const [layers, setLayers] = useState<Layer[]>(() => [
    { id: "t1", kind: "text", text: shop || "Your brand", x: 540, y: 500, scale: 1, color: "#141824", size: 72, font: "display", bold: true },
    { id: "t2", kind: "text", text: "Made with love", x: 540, y: 590, scale: 1, color: "#1463ff", size: 34, font: "serif", bold: false },
  ]);
  const [selected, setSelected] = useState<string | null>("t1");
  const [tick, setTick] = useState(0); // re-render when an image finishes loading
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [name, setName] = useState("New design");
  const [productId, setProductId] = useState(0);
  const [main, setMain] = useState(false);
  const [state, save] = useActionState(saveDesignAction, undefined);
  const [saving, setSaving] = useState(false);
  useActionToast(state, () => setSaving(false));
  useEffect(() => {
    if (state?.error) setSaving(false);
  }, [state]);

  const getImage = useCallback((src: string) => {
    let img = images.current.get(src);
    if (!img) {
      img = new Image();
      img.onload = () => setTick((t) => t + 1);
      img.src = src;
      images.current.set(src, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }, []);

  const draw = useCallback(
    (withSelection: boolean) => {
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      ctx.clearRect(0, 0, S, S);
      const g = ctx.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, bg[0]);
      g.addColorStop(1, bg[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      if (mockup === "photo" && photo) {
        const img = getImage(photo);
        if (img) {
          const r = Math.max(S / img.naturalWidth, S / img.naturalHeight);
          const w = img.naturalWidth * r;
          const h = img.naturalHeight * r;
          ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
          const v = ctx.createLinearGradient(0, S * 0.45, 0, S);
          v.addColorStop(0, "rgba(0,0,0,0)");
          v.addColorStop(1, "rgba(0,0,0,.35)");
          ctx.fillStyle = v;
          ctx.fillRect(0, 0, S, S);
        }
      } else drawMockup(ctx, mockup, colour);

      for (const l of layers) {
        ctx.save();
        if (l.kind === "text") {
          const size = l.size * l.scale;
          ctx.font = `${l.bold ? 800 : 500} ${size}px ${FONTS[l.font]}`;
          ctx.fillStyle = l.color;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const lines = l.text.split("\n");
          lines.forEach((s, k) => ctx.fillText(s, l.x, l.y + (k - (lines.length - 1) / 2) * size * 1.15));
        } else if (l.kind === "badge") {
          const b = layerBox(ctx, l);
          ctx.fillStyle = l.bg;
          roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
          ctx.fill();
          ctx.fillStyle = l.color;
          ctx.font = `800 ${40 * l.scale}px ${FONTS.sans}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(l.text, l.x, l.y + 2);
        } else {
          const img = getImage(l.src);
          const b = layerBox(ctx, l);
          if (img) ctx.drawImage(img, b.x, b.y, b.w, b.h);
        }
        if (withSelection && l.id === selected) {
          const b = layerBox(ctx, l);
          ctx.setLineDash([14, 10]);
          ctx.lineWidth = 4;
          ctx.strokeStyle = "#1463ff";
          ctx.strokeRect(b.x - 12, b.y - 12, b.w + 24, b.h + 24);
        }
        ctx.restore();
      }
    },
    [bg, colour, getImage, layers, mockup, photo, selected],
  );

  useEffect(() => draw(true), [draw, tick]);

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * S, y: ((e.clientY - r.top) / r.height) * S };
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const p = toCanvas(e);
    const hit = [...layers].reverse().find((l) => {
      const b = layerBox(ctx, l);
      return p.x >= b.x - 12 && p.x <= b.x + b.w + 12 && p.y >= b.y - 12 && p.y <= b.y + b.h + 12;
    });
    setSelected(hit?.id ?? null);
    if (hit) {
      drag.current = { id: hit.id, dx: p.x - hit.x, dy: p.y - hit.y };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d) return;
    const p = toCanvas(e);
    setLayers((ls) => ls.map((l) => (l.id === d.id ? { ...l, x: Math.round(p.x - d.dx), y: Math.round(p.y - d.dy) } : l)));
  };
  const onUp = () => {
    drag.current = null;
  };

  const sel = layers.find((l) => l.id === selected);
  const update = (patch: Partial<Layer>) => setLayers((ls) => ls.map((l) => (l.id === selected ? ({ ...l, ...patch } as Layer) : l)));
  const [cx, cy] = PRINT_CENTER[mockup];

  const addText = () => {
    const id = nid();
    setLayers((ls) => [...ls, { id, kind: "text", text: "Double-tap to edit", x: cx, y: cy, scale: 1, color: mockup === "photo" ? "#ffffff" : "#141824", size: 56, font: "sans", bold: true }]);
    setSelected(id);
  };
  const addBadge = (b: (typeof BADGES)[number]) => {
    const id = nid();
    setLayers((ls) => [...ls, { id, kind: "badge", text: b.text, bg: b.bg, color: b.color, x: 780, y: 220, scale: 1 }]);
    setSelected(id);
  };
  const addImage = (src: string) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(360 / img.naturalWidth, 360 / img.naturalHeight);
      const id = nid();
      images.current.set(src, img);
      setLayers((ls) => [...ls, { id, kind: "image", src, w: img.naturalWidth * r, h: img.naturalHeight * r, x: cx, y: cy, scale: 1 }]);
      setSelected(id);
    };
    img.src = src;
  };

  const exportBlob = () =>
    new Promise<Blob | null>((resolve) => {
      draw(false);
      canvas.current?.toBlob((b) => {
        draw(true);
        resolve(b);
      }, "image/png");
    });

  const download = async () => {
    const b = await exportBlob();
    if (!b) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `${name.trim().replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "design"}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const saveToLibrary = async () => {
    const b = await exportBlob();
    if (!b) return;
    const fd = new FormData();
    fd.set("name", name);
    fd.set("product_id", String(productId));
    fd.set("main", main ? "1" : "0");
    fd.set("image", new File([b], "design.png", { type: "image/png" }));
    setSaving(true);
    startTransition(() => save(fd));
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[260px_1fr_300px]">
      {/* Left: mockups & backgrounds */}
      <div className="ph-card space-y-5 p-4">
        <div>
          <span className="ph-label">Mockup</span>
          <div className="grid grid-cols-2 gap-1.5">
            {MOCKUPS.map((m) => (
              <button key={m.value} type="button" onClick={() => setMockup(m.value)} className={btnClass(mockup === m.value ? "soft-primary" : "phoenix", "sm", false, "w-full")}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        {mockup === "photo" ? (
          <div>
            <span className="ph-label">Product photo</span>
            {products.length ? (
              <div className="grid grid-cols-4 gap-1.5">
                {products.slice(0, 16).map((p) => (
                  <button key={p.id} type="button" onClick={() => setPhoto(p.image)} title={p.name} className="aspect-square overflow-hidden rounded-lg" style={photo === p.image ? { outline: "3px solid var(--phoenix-primary)", outlineOffset: 1 } : undefined}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt={p.name} className="size-full object-cover" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="ph-muted text-[12.5px]">Add products first — their photos appear here.</p>
            )}
          </div>
        ) : (
          mockup !== "plain" && (
            <div>
              <span className="ph-label">Product colour</span>
              <div className="flex flex-wrap gap-1.5">
                {PRODUCT_COLOURS.map((c) => (
                  <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => setColour(c)} className="size-8 rounded-full border" style={{ background: c, borderColor: "var(--phoenix-border-color)", outline: colour === c ? "3px solid var(--phoenix-primary)" : undefined, outlineOffset: 2 }} />
                ))}
                <input type="color" value={colour} onChange={(e) => setColour(e.target.value)} className="size-8 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label="Custom colour" />
              </div>
            </div>
          )
        )}
        <div>
          <span className="ph-label">Background</span>
          <div className="grid grid-cols-4 gap-1.5">
            {BACKGROUNDS.map((b) => (
              <button
                key={b.join()}
                type="button"
                aria-label="Background"
                onClick={() => setBg(b as [string, string])}
                className="aspect-square rounded-xl border"
                style={{ background: `linear-gradient(135deg, ${b[0]}, ${b[1]})`, borderColor: "var(--phoenix-border-color)", outline: bg[0] === b[0] && bg[1] === b[1] ? "3px solid var(--phoenix-primary)" : undefined, outlineOffset: 2 }}
              />
            ))}
          </div>
        </div>
        <div>
          <span className="ph-label">Add</span>
          <div className="space-y-1.5">
            <button type="button" onClick={addText} className={btnClass("phoenix", "sm", false, "w-full")}>
              <Type className="size-4" /> Text
            </button>
            <label className={cn(btnClass("phoenix", "sm", false, "w-full"), "cursor-pointer")}>
              <ImagePlus className="size-4" /> Logo / image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) addImage(URL.createObjectURL(f));
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>
        <div>
          <span className="ph-label">Badges</span>
          <div className="flex flex-wrap gap-1.5">
            {BADGES.map((b) => (
              <button key={b.text} type="button" onClick={() => addBadge(b)} className="rounded-full px-2.5 py-1 text-[10.5px] font-extrabold shadow-sm transition hover:scale-105" style={{ background: b.bg, color: b.color, border: "1px solid var(--phoenix-border-color)" }}>
                {b.text}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Centre: canvas */}
      <div className="ph-card grid place-items-center p-3 sm:p-5">
        <canvas
          ref={canvas}
          width={S}
          height={S}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onDoubleClick={() => {
            if (sel?.kind === "text") {
              const t = window.prompt("Edit text", sel.text);
              if (t !== null) update({ text: t.slice(0, 120) } as Partial<Layer>);
            }
          }}
          className="aspect-square w-full max-w-[620px] touch-none rounded-2xl shadow-[0_30px_80px_-40px_rgba(20,24,36,.5)]"
          style={{ cursor: drag.current ? "grabbing" : "grab" }}
          aria-label="Design canvas — drag items to move them"
        />
        <p className="ph-muted mt-3 text-center text-[12px]">
          <Sparkles className="ph-primary mr-1 inline size-3.5" />
          Drag anything to move it · double-click text to edit · exports at 1080×1080
        </p>
      </div>

      {/* Right: selected layer + save */}
      <div className="space-y-4">
        <div className="ph-card space-y-3 p-4">
          <p className="ph-strong text-[14px] font-extrabold">{sel ? (sel.kind === "text" ? "Text" : sel.kind === "badge" ? "Badge" : "Image") : "Nothing selected"}</p>
          {!sel && <p className="ph-muted text-[12.5px]">Tap an item on the canvas to edit it.</p>}
          {sel?.kind === "text" && (
            <>
              <Field label="Text">
                <textarea value={sel.text} onChange={(e) => update({ text: e.target.value.slice(0, 120) } as Partial<Layer>)} rows={2} className="ph-input" />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Font">
                  <select value={sel.font} onChange={(e) => update({ font: e.target.value as Font } as Partial<Layer>)} className="ph-input">
                    <option value="display">Display</option>
                    <option value="sans">Clean</option>
                    <option value="serif">Classic</option>
                    <option value="mono">Typewriter</option>
                  </select>
                </Field>
                <Field label="Colour">
                  <input type="color" value={sel.color} onChange={(e) => update({ color: e.target.value } as Partial<Layer>)} className="ph-input p-1" />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={sel.bold} onChange={(e) => update({ bold: e.target.checked } as Partial<Layer>)} /> Bold
              </label>
            </>
          )}
          {sel && (
            <>
              <Field label={`Size · ${Math.round(sel.scale * 100)}%`}>
                <input type="range" min={0.3} max={3} step={0.05} value={sel.scale} onChange={(e) => update({ scale: Number(e.target.value) })} className="w-full accent-[var(--phoenix-primary)]" />
              </Field>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={btnClass("phoenix", "sm")}
                  onClick={() => setLayers((ls) => [...ls.filter((l) => l.id !== sel.id), sel])}
                >
                  <ArrowUp className="size-3.5" /> To front
                </button>
                <button
                  type="button"
                  className={btnClass("soft-danger", "sm")}
                  onClick={() => {
                    setLayers((ls) => ls.filter((l) => l.id !== sel.id));
                    setSelected(null);
                  }}
                >
                  <Trash2 className="size-3.5" /> Remove
                </button>
              </div>
            </>
          )}
        </div>

        <div className="ph-card space-y-3 p-4">
          <Field label="Design name">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={160} className="ph-input" />
          </Field>
          <Field label="Save to product (optional)">
            <select value={productId} onChange={(e) => setProductId(Number(e.target.value))} className="ph-input">
              <option value={0}>Just my library</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          {productId > 0 && (
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={main} onChange={(e) => setMain(e.target.checked)} /> Make it the main photo
            </label>
          )}
          <button type="button" onClick={saveToLibrary} disabled={saving} className={btnClass("primary", "md", false, "w-full")}>
            <Save className="size-4" /> {saving ? "Saving…" : productId ? "Save to product" : "Save design"}
          </button>
          <button type="button" onClick={download} className={btnClass("outline", "md", false, "w-full")}>
            <Download className="size-4" /> Download PNG
          </button>
        </div>
      </div>
    </div>
  );
}

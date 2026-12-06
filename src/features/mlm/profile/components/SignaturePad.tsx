"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

const W = 640;
const H = 240;

/** Signature drawing pad (mouse, touch and pen via pointer events). Strokes are smoothed with quadratic curves between midpoints.
 *  `onChange` gets a transparent PNG of the drawing, or null while the pad is empty. */
export function SignaturePad({ onChange }: { onChange: (png: Blob | null) => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number; mx: number; my: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = cv.current!;
    c.width = W;
    c.height = H;
    const g = c.getContext("2d")!;
    g.lineWidth = 4;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#0B1020";
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pos(e);
    last.current = { ...p, mx: p.x, my: p.y };
    const g = cv.current!.getContext("2d")!;
    g.beginPath();
    g.arc(p.x, p.y, 2, 0, Math.PI * 2); // a tap leaves a dot
    g.fillStyle = "#0B1020";
    g.fill();
  };
  const move = (e: React.PointerEvent) => {
    const l = last.current;
    if (!l) return;
    const p = pos(e);
    const mx = (l.x + p.x) / 2;
    const my = (l.y + p.y) / 2;
    const g = cv.current!.getContext("2d")!;
    g.beginPath();
    g.moveTo(l.mx, l.my);
    g.quadraticCurveTo(l.x, l.y, mx, my);
    g.stroke();
    last.current = { x: p.x, y: p.y, mx, my };
  };
  const up = () => {
    if (!last.current) return;
    last.current = null;
    setEmpty(false);
    cv.current!.toBlob((b) => onChange(b), "image/png");
  };
  const clear = () => {
    cv.current!.getContext("2d")!.clearRect(0, 0, W, H);
    setEmpty(true);
    onChange(null);
  };

  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl border border-dashed border-line bg-mist">
        <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="block h-40 w-full touch-none cursor-crosshair" aria-label="Draw your signature here" />
        {empty && <span className="pointer-events-none absolute inset-0 grid place-items-center text-[14px] text-faint">Sign here</span>}
      </div>
      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={clear} disabled={empty}>
        Clear
      </Button>
    </div>
  );
}

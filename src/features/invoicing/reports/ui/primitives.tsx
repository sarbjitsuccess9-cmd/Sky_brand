"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/** Counts up from 0 (or the last value) to `value` once visible. Respects reduced motion. */
export function CountUp({ value, money = false, className, duration = 0.9 }: { value: number; money?: boolean; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  const last = useRef(0);
  const fmt = (v: number) => (money ? `₹${Math.round(v).toLocaleString("en-IN")}` : Math.round(v).toLocaleString("en-IN"));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce || !inView) {
      if (reduce) el.textContent = fmt(value);
      return;
    }
    const c = animate(last.current, value, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => (el.textContent = fmt(v)) });
    last.current = value;
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, inView, reduce]);
  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {fmt(0)}
    </span>
  );
}

export const inr = (v: number, frac = 0) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: frac, maximumFractionDigits: frac })}`;
export const inrCompact = (v: number) => (Math.abs(v) >= 1e7 ? `₹${(v / 1e7).toFixed(1)}Cr` : Math.abs(v) >= 1e5 ? `₹${(v / 1e5).toFixed(1)}L` : Math.abs(v) >= 1e3 ? `₹${(v / 1e3).toFixed(1)}k` : `₹${Math.round(v)}`);

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-mist-2", className)} />;
}

/** Floating menu anchored to a button, rendered in a portal so table overflow can't clip it. */
export function Popover({ anchor, open, onClose, children, width = 230, align = "right" }: { anchor: HTMLElement | null; open: boolean; onClose: () => void; children: React.ReactNode; width?: number; align?: "left" | "right" }) {
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open || !anchor) return;
    const r = anchor.getBoundingClientRect();
    const h = box.current?.offsetHeight ?? 320;
    const up = r.bottom + h + 12 > window.innerHeight && r.top > h + 12;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, align === "right" ? r.right - width : r.left));
    setPos({ top: up ? r.top - 6 : r.bottom + 6, left, up });
  }, [open, anchor, width, align]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (box.current?.contains(e.target as Node) || anchor?.contains(e.target as Node)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const scroll = () => onClose();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", scroll);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", scroll);
    };
  }, [open, anchor, onClose]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <motion.div
      ref={box}
      initial={{ opacity: 0, scale: 0.96, y: pos?.up ? 6 : -6 }}
      animate={{ opacity: pos ? 1 : 0, scale: 1, y: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed z-[950] rounded-2xl border border-line bg-white p-1.5 shadow-lift"
      style={{ width, top: pos?.up ? undefined : pos?.top, bottom: pos?.up ? window.innerHeight - (pos?.top ?? 0) : undefined, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
    >
      {children}
    </motion.div>,
    document.body,
  );
}

export function MenuItem({ icon, children, onClick, href, tone, disabled }: { icon?: React.ReactNode; children: React.ReactNode; onClick?: () => void; href?: string; tone?: "danger"; disabled?: boolean }) {
  const cls = cn("flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition hover:bg-mist disabled:opacity-40", tone === "danger" ? "text-sale hover:bg-sale/10" : "text-ink");
  const inner = (<>{icon && <span className="grid size-5 shrink-0 place-items-center text-muted [&>svg]:size-4">{icon}</span>}<span className="min-w-0 flex-1 truncate">{children}</span></>);
  if (href) return <a href={href} onClick={onClick} className={cls}>{inner}</a>;
  return <button type="button" onClick={onClick} disabled={disabled} className={cls}>{inner}</button>;
}
export const MenuSep = () => <div className="my-1 h-px bg-line" />;

export const fieldCls = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none transition placeholder:text-faint focus:border-brand focus:ring-2 focus:ring-brand/15";
export const labelCls = "mb-1 block text-[12px] font-semibold text-muted";

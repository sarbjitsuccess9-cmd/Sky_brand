"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/* Small controls for the designer (kept dependency-free so they behave the same in Engine and Seller Hub). */

export const inputCls = "h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[13px] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-mist";

export function Row({ label, children, className }: { label?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {label && <span className="w-[74px] shrink-0 text-[12px] font-medium text-muted">{label}</span>}
      <div className="flex min-w-0 flex-1 items-center gap-1.5">{children}</div>
    </div>
  );
}

export function Section({ title, children, open = true }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-b border-line last:border-0">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-faint [&::-webkit-details-marker]:hidden">
        {title}
        <span className="text-[14px] leading-none transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="space-y-2.5 px-3 pb-3">{children}</div>
    </details>
  );
}

export function NumField({ value, onChange, min, max, step = 1, suffix, label, className }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string; label: string; className?: string }) {
  const [text, setText] = useState(String(Math.round(value * 100) / 100));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(String(Math.round(value * 100) / 100));
  }, [value]);
  const commit = (s: string) => {
    const n = parseFloat(s);
    if (Number.isFinite(n)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n)));
  };
  return (
    <label className={cn("relative block", className)}>
      <input
        aria-label={label}
        type="number"
        inputMode="decimal"
        step={step}
        value={text}
        onFocus={() => (focused.current = true)}
        onBlur={() => { focused.current = false; setText(String(Math.round(value * 100) / 100)); }}
        onChange={(e) => { setText(e.target.value); commit(e.target.value); }}
        className={cn(inputCls, suffix && "pr-7")}
      />
      {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-faint">{suffix}</span>}
    </label>
  );
}

export function Range({ value, onChange, min, max, step = 1, label }: { value: number; onChange: (n: number) => void; min: number; max: number; step?: number; label: string }) {
  return (
    <div className="flex w-full items-center gap-2">
      <input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-6 min-w-0 flex-1 accent-[#1463ff]" />
      <span className="w-9 text-right text-[12px] tabular-nums text-muted">{Math.round(value * 100) / 100}</span>
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; label: React.ReactNode; title?: string; disabled?: boolean }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-lg border border-line bg-white">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          title={o.title}
          aria-label={o.title ?? String(o.v)}
          aria-pressed={value === o.v}
          disabled={o.disabled}
          onClick={() => onChange(o.v)}
          className={cn("flex h-9 min-w-9 items-center justify-center px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-40", value === o.v ? "bg-ink text-white" : "text-ink hover:bg-mist")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function IconBtn({ children, label, onClick, active, disabled, className }: { children: React.ReactNode; label: string; onClick?: () => void; active?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-lg border text-ink transition-colors disabled:opacity-35", active ? "border-brand bg-brand/10 text-brand" : "border-line bg-white hover:border-ink", className)}
    >
      {children}
    </button>
  );
}

export function ColorField({ value, onChange, label, swatches = [], allowNone }: { value: string | null; onChange: (c: string | null) => void; label: string; swatches?: string[]; allowNone?: boolean }) {
  const hex = value ?? "#ffffff";
  const [text, setText] = useState(value ?? "");
  useEffect(() => setText(value ?? ""), [value]);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <input aria-label={`${label} colour`} type="color" value={hex} onChange={(e) => onChange(e.target.value)} className="size-9 shrink-0 cursor-pointer rounded-lg border border-line bg-white p-0.5" />
        <input
          aria-label={`${label} hex`}
          value={text}
          placeholder={allowNone ? "none" : "#000000"}
          onChange={(e) => {
            setText(e.target.value);
            if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onChange(e.target.value.toLowerCase());
            else if (allowNone && e.target.value === "") onChange(null);
          }}
          className={cn(inputCls, "font-mono")}
        />
        {allowNone && (
          <button type="button" onClick={() => onChange(null)} className="h-9 shrink-0 rounded-lg border border-line px-2 text-[11px] font-semibold text-muted hover:border-ink">
            None
          </button>
        )}
      </div>
      {swatches.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {swatches.map((c, i) => (
            <button key={`${c}${i}`} type="button" aria-label={`Use ${c}`} onClick={() => onChange(c)} className={cn("size-5 rounded-full border border-black/15", value === c && "ring-2 ring-brand ring-offset-1")} style={{ background: c }} />
          ))}
        </div>
      )}
    </div>
  );
}

export function Btn({ children, onClick, variant = "outline", disabled, className, type = "button", title, ...rest }: { children: React.ReactNode; onClick?: () => void; variant?: "primary" | "outline" | "danger" | "ghost" | "dark"; disabled?: boolean; className?: string; type?: "button" | "submit"; title?: string; "data-testid"?: string }) {
  const v = {
    primary: "bg-brand text-white hover:bg-brand-600",
    dark: "bg-ink text-white hover:bg-night-3",
    outline: "border border-line bg-white text-ink hover:border-ink",
    danger: "border border-sale/30 bg-white text-sale hover:bg-sale/5",
    ghost: "text-ink hover:bg-mist",
  }[variant];
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled} {...rest} className={cn("inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-45", v, className)}>
      {children}
    </button>
  );
}

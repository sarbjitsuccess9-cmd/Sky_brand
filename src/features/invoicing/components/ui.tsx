"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { animate } from "motion/react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { PICKABLE_STATES, stateByCode } from "../gst";
import { formatMoney } from "../money";

export const inputCls =
  "h-11 w-full rounded-xl border border-line bg-white px-3 text-[14.5px] text-ink placeholder:text-faint transition-colors focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-mist";
export const labelCls = "mb-1 block text-[12.5px] font-medium text-ink/80";

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** A number that glides to its new value (totals). */
export function AnimatedMoney({ value, prefix = "₹", className }: { value: number; prefix?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const c = animate(prev.current, value, {
      duration: reduce ? 0 : 0.45,
      ease: "easeOut",
      onUpdate: (n) => void (el.textContent = `${prefix}${formatMoney(n)}`),
    });
    prev.current = value;
    return () => c.stop();
  }, [value, prefix]);
  return <span ref={ref} className={cn("tabular-nums", className)}>{`${prefix}${formatMoney(value)}`}</span>;
}

/** Card with a numbered title, used for each step of the generator. */
export function Step({ n, title, hint, children, className, id }: { n?: number; title: string; hint?: string; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn("rounded-2xl border border-line bg-white p-4 sm:p-5", className)}>
      <header className="mb-4 flex items-center gap-3">
        {n ? <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand/10 font-display text-[13px] font-bold text-brand">{n}</span> : null}
        <div className="min-w-0">
          <h2 className="font-display text-[16px] font-bold tracking-[-0.02em]">{title}</h2>
          {hint ? <p className="text-[12.5px] text-muted">{hint}</p> : null}
        </div>
      </header>
      {children}
    </section>
  );
}

export function Seg<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; className?: string }) {
  return (
    <div className={cn("no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-mist p-1", className)} role="radiogroup">
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          role="radio"
          aria-checked={value === i.id}
          onClick={() => onChange(i.id)}
          className={cn("whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition", value === i.id ? "bg-white text-ink shadow-card" : "text-muted hover:text-ink")}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  return children ? <p role="alert" className="mt-1 text-[12.5px] text-sale">{children}</p> : null;
}

/** Searchable select of every state / UT with its GST code. */
export function StateSelect({ value, onChange, placeholder = "Search state or code…", invalid, id }: { value: string; onChange: (code: string) => void; placeholder?: string; invalid?: boolean; id?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const cur = stateByCode(value);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? PICKABLE_STATES.filter((s) => s.name.toLowerCase().includes(t) || s.code.startsWith(t) || s.short.toLowerCase() === t) : PICKABLE_STATES;
  }, [q]);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
    setQ("");
  };
  return (
    <div ref={box} className="relative">
      <div className={cn("relative", invalid && "[&_input]:border-sale")}>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          id={id}
          className={cn(inputCls, "pl-9 pr-9")}
          value={open ? q : cur ? `${cur.code} · ${cur.name}` : ""}
          placeholder={placeholder}
          onFocus={() => { setOpen(true); setQ(""); setHi(0); }}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(list.length - 1, h + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
            else if (e.key === "Enter" && open && list[hi]) { e.preventDefault(); pick(list[hi]!.code); }
            else if (e.key === "Escape") setOpen(false);
          }}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
        />
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
      </div>
      {open ? (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-line bg-white p-1 shadow-lift" role="listbox">
          {list.length === 0 ? <li className="px-3 py-2 text-[13px] text-muted">No state matches “{q}”.</li> : null}
          {list.map((s, i) => (
            <li key={s.code} role="option" aria-selected={s.code === value}>
              <button type="button" onMouseEnter={() => setHi(i)} onClick={() => pick(s.code)} className={cn("flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13.5px]", i === hi ? "bg-brand/10" : "hover:bg-mist")}>
                <span><b className="mr-1.5 font-mono text-[12px] text-brand">{s.code}</b>{s.name}</span>
                {s.code === value ? <Check className="size-4 text-brand" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Reads an image file, shrinks it in the browser and returns a PNG/JPEG data URL (logos & signatures). */
export async function imageToDataUrl(file: File, max = 480): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("We couldn't read that image."));
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * k));
    c.height = Math.max(1, Math.round(img.height * k));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

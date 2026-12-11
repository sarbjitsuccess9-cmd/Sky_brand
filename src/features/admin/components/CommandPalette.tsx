"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CornerDownLeft, Loader2, Search, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { navIcon } from "./AdminNav";

export type PaletteItem = { id: string; label: string; hint?: string; href: string; icon?: string; group: "Go to" | "Quick actions"; keywords?: string };
type Hit = { kind: "person" | "order"; role?: string; id: number; title: string; sub: string; badge: string; href: string; fallbackHref?: string };

const Ctx = createContext<{ open: () => void }>({ open: () => {} });
export const useCommandPalette = () => useContext(Ctx);

function score(item: PaletteItem, q: string) {
  const hay = `${item.label} ${item.hint ?? ""} ${item.keywords ?? ""}`.toLowerCase();
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!toks.length) return 1;
  if (!toks.every((t) => hay.includes(t))) return 0;
  return item.label.toLowerCase().startsWith(toks[0]!) ? 3 : item.label.toLowerCase().includes(toks[0]!) ? 2 : 1;
}

/** Ctrl/⌘+K anywhere in the console. Pages and quick actions are filtered on the server by permission; people are searched live. */
export function CommandPaletteProvider({ items, canSearchPeople, children }: { items: PaletteItem[]; canSearchPeople: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const close = useCallback(() => { setOpen(false); setQ(""); setHits([]); setSel(0); }, []);
  const show = useCallback(() => setOpen(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "") && !(e.target as HTMLElement)?.isContentEditable) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) { setTimeout(() => inputRef.current?.focus(), 30); document.body.style.overflow = "hidden"; }
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  useEffect(() => {
    if (!open || !canSearchPeople) return;
    const term = q.trim();
    if (term.length < 2) { setHits([]); setLoading(false); return; }
    setLoading(true);
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal });
        const j = (await r.json()) as { results: Hit[] };
        setHits(j.results ?? []);
      } catch { /* aborted */ }
      setLoading(false);
    }, 180);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q, open, canSearchPeople]);

  const matches = useMemo(() => items.map((i) => ({ i, s: score(i, q) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.i).slice(0, q ? 8 : 14), [items, q]);
  type Row = { key: string; href: string; node: React.ReactNode };
  const rows: Row[] = [];
  for (const h of hits)
    rows.push({
      key: `${h.kind}-${h.role}-${h.id}`, href: h.href,
      node: (
        <>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand"><UserRound className="size-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">{h.title}</span>
            <span className="block truncate text-[12px] text-muted">{h.sub || `#${h.id}`}</span>
          </span>
          <span className="shrink-0 rounded-full bg-mist px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">{h.badge} · #{h.id}</span>
        </>
      ),
    });
  for (const m of matches) {
    const Icon = navIcon(m.icon ?? "dashboard");
    rows.push({
      key: m.id, href: m.href,
      node: (
        <>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mist text-ink"><Icon className="size-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">{m.label}</span>
            {m.hint && <span className="block truncate text-[12px] text-muted">{m.hint}</span>}
          </span>
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-faint">{m.group}</span>
        </>
      ),
    });
  }
  const go = (href: string) => { close(); router.push(href); };
  const selClamped = Math.min(sel, Math.max(rows.length - 1, 0));

  return (
    <Ctx.Provider value={{ open: show }}>
      {children}
      {open && (
        <div className="fixed inset-0 z-[120] flex items-start justify-center px-3 pt-[8vh] sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette">
          <div className="absolute inset-0 bg-ink/55 backdrop-blur-sm" onClick={close} />
          <div className="relative w-full max-w-[640px] overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-4 shrink-0 text-faint" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => { setQ(e.target.value); setSel(0); }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                  else if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, rows.length - 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
                  else if (e.key === "Enter" && rows[selClamped]) { e.preventDefault(); go(rows[selClamped]!.href); }
                }}
                placeholder={canSearchPeople ? "Jump to a page, or find a person by id, e-mail or mobile…" : "Jump to a page or action…"}
                className="h-14 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
                aria-label="Search the console"
                autoComplete="off"
              />
              {loading && <Loader2 className="size-4 animate-spin text-faint" />}
              <kbd className="hidden rounded-md border border-line bg-mist px-1.5 py-0.5 font-mono text-[10px] text-muted sm:block">esc</kbd>
            </div>
            <ul className="max-h-[56vh] overflow-y-auto p-2" role="listbox">
              {rows.length === 0 && (
                <li className="px-3 py-8 text-center text-sm text-muted">
                  {q.trim().length >= 2 ? (loading ? "Searching…" : "Nothing found. Try an id, an e-mail, a mobile number or a page name.") : "Start typing."}
                </li>
              )}
              {rows.map((r, i) => (
                <li key={r.key} role="option" aria-selected={i === selClamped}>
                  <button
                    type="button"
                    onMouseEnter={() => setSel(i)}
                    onClick={() => go(r.href)}
                    className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition", i === selClamped ? "bg-brand-50" : "hover:bg-mist")}
                  >
                    {r.node}
                    {i === selClamped && <ArrowRight className="size-4 shrink-0 text-brand" />}
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between gap-3 border-t border-line bg-mist/60 px-4 py-2 text-[11px] text-muted">
              <span className="flex items-center gap-1"><kbd className="rounded border border-line bg-white px-1 font-mono">↑↓</kbd> move <kbd className="ml-2 rounded border border-line bg-white px-1 font-mono"><CornerDownLeft className="inline size-3" /></kbd> open</span>
              <span className="hidden sm:block">Tip: press <kbd className="rounded border border-line bg-white px-1 font-mono">/</kbd> anywhere</span>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** The pill in the top bar that looks like a search box but opens the palette. */
export function PaletteTrigger({ className }: { className?: string }) {
  const { open } = useCommandPalette();
  return (
    <button
      type="button"
      onClick={open}
      className={cn("flex h-10 min-w-0 max-w-md flex-1 items-center gap-2 rounded-full border border-line bg-mist px-3.5 text-left text-[13px] text-faint transition hover:border-brand/50 hover:bg-white", className)}
      aria-label="Search or jump to (Ctrl K)"
    >
      <Search className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">Search people, orders, pages…</span>
      <kbd className="hidden shrink-0 rounded-md border border-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-muted md:block">Ctrl K</kbd>
    </button>
  );
}

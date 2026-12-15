"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, FileText, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { deleteDesignAction, duplicateDesignAction, renameDesignAction } from "../actions";

export type DesignItem = { id: number; title: string; kind: "document" | "presentation"; page_count: number; thumb: string | null; updated_at: string };

export function DesignCard({ d, base }: { d: DesignItem; base: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [menu, setMenu] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [rename, setRename] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; href?: string } | undefined>) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (r && !r.ok) setMsg(r.error ?? "Something went wrong.");
      else if (r?.href) router.push(r.href);
      else router.refresh();
    });
  return (
    <li data-design={d.id} className="group relative overflow-hidden rounded-2xl border border-line bg-white transition-shadow hover:shadow-lift">
      <Link href={`${base}/${d.id}`} className="block">
        <div className="flex aspect-[4/3] items-center justify-center bg-mist">
          {d.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.thumb} alt="" className="max-h-full max-w-full object-contain p-3 drop-shadow-md" />
          ) : (
            <FileText className="size-10 text-faint" />
          )}
        </div>
      </Link>
      <div className="flex items-start gap-1 p-3">
        <div className="min-w-0 flex-1">
          {rename !== null ? (
            <input
              autoFocus
              aria-label="Design name"
              value={rename}
              onChange={(e) => setRename(e.target.value)}
              onBlur={() => { const t = rename.trim(); setRename(null); if (t && t !== d.title) run(() => renameDesignAction(d.id, t)); }}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRename(null); }}
              className="h-8 w-full rounded-lg border border-brand px-2 text-[14px] font-semibold outline-none"
            />
          ) : (
            <Link href={`${base}/${d.id}`} className="block truncate text-[14px] font-semibold hover:text-brand">{d.title}</Link>
          )}
          <p className="text-[12px] text-muted">{d.page_count} page{d.page_count === 1 ? "" : "s"}{d.kind === "presentation" ? " · slides" : ""} · {new Date(d.updated_at.replace(" ", "T")).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
        </div>
        <div className="relative">
          <button type="button" aria-label={`Options for ${d.title}`} onClick={() => setMenu((v) => !v)} className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-mist"><MoreVertical className="size-4" /></button>
          {menu && (
            <div className="absolute bottom-9 right-0 z-10 w-40 overflow-hidden rounded-xl border border-line bg-white p-1 shadow-lift" onMouseLeave={() => setMenu(false)}>
              <button type="button" onClick={() => { setMenu(false); setRename(d.title); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] hover:bg-mist"><Pencil className="size-4" /> Rename</button>
              <button type="button" disabled={pending} onClick={() => { setMenu(false); run(() => duplicateDesignAction(d.id)); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] hover:bg-mist"><Copy className="size-4" /> Duplicate</button>
              <button type="button" disabled={pending} onClick={() => { setMenu(false); if (window.confirm(`Delete "${d.title}"? This cannot be undone.`)) run(() => deleteDesignAction(d.id)); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-sale hover:bg-sale/5"><Trash2 className="size-4" /> Delete</button>
            </div>
          )}
        </div>
      </div>
      {msg && <p role="alert" className="px-3 pb-3 text-[12px] text-sale">{msg}</p>}
    </li>
  );
}

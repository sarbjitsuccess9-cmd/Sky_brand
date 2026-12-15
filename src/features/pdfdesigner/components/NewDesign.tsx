"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, FileUp, Layers, LayoutTemplate, Loader2, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { EMPTY_BRAND, PAGE_PRESETS, sanitizeDoc, type Brand, type Doc, type Limits } from "../types";
import { inspectPdfFile } from "../lib/pdfjs";
import { PageSvg } from "./PageContent";
import { Btn } from "./kit";

export type StarterCard = { id: number; title: string; category: string; description: string | null; kind: "document" | "presentation"; doc: unknown };

/** "New design" — start from a blank page size, a starter template, or an existing PDF (each page becomes a background). */
export function NewDesign({ starters, brand, limits, used, uploadsEnabled }: { starters: StarterCard[]; brand: Brand; limits: Limits; used: number; uploadsEnabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"starter" | "blank" | "pdf">("starter");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const full = used >= limits.max_templates;
  const previewBrand: Brand = { ...EMPTY_BRAND, ...brand, company: brand.company || "Your Company", tagline: brand.tagline || "What you do, in one line", address: brand.address || "12 Market Road, Your City", phone: brand.phone || "+91 90000 00000", email: brand.email || "hello@yourcompany.in", website: brand.website || "yourcompany.in", logos: brand.logos };

  const create = async (body: Record<string, unknown>, label: string) => {
    setErr(null);
    setBusy(label);
    try {
      const r = await fetch("/api/pdfdesigner/templates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
      const j = (await r.json().catch(() => null)) as { ok: boolean; error?: string; href?: string } | null;
      if (!r.ok || !j?.ok || !j.href) { setErr(j?.error ?? "Could not start the design."); setBusy(null); return; }
      router.push(j.href);
    } catch {
      setErr("Could not start the design. Please try again.");
      setBusy(null);
    }
  };

  const fromPdf = async (file: File) => {
    setErr(null);
    setBusy("Reading your PDF…");
    try {
      const info = await inspectPdfFile(file).catch(() => null);
      if (!info) { setErr("That PDF could not be opened. If it is password-protected, remove the password first."); setBusy(null); return; }
      if (info.pages.length > Math.min(limits.max_pdf_pages, limits.max_pages)) { setErr(`Your plan opens PDFs up to ${Math.min(limits.max_pdf_pages, limits.max_pages)} pages. This one has ${info.pages.length}.`); setBusy(null); return; }
      setBusy("Uploading…");
      const fd = new FormData();
      fd.set("file", file, file.name);
      fd.set("kind", "pdf");
      const r = await fetch("/api/pdfdesigner/assets", { method: "POST", body: fd, credentials: "same-origin" });
      const j = (await r.json().catch(() => null)) as { ok: boolean; error?: string; asset?: { id: number } } | null;
      if (!r.ok || !j?.ok || !j.asset) { setErr(j?.error ?? "The upload did not work."); setBusy(null); return; }
      await create({ mode: "pdf", assetId: j.asset.id, sizes: info.pages, title: file.name.replace(/\.pdf$/i, "") }, "Opening the designer…");
    } catch {
      setErr("The upload did not work. Please try again.");
      setBusy(null);
    }
  };

  return (
    <>
      <button type="button" data-testid="new-design" onClick={() => setOpen(true)} disabled={full} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white shadow-glow hover:bg-brand-600 disabled:pointer-events-none disabled:opacity-50">
        <FilePlus2 className="size-4" /> New design
      </button>
      {full && <p className="mt-2 text-[12px] text-muted">You have used all {limits.max_templates} designs on your plan. Delete one or upgrade to add more.</p>}
      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-label="Start a new design" data-testid="new-design-dialog">
          <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-line p-4 sm:p-5">
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight">Start a new design</h2>
                <p className="mt-0.5 text-[13px] text-muted">Pick a starter, a blank page, or bring a PDF you already have.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-mist"><X className="size-5" /></button>
            </div>
            <div role="tablist" className="flex gap-1 border-b border-line px-3 pt-2 sm:px-5">
              {([["starter", "Starter templates", <Sparkles key="s" className="size-4" />], ["blank", "Blank page", <LayoutTemplate key="b" className="size-4" />], ["pdf", "From my PDF", <FileUp key="p" className="size-4" />]] as const).map(([k, label, icon]) => (
                <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={cn("flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-semibold", tab === k ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink")}>{icon}{label}</button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {err && <p role="alert" className="mb-3 rounded-lg bg-sale/5 p-2.5 text-[13px] text-sale">{err}</p>}
              {tab === "starter" && (
                starters.length === 0 ? <p className="text-[13px] text-muted">No starter templates are published yet — start with a blank page.</p> : (
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {starters.map((s) => {
                      const d = sanitizeDoc(s.doc) as Doc | null;
                      return (
                        <li key={s.id}>
                          <button type="button" data-starter={s.id} disabled={!!busy} onClick={() => void create({ mode: "starter", starterId: s.id }, "Opening the designer…")} className="group block w-full text-left">
                            <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl border border-line bg-mist p-2 transition-shadow group-hover:shadow-lift">
                              {d && <PageSvg page={d.pages[0]!} brand={previewBrand} className="max-h-full max-w-full bg-white shadow-card" px={200} />}
                            </div>
                            <p className="mt-1.5 text-[13px] font-semibold leading-tight">{s.title}</p>
                            <p className="text-[11.5px] capitalize text-muted">{s.category}{s.kind === "presentation" ? " · slides" : ""}</p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )
              )}
              {tab === "blank" && (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {PAGE_PRESETS.map((p) => (
                    <li key={p.key}>
                      <button type="button" data-blank={p.key} disabled={!!busy} onClick={() => void create({ mode: "blank", w: p.w, h: p.h, kind: p.kind ?? "document", title: p.kind ? "Untitled presentation" : "Untitled design" }, "Opening the designer…")} className="group block w-full text-left">
                        <div className="flex aspect-square items-center justify-center rounded-xl border border-line bg-mist p-4 transition-shadow group-hover:shadow-lift">
                          <div className="border border-ink/20 bg-white shadow-card" style={{ aspectRatio: `${p.w} / ${p.h}`, width: p.w >= p.h ? "100%" : "auto", height: p.w >= p.h ? "auto" : "100%", maxWidth: "100%", maxHeight: "100%" }} />
                        </div>
                        <p className="mt-1.5 text-[13px] font-semibold">{p.label}</p>
                        <p className="text-[11.5px] text-muted">{p.w} × {p.h} pt</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {tab === "pdf" && (
                <div className="mx-auto max-w-md rounded-2xl border-2 border-dashed border-line p-6 text-center">
                  <Layers className="mx-auto size-8 text-brand" />
                  <p className="mt-3 font-display text-lg font-bold tracking-tight">Already have a PDF?</p>
                  <p className="mt-1 text-[13px] text-muted">Every page becomes a background. Then drop your logo, address and text on top — the original stays crisp.</p>
                  <Btn variant="primary" className="mt-4" disabled={!!busy || !uploadsEnabled} onClick={() => pdfRef.current?.click()}><FileUp className="size-4" /> Choose a PDF</Btn>
                  <p className="mt-2 text-[11.5px] text-faint">Up to {Math.min(limits.max_pdf_pages, limits.max_pages)} pages and {Math.min(10, limits.max_upload_mb)} MB on your plan.</p>
                  <input ref={pdfRef} data-testid="new-pdf-input" type="file" hidden accept="application/pdf,.pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void fromPdf(f); }} />
                </div>
              )}
            </div>
            {busy && <div role="status" className="flex items-center gap-2 border-t border-line bg-brand/5 px-5 py-2.5 text-[13px] font-medium text-brand"><Loader2 className="size-4 animate-spin" /> {busy}</div>}
          </div>
        </div>
      )}
    </>
  );
}

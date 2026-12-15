"use client";

import { useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, Loader2, Presentation, X } from "lucide-react";
import { docTokens, isFillable, type Brand, type Doc, type Limits } from "../types";
import { exportPdf } from "../lib/export";
import { Btn, inputCls } from "./kit";
import { Present } from "./Present";

/** Minimal CSV reader (quotes, commas, CR/LF) — first row is the header. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** "Make copies for…" — one form field per {{placeholder}}, or a CSV with one row per copy. Brand-kit details fill themselves. */
export function FillDialog({ doc, brand, title, templateId, limits, onClose }: { doc: Doc; brand: Brand; title: string; templateId: number; limits: Limits; onClose: () => void }) {
  const fields = useMemo(() => docTokens(doc).filter(isFillable), [doc]);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [csvName, setCsvName] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const csvRef = useRef<HTMLInputElement>(null);

  const readCsv = async (f: File) => {
    setErr(null);
    const grid = parseCsv(await f.text());
    if (grid.length < 2) { setErr("The CSV needs a header row and at least one row of data."); return; }
    const head = grid[0]!.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9_]/g, ""));
    const matched = fields.filter((fld) => head.includes(fld));
    if (!matched.length && fields.length) { setErr(`None of the CSV columns match this design's fields (${fields.join(", ")}).`); return; }
    const data = grid.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
    if (data.length > limits.max_bulk_rows) { setErr(`Your plan makes up to ${limits.max_bulk_rows} copies at a time. The CSV has ${data.length} rows.`); return; }
    if (data.length * doc.pages.length > 400) { setErr("That would be more than 400 pages in one file. Use fewer rows."); return; }
    setRows(data);
    setCsvName(f.name);
  };

  const template = () => {
    const csv = `${fields.join(",")}\n${fields.map((f) => `Sample ${f}`).join(",")}\n`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "fill-in-template.csv";
    a.click();
  };

  const generate = async () => {
    setErr(null);
    setBusy("Making your PDF…");
    try {
      const copies = rows.length ? rows : [vals];
      const bytes = await exportPdf(doc, { brand, copies, keepUnknown: false, title, onProgress: (d, t) => setBusy(`Making your PDF… page ${d} of ${t}`) });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      a.download = `${(title || "design").toLowerCase().replace(/[^a-z0-9]+/g, "-")}${rows.length ? `-${rows.length}-copies` : "-copy"}.pdf`;
      a.click();
      void fetch("/api/pdfdesigner/exports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templateId, kind: rows.length ? "bulk" : "pdf", pages: copies.length * doc.pages.length, bytes: bytes.length }) }).catch(() => {});
      onClose();
    } catch (e) {
      console.error(e);
      setErr("The PDF could not be made. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-label="Make copies" data-testid="fill-dialog">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-line p-4">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight">Make a copy for…</h2>
            <p className="mt-0.5 text-[13px] text-muted">Fill in the blanks and get a ready PDF. Your company details come from the Brand kit.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-mist"><X className="size-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {fields.length === 0 ? (
            <p className="rounded-xl bg-mist p-3 text-[13px] text-muted">This design has no fill-in fields yet. In a text box choose <b>Insert placeholder → Add your own field</b> (for example <code>name</code> or <code>amount</code>) and it will appear here.</p>
          ) : (
            <>
              {rows.length === 0 &&
                fields.map((f) => (
                  <label key={f} className="block">
                    <span className="mb-1 block text-[12px] font-semibold capitalize text-muted">{f.replace(/_/g, " ")}</span>
                    <input data-field={f} value={vals[f] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [f]: e.target.value }))} className={inputCls} />
                  </label>
                ))}
              <div className="rounded-xl border border-dashed border-line p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><FileSpreadsheet className="size-4 text-brand" /> Many copies at once</p>
                <p className="mb-2 text-[12px] text-muted">Upload a CSV with a column for each field ({fields.join(", ")}). Each row becomes one copy, all in one PDF (up to {limits.max_bulk_rows} rows).</p>
                <div className="flex flex-wrap gap-1.5">
                  <Btn onClick={template}>Get a CSV template</Btn>
                  <Btn onClick={() => csvRef.current?.click()}>{csvName ? "Choose another CSV" : "Upload CSV"}</Btn>
                  {csvName && <Btn variant="ghost" onClick={() => { setRows([]); setCsvName(null); }}>Clear</Btn>}
                </div>
                {csvName && <p data-testid="csv-info" className="mt-2 text-[12px] font-semibold text-ok">{csvName}: {rows.length} cop{rows.length === 1 ? "y" : "ies"} ready</p>}
                <input ref={csvRef} data-testid="file-csv" type="file" hidden accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void readCsv(f); }} />
              </div>
            </>
          )}
          {err && <p role="alert" className="rounded-lg bg-sale/5 p-2.5 text-[13px] text-sale">{err}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line p-3">
          <Btn onClick={() => setPreview(true)} disabled={rows.length > 0}><Presentation className="size-4" /> Preview</Btn>
          <Btn variant="primary" data-testid="fill-generate" onClick={() => void generate()} disabled={!!busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} {busy ?? (rows.length ? `Download ${rows.length} copies` : "Download PDF")}
          </Btn>
        </div>
      </div>
      {preview && <Present doc={doc} brand={brand} values={vals} onClose={() => setPreview(false)} />}
    </div>
  );
}

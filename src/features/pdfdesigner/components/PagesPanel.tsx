"use client";

import { ChevronDown, ChevronUp, Copy, FileUp, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Brand, Doc } from "../types";
import { PageSvg } from "./PageContent";

type Props = {
  doc: Doc;
  brand: Brand;
  current: number;
  onSelect: (i: number) => void;
  onAdd: () => void;
  onDuplicate: (i: number) => void;
  onDelete: (i: number) => void;
  onMove: (i: number, to: number) => void;
  onFromPdf: () => void;
  uploadsEnabled: boolean;
};

/** Thumbnails of every page with add / duplicate / reorder / delete. Same list on desktop (left strip) and phone (bottom sheet). */
export function PagesPanel({ doc, brand, current, onSelect, onAdd, onDuplicate, onDelete, onMove, onFromPdf, uploadsEnabled }: Props) {
  return (
    <div data-testid="pages-panel" className="p-2.5">
      <div className="mb-2 grid grid-cols-2 gap-1.5">
        <button type="button" data-testid="add-page" onClick={onAdd} className="flex h-9 items-center justify-center gap-1 rounded-lg border border-line bg-white text-[12px] font-semibold hover:border-ink"><Plus className="size-3.5" /> Blank page</button>
        <button type="button" data-testid="add-pdf" onClick={onFromPdf} disabled={!uploadsEnabled} className="flex h-9 items-center justify-center gap-1 rounded-lg border border-line bg-white text-[12px] font-semibold hover:border-ink disabled:opacity-40"><FileUp className="size-3.5" /> From PDF</button>
      </div>
      <ol className="flex gap-2.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible" aria-label="Pages">
        {doc.pages.map((p, i) => (
          <li key={p.id} data-page-thumb={i} className="w-[104px] shrink-0 lg:w-full">
            <button
              type="button"
              aria-label={`Page ${i + 1}`}
              aria-current={i === current}
              onClick={() => onSelect(i)}
              className={cn("block w-full overflow-hidden rounded-md border-2 bg-white shadow-sm transition-colors", i === current ? "border-brand" : "border-line hover:border-ink/40")}
              style={{ aspectRatio: `${p.w} / ${p.h}` }}
            >
              <PageSvg page={p} brand={brand} className="size-full" px={160} />
            </button>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-muted">{i + 1}</span>
              <span className="flex">
                <MiniBtn label={`Move page ${i + 1} earlier`} disabled={i === 0} onClick={() => onMove(i, i - 1)}><ChevronUp className="size-3.5 -rotate-90 lg:rotate-0" /></MiniBtn>
                <MiniBtn label={`Move page ${i + 1} later`} disabled={i === doc.pages.length - 1} onClick={() => onMove(i, i + 1)}><ChevronDown className="size-3.5 -rotate-90 lg:rotate-0" /></MiniBtn>
                <MiniBtn label={`Duplicate page ${i + 1}`} onClick={() => onDuplicate(i)}><Copy className="size-3.5" /></MiniBtn>
                <MiniBtn label={`Delete page ${i + 1}`} disabled={doc.pages.length <= 1} onClick={() => onDelete(i)}><Trash2 className="size-3.5" /></MiniBtn>
              </span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function MiniBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="flex size-6 items-center justify-center rounded text-muted hover:bg-mist hover:text-ink disabled:opacity-30">
      {children}
    </button>
  );
}

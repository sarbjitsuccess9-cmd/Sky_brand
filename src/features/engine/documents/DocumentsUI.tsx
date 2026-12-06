"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { BadgeCheck, Building2, Check, Clock, ExternalLink, Factory, FileText, FileUp, Fingerprint, Globe, Handshake, IdCard, Pill, Receipt, Rocket, Stamp, Store, Utensils, X, XCircle } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { Field, FormError, Input, Textarea } from "@/components/ui/Form";
import { CallbackButton } from "@/features/support/components/SupportActions";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { applyRegistrationAction, saveKycAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";
import { docStatus, metaFor, STATUS_UI, type DocStatus } from "./meta";
import type { Filing, RegType } from "./queries";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  receipt: Receipt, factory: Factory, stamp: Stamp, globe: Globe, utensils: Utensils, store: Store, building: Building2, handshake: Handshake, pill: Pill, rocket: Rocket, file: FileText,
  pan: IdCard, aadhaar: Fingerprint,
};

export type KycState = { gstin: string; pan: string; aadhaarMasked: string; hasDocs: { gst: boolean; pan: boolean; aadhaar: boolean } };

const KYC_TILES = [
  { key: "pan", name: "PAN card", icon: "pan", color: "#0ea5e9", field: "pan_number", file: "pan_image", ph: "ABCDE1234F", why: "Needed for invoices, payouts and every registration." },
  { key: "aadhaar", name: "Aadhaar (owner)", icon: "aadhaar", color: "#f97316", field: "aadhaar_number", file: "aadhaar_image", ph: "12 digits", why: "Verifies you as the owner. Stored encrypted." },
  { key: "gst", name: "GSTIN & certificate", icon: "receipt", color: "#1463ff", field: "gstin", file: "gst_certificate_image", ph: "27AABCH1234M1Z5", why: "Lets you invoice with GST and sell on marketplaces." },
] as const;

/** Paper-stack art with a coloured emblem. */
function DocArt({ icon, color, code, className }: { icon: string; color: string; code?: string; className?: string }) {
  const I = ICONS[icon] ?? FileText;
  return (
    <div className={cn("relative h-24 overflow-hidden", className)} style={{ background: `linear-gradient(135deg, ${color}, ${color}aa)` }}>
      <svg viewBox="0 0 200 96" className="absolute inset-0 size-full" preserveAspectRatio="xMaxYMid slice" aria-hidden fill="none">
        <rect x="104" y="14" width="64" height="86" rx="10" fill="#fff" opacity=".18" transform="rotate(8 136 57)" />
        <rect x="98" y="10" width="64" height="86" rx="10" fill="#fff" opacity=".9" />
        <path d="M110 30h40M110 42h30M110 54h36M110 66h22" stroke={color} strokeOpacity=".35" strokeWidth="4" strokeLinecap="round" />
        <path d="M148 10l14 14h-10a4 4 0 0 1-4-4V10Z" fill={color} opacity=".35" />
        <circle cx="152" cy="78" r="12" fill={color} opacity=".9" />
        <path d="m146 78 4 4 8-9" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {code && <span className="absolute -bottom-3 left-2 font-display text-[54px] font-black leading-none tracking-tighter text-white/15">{code}</span>}
      <span className="absolute left-3.5 top-3.5 grid size-11 place-items-center rounded-2xl bg-white/25 text-white ring-1 ring-white/40 backdrop-blur"><I className="size-6" /></span>
    </div>
  );
}

export function StatusChip({ status, extra }: { status: DocStatus; extra?: string }) {
  const u = STATUS_UI[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset", u.cls)}>
      <span className={cn("size-1.5 rounded-full", u.dot, status === "review" && "animate-pulse")} />
      {u.label}
      {extra ? ` · ${extra}` : ""}
    </span>
  );
}

/** Drag-and-drop file picker with an image/PDF preview. The real <input> carries the file to the server action. */
function Dropzone({ name, label, hint, hasExisting }: { name: string; label: string; hint?: string; hasExisting?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const take = (f: File | null | undefined) => {
    if (!f) return;
    if (ref.current) {
      const dt = new DataTransfer();
      dt.items.add(f);
      ref.current.files = dt.files;
    }
    setFile(f);
  };
  const clear = () => {
    if (ref.current) ref.current.value = "";
    setFile(null);
  };
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium">{label}</p>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files?.[0]); }}
        className={cn("relative rounded-3xl border-2 border-dashed p-4 text-center transition", over ? "border-brand bg-brand-50" : file ? "border-ok/50 bg-ok/5" : "border-line bg-mist")}
      >
        <input ref={ref} type="file" name={name} accept="application/pdf,image/*" className="sr-only" id={`dz-${name}`} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        {file ? (
          <div className="flex items-center gap-3 text-left">
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt="Preview" className="size-16 shrink-0 rounded-2xl object-cover ring-1 ring-line" />
            ) : (
              <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white text-sale ring-1 ring-line"><FileText className="size-7" /></span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold">{file.name}</p>
              <p className="text-[12px] text-ok">{(file.size / 1024).toFixed(0)} KB · ready to send</p>
            </div>
            <button type="button" onClick={clear} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-white" aria-label="Remove file"><X className="size-5" /></button>
          </div>
        ) : (
          <label htmlFor={`dz-${name}`} className="flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1.5">
            <span className="grid size-11 place-items-center rounded-full bg-white text-brand shadow-card"><FileUp className="size-5" /></span>
            <span className="text-[13.5px] font-semibold">Tap to upload, or drop a file here</span>
            <span className="text-[12px] text-muted">{hint ?? "PDF or photo, up to 10 MB"}{hasExisting ? " · a document is already on file" : ""}</span>
          </label>
        )}
      </div>
    </div>
  );
}

function Steps({ f }: { f: Filing }) {
  const rejected = f.status === "rejected";
  const done = f.status === "approved" || f.status === "completed";
  const steps = [
    { label: "Submitted", at: f.submitted_at, state: "done" },
    { label: "In review", at: null, state: done || rejected ? "done" : "now" },
    { label: rejected ? "Needs a fix" : "Verified", at: f.approved_at, state: done ? "done" : rejected ? "bad" : "todo" },
  ] as const;
  return (
    <ol className="flex items-start">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex-1 text-center">
          {i > 0 && <span className={cn("absolute right-1/2 top-4 h-0.5 w-full", s.state === "todo" ? "bg-line" : s.state === "bad" ? "bg-sale/40" : "bg-ok/50")} />}
          <span className={cn("relative mx-auto grid size-8 place-items-center rounded-full text-white", s.state === "done" ? "bg-ok" : s.state === "now" ? "bg-warn" : s.state === "bad" ? "bg-sale" : "bg-line")}>
            {s.state === "done" ? <Check className="size-4" /> : s.state === "bad" ? <XCircle className="size-4" /> : <Clock className="size-4" />}
          </span>
          <p className="mt-1 text-[11.5px] font-semibold">{s.label}</p>
          {s.at && <p className="text-[10.5px] text-faint">{formatDate(s.at, { day: "numeric", month: "short" })}</p>}
        </li>
      ))}
    </ol>
  );
}

function ApplyForm({ type, onDone }: { type: RegType; onDone: () => void }) {
  const [state, action] = useActionState(applyRegistrationAction, undefined);
  useActionToast(state, onDone);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="registration_type_id" value={type.id} />
      <FormError message={state?.error} />
      <Field label="Number (if you already have one)" htmlFor={`r-num-${type.id}`} hint="Leave it empty and an advisor will file it for you.">
        <Input id={`r-num-${type.id}`} name="registration_number" className="h-12" />
      </Field>
      <Dropzone name="document" label="Supporting document" hint="Certificate, ID or address proof" />
      <Field label="Anything we should know?" htmlFor={`r-notes-${type.id}`}>
        <Textarea id={`r-notes-${type.id}`} name="notes" rows={3} />
      </Field>
      <SubmitButton className="w-full" size="lg" arrow>Submit for review</SubmitButton>
    </form>
  );
}

function TypeSheet({ type, filings, onClose }: { type: RegType | null; filings: Filing[]; onClose: () => void }) {
  const st = type ? docStatus(type.code, filings) : null;
  const m = type ? metaFor(type.code) : null;
  const canApply = !st || st.status === "none" || st.status === "rejected";
  return (
    <Sheet open={Boolean(type)} onClose={onClose} title={type?.name}>
      {type && st && m && (
        <div className="space-y-5 p-5">
          <DocArt icon={m.icon} color={m.color} code={type.code} className="-mx-1 rounded-3xl" />
          <div className="flex items-start justify-between gap-3">
            <p className="text-[14px] text-muted">{type.description}</p>
            <StatusChip status={st.status} extra={st.status === "expiring" && st.daysLeft !== null ? (st.daysLeft < 0 ? "overdue" : `${st.daysLeft}d`) : undefined} />
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
            <div className="rounded-2xl bg-mist p-3"><p className="text-faint">Sky service fee</p><p className="font-display text-lg font-bold">{type.price ? formatINR(type.price) : "Free"}</p></div>
            <div className="rounded-2xl bg-mist p-3"><p className="text-faint">Good for</p><p className="font-semibold leading-snug">{m.need}</p></div>
          </div>
          {st.filing && (
            <div className="space-y-3 rounded-3xl border border-line p-4">
              <Steps f={st.filing} />
              {st.filing.registration_number && <p className="font-mono text-[13px] text-muted">No. {st.filing.registration_number}</p>}
              {st.filing.notes && <p className="rounded-2xl bg-mist p-3 text-[13px]">{st.filing.notes}</p>}
              {st.filing.document_path && (
                <a href={st.filing.document_path} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-brand">
                  View your uploaded document <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
          )}
          {canApply ? (
            <ApplyForm type={type} onDone={onClose} />
          ) : (
            <p className="rounded-2xl bg-ok/5 p-3 text-[13px] text-ok">Filed. We will update this page as soon as there is news.</p>
          )}
          <div className="border-t border-line pt-4">
            <CallbackButton topic="documentation" context={type.name} label="Ask our CA about this" variant="outline" className="w-full" />
          </div>
        </div>
      )}
    </Sheet>
  );
}

function KycSheet({ tile, kyc, onClose }: { tile: (typeof KYC_TILES)[number] | null; kyc: KycState; onClose: () => void }) {
  const [state, action] = useActionState(saveKycAction, undefined);
  useActionToast(state, onClose);
  const value = tile?.key === "pan" ? kyc.pan : tile?.key === "gst" ? kyc.gstin : "";
  const has = tile ? kyc.hasDocs[tile.key] : false;
  return (
    <Sheet open={Boolean(tile)} onClose={onClose} title={tile?.name}>
      {tile && (
        <form key={tile.key} action={action} className="space-y-4 p-5">
          <DocArt icon={tile.icon} color={tile.color} className="-mx-1 rounded-3xl" />
          <p className="text-[14px] text-muted">{tile.why}</p>
          <FormError message={state?.error} />
          <Field label="Number" htmlFor={`k-${tile.key}`} hint={tile.key === "aadhaar" && kyc.aadhaarMasked ? `On file: ${kyc.aadhaarMasked}` : undefined}>
            <Input id={`k-${tile.key}`} name={tile.field} defaultValue={value} placeholder={tile.ph} className="h-12 font-mono uppercase" />
          </Field>
          <Dropzone name={tile.file} label="Photo or PDF of the document" hasExisting={has} />
          <p className="text-[12px] text-faint">Stored securely and used only for verification and invoices.</p>
          <SubmitButton className="w-full" size="lg">Save</SubmitButton>
        </form>
      )}
    </Sheet>
  );
}

const FILTERS = [
  { key: "all", label: "All" },
  { key: "todo", label: "To do" },
  { key: "review", label: "In review" },
  { key: "done", label: "Done" },
] as const;
const BUCKET: Record<DocStatus, (typeof FILTERS)[number]["key"]> = { none: "todo", rejected: "todo", review: "review", uploaded: "review", verified: "done", expiring: "done" };

export function DocumentsBoard({ types, filings, kyc }: { types: RegType[]; filings: Filing[]; kyc: KycState }) {
  const [open, setOpen] = useState<RegType | null>(null);
  const [kycOpen, setKycOpen] = useState<(typeof KYC_TILES)[number] | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const rows = types.map((t) => ({ t, ...docStatus(t.code, filings) }));
  const counts = { all: rows.length, todo: 0, review: 0, done: 0 };
  rows.forEach((r) => { counts[BUCKET[r.status]]++; });
  const shown = rows.filter((r) => filter === "all" || BUCKET[r.status] === filter);
  const has = (k: "pan" | "aadhaar" | "gst") => kyc.hasDocs[k] || (k === "pan" ? Boolean(kyc.pan) : k === "gst" ? Boolean(kyc.gstin) : Boolean(kyc.aadhaarMasked));

  return (
    <>
      <section>
        <h2 className="font-display text-[18px] font-bold tracking-tight">Your IDs</h2>
        <p className="mb-3 text-[13px] text-muted">Three details that almost every registration and marketplace asks for.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {KYC_TILES.map((k) => {
            const on = has(k.key);
            const I = ICONS[k.icon]!;
            return (
              <button key={k.key} onClick={() => setKycOpen(k)} className="group flex min-h-[76px] items-center gap-3 rounded-3xl border border-line bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-card active:scale-[.98]">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: `linear-gradient(135deg, ${k.color}, ${k.color}aa)` }}><I className="size-6" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-bold">{k.name}</span>
                  <span className="mt-1 block"><StatusChip status={on ? "uploaded" : "none"} /></span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-tight">Licences &amp; registrations</h2>
            <p className="text-[13px] text-muted">Tap a tile to see what it is and start it. Most finish in 3–10 working days.</p>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist">
            {FILTERS.map((f) => (
              <button key={f.key} role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)} className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition active:scale-95", filter === f.key ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line")}>
                {f.label} <span className={cn("rounded-full px-1.5 text-[11px]", filter === f.key ? "bg-white/20" : "bg-mist")}>{counts[f.key]}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 [&>*]:min-w-0">
          {shown.map(({ t, status, daysLeft }) => {
            const m = metaFor(t.code);
            return (
              <button key={t.id} onClick={() => setOpen(t)} className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-white text-left transition hover:-translate-y-0.5 hover:shadow-card active:scale-[.98]">
                <DocArt icon={m.icon} color={m.color} code={t.code.slice(0, 5)} />
                <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                  <p className="text-[14px] font-bold leading-snug">{t.name}</p>
                  <p className="line-clamp-2 text-[12px] leading-snug text-muted">{m.need}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1.5">
                    <StatusChip status={status} extra={status === "expiring" && daysLeft !== null ? (daysLeft < 0 ? "overdue" : `${daysLeft}d`) : undefined} />
                    {status === "none" && <span className="text-[11.5px] font-semibold text-muted">{t.price ? formatINR(t.price) : "Free"}</span>}
                    {t.is_mandatory && status === "none" ? <span className="text-[11px] font-bold text-warn">Often required</span> : null}
                  </div>
                </div>
              </button>
            );
          })}
          {shown.length === 0 && <p className="col-span-full rounded-3xl border border-dashed border-line p-8 text-center text-[13.5px] text-muted"><BadgeCheck className="mx-auto mb-2 size-6 text-ok" />Nothing in this list right now.</p>}
        </div>
      </section>
      <TypeSheet type={open} filings={filings} onClose={() => setOpen(null)} />
      <KycSheet tile={kycOpen} kyc={kyc} onClose={() => setKycOpen(null)} />
    </>
  );
}

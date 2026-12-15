"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { assetFileUrl, LOGO_SLOTS, type Brand, type LogoSlot } from "../types";
import { clearLogoAction, saveBrandAction, type PdResult } from "../actions";
import { probeFile } from "../lib/image";
import { ColorField, inputCls } from "./kit";

const DARK_SLOTS: LogoSlot[] = ["logo_white"];

export function BrandKitForm({ brand, maxMb }: { brand: Brand; maxMb: number }) {
  const router = useRouter();
  const [logos, setLogos] = useState(brand.logos);
  const [busy, setBusy] = useState<LogoSlot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [color, setColor] = useState(brand.color);
  const [color2, setColor2] = useState(brand.color2);
  const [res, action, saving] = useActionState<PdResult, FormData>(async (prev, fd) => saveBrandAction(prev, fd), undefined);
  const inputs = useRef<Partial<Record<LogoSlot, HTMLInputElement | null>>>({});
  const [bust, setBust] = useState<Record<string, number>>({});

  const upload = async (slot: LogoSlot, file: File) => {
    setErr(null);
    setOk(null);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!(/^(png|jpe?g|svg|webp|gif)$/.test(ext) || /^image\/(png|jpeg|svg\+xml|webp|gif)$/.test(file.type))) { setErr("Please choose a PNG, JPG, SVG, WebP or GIF picture."); return; }
    if (file.size > maxMb * 1024 * 1024) { setErr(`That file is ${(file.size / 1048576).toFixed(1)} MB — the limit is ${maxMb} MB.`); return; }
    setBusy(slot);
    try {
      const dim = await probeFile(file).catch(() => ({ w: 0, h: 0 }));
      const fd = new FormData();
      fd.set("file", file, file.name);
      fd.set("kind", "logo");
      fd.set("slot", slot);
      fd.set("w", String(dim.w));
      fd.set("h", String(dim.h));
      const r = await fetch("/api/pdfdesigner/assets", { method: "POST", body: fd, credentials: "same-origin" });
      const j = (await r.json().catch(() => null)) as { ok: boolean; error?: string; asset?: { id: number } } | null;
      if (!r.ok || !j?.ok || !j.asset) { setErr(j?.error ?? "The upload did not work. Please try again."); return; }
      setLogos((l) => ({ ...l, [slot]: j.asset!.id }));
      setBust((b) => ({ ...b, [slot]: Date.now() }));
      setOk("Logo saved. Every page of every design now uses it.");
      router.refresh();
    } catch {
      setErr("The upload did not work. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const clear = async (slot: LogoSlot) => {
    setErr(null);
    setBusy(slot);
    const r = await clearLogoAction(slot);
    setBusy(null);
    if (r && !r.ok) { setErr(r.error ?? "Could not remove it."); return; }
    setLogos((l) => { const n = { ...l }; delete n[slot]; return n; });
    setOk(r?.message ?? "Removed.");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <section aria-labelledby="logos-h" className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <h2 id="logos-h" className="font-display text-lg font-bold tracking-tight">Your logos</h2>
        <p className="mb-4 mt-0.5 text-[13px] text-muted">Upload them once. Logo boxes in every design pick the right one automatically — swap a file here and all pages update.</p>
        {err && <p role="alert" data-testid="brand-error" className="mb-3 rounded-lg bg-sale/5 p-2.5 text-[13px] text-sale">{err}</p>}
        {ok && <p role="status" data-testid="brand-ok" className="mb-3 rounded-lg bg-ok/10 p-2.5 text-[13px] font-medium text-ok">{ok}</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LOGO_SLOTS.map((s) => {
            const id = logos[s.key];
            return (
              <li key={s.key} data-slot={s.key} className="rounded-xl border border-line p-3">
                <p className="text-[13px] font-semibold">{s.label}</p>
                <p className="mb-2 text-[11.5px] leading-snug text-muted">{s.hint}</p>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) void upload(s.key, f); }}
                  className={cn("flex aspect-[3/2] items-center justify-center overflow-hidden rounded-lg border border-dashed border-line", DARK_SLOTS.includes(s.key) ? "bg-night" : "bg-mist")}
                >
                  {busy === s.key ? <Loader2 className="size-6 animate-spin text-brand" /> : id ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img data-testid={`logo-img-${s.key}`} src={`${assetFileUrl(id)}?v=${bust[s.key] ?? id}`} alt={s.label} className="max-h-full max-w-full object-contain p-2" />
                  ) : (
                    <ImagePlus className="size-7 text-faint" />
                  )}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <button type="button" data-testid={`upload-${s.key}`} onClick={() => inputs.current[s.key]?.click()} disabled={busy === s.key} className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-line bg-white text-[12.5px] font-semibold hover:border-ink disabled:opacity-50">{id ? "Replace" : "Upload"}</button>
                  {id && <button type="button" aria-label={`Remove ${s.label}`} onClick={() => void clear(s.key)} disabled={busy === s.key} className="flex size-9 items-center justify-center rounded-lg border border-line text-sale hover:bg-sale/5"><Trash2 className="size-4" /></button>}
                </div>
                <input
                  ref={(el) => { inputs.current[s.key] = el; }}
                  data-testid={`file-${s.key}`}
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif,.png,.jpg,.jpeg,.svg,.webp,.gif"
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(s.key, f); }}
                />
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[12px] text-faint">PNG, JPG, SVG, WebP or GIF · up to {maxMb} MB. A transparent PNG or an SVG looks best.</p>
      </section>

      <form action={action} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold tracking-tight">Business details</h2>
        <p className="mb-4 mt-0.5 text-[13px] text-muted">Type <code className="rounded bg-mist px-1">{"{{company}}"}</code>, <code className="rounded bg-mist px-1">{"{{address}}"}</code>, <code className="rounded bg-mist px-1">{"{{phone}}"}</code> … in any text box and these fill in by themselves.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["company", "Company name", "Halo Decor Pvt Ltd"], ["tagline", "Tagline", "Homes that feel like you"], ["phone", "Phone", "+91 98765 43210"], ["email", "Email", "hello@yourbrand.in"], ["website", "Website", "yourbrand.in"], ["gst", "GST number", "27ABCDE1234F1Z5"]] as const).map(([k, label, ph]) => (
            <label key={k} className="block">
              <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
              <input name={k} defaultValue={brand[k]} placeholder={ph} className={inputCls} />
            </label>
          ))}
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-[12px] font-semibold text-muted">Address</span>
            <textarea name="address" defaultValue={brand.address} rows={2} placeholder="Shop 4, Market Road, City — 400001" className="w-full rounded-lg border border-line bg-white p-2.5 text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
          </label>
          <div>
            <span className="mb-1 block text-[12px] font-semibold text-muted">Brand colour</span>
            <ColorField label="Brand colour" value={color} onChange={(c) => c && setColor(c)} />
            <input type="hidden" name="color" value={color} />
          </div>
          <div>
            <span className="mb-1 block text-[12px] font-semibold text-muted">Second colour</span>
            <ColorField label="Second colour" value={color2} onChange={(c) => c && setColor2(c)} />
            <input type="hidden" name="color2" value={color2} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} data-testid="brand-save" className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60">{saving && <Loader2 className="size-4 animate-spin" />} Save brand kit</button>
          {res && <span role="status" className={cn("text-[13px] font-medium", res.ok ? "text-ok" : "text-sale")}>{res.ok ? res.message : res.error}</span>}
        </div>
      </form>
    </div>
  );
}

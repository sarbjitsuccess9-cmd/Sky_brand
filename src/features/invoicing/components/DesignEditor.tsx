"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Check, Loader2, RotateCcw, Save } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { LiquidSlider, LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { saveBrandingAction, saveDesignAction } from "../actions";
import { InvoiceDoc } from "../doc/InvoiceDoc";
import { sampleDoc } from "../doc/sample";
import { qrDataUrl, upiUri } from "../doc/qr";
import { FONT_CHOICES, PAPER_LABEL, presetDesign, resolveDesign, templateById, templatesFor } from "../templates";
import type { Design, DocColumns, OwnerProfile, PaperSize, TemplateId } from "../types";
import { Fit } from "./Fit";
import { ImageField } from "./SettingsForm";
import { Step, inputCls, labelCls } from "./ui";

const COLS: { k: keyof DocColumns; label: string }[] = [
  { k: "sno", label: "Serial no." }, { k: "hsn", label: "HSN / SAC" }, { k: "qty", label: "Quantity" }, { k: "unit", label: "Unit" },
  { k: "rate", label: "Price" }, { k: "disc", label: "Discount" }, { k: "gst", label: "GST" }, { k: "amount", label: "Amount" },
];
const SHOWS: { k: keyof Design; label: string }[] = [
  { k: "showLogo", label: "Logo" }, { k: "showSignature", label: "Signature" }, { k: "showBank", label: "Bank details" }, { k: "showQr", label: "UPI payment QR" },
  { k: "showTerms", label: "Terms" }, { k: "showNotes", label: "Notes" }, { k: "showWords", label: "Amount in words" }, { k: "showTaxSummary", label: "Tax summary table" },
];

export function DesignEditor({ profile, isAdmin, saved, skyFonts }: { profile: OwnerProfile; isAdmin: boolean; saved: Partial<Design> | null; skyFonts: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [d, setD] = useState<Design>(() => resolveDesign({ saved, isAdmin }));
  const [logo, setLogo] = useState(profile.logo);
  const [signature, setSignature] = useState(profile.signature);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const fixed = d.template === "sky-classic";
  const list = templatesFor(isAdmin);
  const upd = (p: Partial<Design>) => { setDirty(true); setD((x) => ({ ...x, ...p })); };

  const seller = useMemo(() => ({ businessName: profile.businessName, gstin: profile.gstin, pan: profile.pan, gstRegistered: profile.gstRegistered, stateCode: profile.stateCode, address: profile.address, phone: profile.phone, email: profile.email, website: profile.website, bankHolder: profile.bankHolder, bankName: profile.bankName, bankBranch: profile.bankBranch, bankAccount: profile.bankAccount || "1234567890", bankIfsc: profile.bankIfsc || "ABCD0001234", upiId: profile.upiId || "you@upi", logo, signature }), [profile, logo, signature]);
  const data = useMemo(() => sampleDoc(seller), [seller]);
  const [qr, setQr] = useState("");
  useEffect(() => {
    let off = false;
    void qrDataUrl(upiUri(seller, 9015, "TX/2026-27/001")).then((u) => !off && setQr(u));
    return () => { off = true; };
  }, [seller]);
  const pick = (id: TemplateId) => {
    setDirty(true);
    setD(resolveDesign({ template: id, saved: saved?.template === id ? saved : null, isAdmin }));
  };
  const save = async () => {
    setBusy(true);
    const r = await saveDesignAction(d);
    if (!r.ok) { setBusy(false); return toast({ kind: "error", title: "Couldn't save the design", body: r.error }); }
    if (logo !== profile.logo || signature !== profile.signature) {
      const b = await saveBrandingAction(logo, signature);
      if (!b.ok) { setBusy(false); return toast({ kind: "error", title: "Design saved, but the images didn't", body: b.error }); }
    }
    setBusy(false);
    setDirty(false);
    toast({ kind: "success", title: "Saved as your default design", body: "New bills use it from now on." });
    router.refresh();
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(380px,480px)]">
      <div className="min-w-0 space-y-4">
        <Step title="Pick a design" hint="Tap one, then make it yours. It becomes the look of all your bills (you can still pick another per bill).">
          <div className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
            {list.map((t) => {
              const on = d.template === t.id;
              return (
                <motion.button key={t.id} type="button" whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }} onClick={() => pick(t.id)} className={cn("relative w-[150px] shrink-0 snap-start overflow-hidden rounded-2xl border-2 bg-white text-left transition", on ? "border-brand shadow-glow" : "border-line hover:border-ink/25")} aria-pressed={on}>
                  <div className="pointer-events-none h-[190px] overflow-hidden bg-[#eef1f6] p-1.5" aria-hidden>
                    <Fit><InvoiceDoc data={data} design={presetDesign(t.id)} skyFonts={skyFonts} /></Fit>
                  </div>
                  <div className="border-t border-line px-3 py-2"><p className="text-[13px] font-bold leading-tight">{t.name}</p><p className="text-[11px] text-muted">{t.paper === "THERMAL80" ? "80 mm roll" : t.paper}</p></div>
                  {on ? <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-brand text-white"><Check className="size-3.5" /></span> : null}
                </motion.button>
              );
            })}
          </div>
          <p className="mt-2 text-[12.5px] text-muted">{templateById(d.template).blurb}</p>
        </Step>

        {fixed ? (
          <Step title="Sky Classic is fixed" hint="This is the original Sky Brand invoice — navy & cyan, exactly as designed. Its look can't be edited; business details come from Settings.">
            <p className="text-[13px] text-muted">Want the owner's own fonts? Drop <code className="rounded bg-mist px-1">samsungsharpsans.otf</code> and <code className="rounded bg-mist px-1">SamsungOne-400.ttf</code> into <code className="rounded bg-mist px-1">public/fonts/invoice/</code>.</p>
          </Step>
        ) : (
          <>
            <Step title="Colours & fonts">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(["primary", "accent", "text", "muted"] as const).map((k) => (
                  <div key={k}>
                    <label className={labelCls} htmlFor={`c-${k}`}>{{ primary: "Main colour", accent: "Accent", text: "Text", muted: "Soft text" }[k]}</label>
                    <div className="flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-2">
                      <input id={`c-${k}`} type="color" value={d[k]} onChange={(e) => upd({ [k]: e.target.value } as Partial<Design>)} className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0" />
                      <input className="w-full min-w-0 bg-transparent font-mono text-[12.5px] uppercase outline-none" value={d[k]} maxLength={7} onChange={(e) => /^#[0-9a-fA-F]{0,6}$/.test(e.target.value) && upd({ [k]: e.target.value } as Partial<Design>)} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div><label className={labelCls}>Body font</label><select className={inputCls} value={d.font} onChange={(e) => upd({ font: e.target.value })}>{FONT_CHOICES.map((f) => <option key={f}>{f}</option>)}</select></div>
                <div><label className={labelCls}>Heading font</label><select className={inputCls} value={d.headingFont} onChange={(e) => upd({ headingFont: e.target.value })}>{FONT_CHOICES.map((f) => <option key={f}>{f}</option>)}</select></div>
                <div className="sm:col-span-2"><LiquidSlider value={d.radius} onChange={(v) => upd({ radius: v })} min={0} max={24} label="Corner roundness" start={<span className="text-[12px] text-muted">Square</span>} end={<span className="text-[12px] text-muted">Round</span>} /></div>
                {templateById(d.template).paper === "A4" && d.template !== "thermal" ? (
                  <div><label className={labelCls}>Paper</label><select className={inputCls} value={d.paper} onChange={(e) => upd({ paper: e.target.value as PaperSize })}>{(["A4", "A5"] as PaperSize[]).map((p) => <option key={p} value={p}>{PAPER_LABEL[p]}</option>)}</select></div>
                ) : null}
              </div>
            </Step>
            <Step title="What to show" hint="Switch columns and blocks on or off.">
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-4">
                {COLS.map((c) => (
                  <label key={c.k} className="flex items-center justify-between gap-2 text-[13px]">{c.label}<LiquidToggle checked={d.columns[c.k]} onChange={(v) => upd({ columns: { ...d.columns, [c.k]: v } })} label={c.label} /></label>
                ))}
              </div>
              <hr className="my-4 border-line" />
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-4">
                {SHOWS.map((c) => (
                  <label key={c.k} className="flex items-center justify-between gap-2 text-[13px]">{c.label}<LiquidToggle checked={Boolean(d[c.k])} onChange={(v) => upd({ [c.k]: v } as Partial<Design>)} label={c.label} /></label>
                ))}
              </div>
            </Step>
            <Step title="Words & branding">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className={labelCls}>Header line</label><input className={inputCls} maxLength={120} value={d.headerText} onChange={(e) => upd({ headerText: e.target.value })} placeholder="e.g. GST registered · MSME certified" /></div>
                <div><label className={labelCls}>Footer line</label><input className={inputCls} maxLength={160} value={d.footerText} onChange={(e) => upd({ footerText: e.target.value })} /></div>
                <div><label className={labelCls}>Watermark text</label><input className={inputCls} maxLength={24} value={d.watermark} onChange={(e) => upd({ watermark: e.target.value })} placeholder="e.g. ORIGINAL" /></div>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <ImageField label="Logo" value={logo} onChange={(v) => { setDirty(true); setLogo(v); }} />
                <ImageField label="Signature" value={signature} onChange={(v) => { setDirty(true); setSignature(v); }} max={420} />
              </div>
            </Step>
          </>
        )}

        <div className="sticky bottom-[76px] z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white/92 p-2.5 shadow-lift backdrop-blur-xl lg:bottom-3">
          <button onClick={save} disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-[13.5px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-95 disabled:opacity-60">{busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save as my default</button>
          {!fixed ? <button onClick={() => { setDirty(true); setD(presetDesign(d.template)); }} className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold hover:bg-mist"><RotateCcw className="size-4" /> Reset design</button> : null}
          {dirty ? <span className="text-[12.5px] text-muted">Unsaved changes</span> : null}
        </div>
      </div>

      <aside className="lg:sticky lg:top-20">
        <div className="mb-2 flex items-center justify-between px-1"><p className="eyebrow text-brand">Live preview</p><p className="text-[12px] text-muted">Sample bill</p></div>
        <div className="overflow-hidden rounded-xl border border-line bg-[#eef1f6] p-2"><Fit><InvoiceDoc data={data} design={d} qr={qr} skyFonts={skyFonts} /></Fit></div>
      </aside>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Download, FileText, Palette, Printer, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import { saveCardDesignAction } from "../actions";
import { CARD_FONTS, CARD_PRESETS, CARD_SHOW, CARD_TEMPLATES, DEFAULT_CARD, type CardDesign, type CardShowKey } from "../schemas";
import { cardPdf, cardPng, cardSvg, download, isPortrait, printCards, toDataUrl, type CardData } from "../idcard/render";
import { SwitchRow } from "./kit";

const SHOW_LABEL: Record<CardShowKey, string> = { photo: "Photo", memberId: "Member ID", rank: "Rank", joined: "Joined date", sponsor: "Sponsor", state: "State", qr: "Referral QR code", tagline: "Tagline", dob: "Date of birth", phone: "Phone number", email: "E-mail", signature: "Signature" };

export type CardInput = Omit<CardData, "avatar" | "banner" | "signature"> & { avatarUrl: string | null; bannerUrl: string | null; signatureUrl: string | null };

/** Loads the member's pictures as data: URLs (so the SVG, PNG and PDF can embed them) and returns the full CardData. */
export function useCardData(data: CardInput): CardData {
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const [g, setG] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void toDataUrl(data.avatarUrl).then((u) => live && setA(u));
    void toDataUrl(data.bannerUrl).then((u) => live && setB(u));
    void toDataUrl(data.signatureUrl).then((u) => live && setG(u));
    return () => {
      live = false;
    };
  }, [data.avatarUrl, data.bannerUrl, data.signatureUrl]);
  return useMemo(() => ({ ...data, avatar: a, banner: b, signature: g }), [data, a, b, g]);
}

export function IdCardStudio({ initial, data }: { initial: CardDesign; data: CardInput }) {
  const [d, setD] = useState<CardDesign>(initial);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const c = useCardData(data);
  const front = useMemo(() => cardSvg("front", d, c), [d, c]);
  const portrait = isPortrait(d);
  const back = useMemo(() => (portrait ? null : cardSvg("back", d, c)), [d, c, portrait]);
  const pages = [front, ...(back ? [back] : [])];
  const set = (patch: Partial<CardDesign>) => setD((x) => ({ ...x, ...patch }));
  const file = `sky-brand-id-${data.memberId}`;

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    setNote(null);
    try {
      await fn();
    } catch {
      setNote("That export didn't work in this browser. Try again or use Chrome / Safari.");
    } finally {
      setBusy(null);
    }
  };

  const controls = (
    <div className="space-y-5 p-5 lg:p-0">
      <div>
        <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">Template</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
          {CARD_TEMPLATES.map(([k, l], i) => (
            <button key={k} type="button" onClick={() => set({ template: k })} aria-pressed={d.template === k} className={cn("rounded-xl p-1 text-center ring-2 transition", d.template === k ? "ring-brand" : "ring-transparent hover:ring-line")}>
              <span className="block h-14 overflow-hidden rounded-lg [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: cardSvg("front", { ...d, template: k, show: { ...d.show, photo: false, qr: false, tagline: false, signature: false } }, { ...c, avatar: null, banner: null }, `t${i}`) }} />
              <span className="mt-1 block text-[11px] font-semibold">{l}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">Colours</p>
        <div className="flex flex-wrap gap-2">
          {CARD_PRESETS.map(([n, a, b]) => (
            <button key={n} type="button" title={n} aria-label={n} onClick={() => set({ c1: a, c2: b })} className={cn("size-9 rounded-full ring-2 ring-offset-2 transition", d.c1 === a && d.c2 === b ? "ring-ink" : "ring-transparent")} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} />
          ))}
        </div>
        <div className="mt-3 flex gap-3">
          {(["c1", "c2"] as const).map((k) => (
            <label key={k} className="flex items-center gap-2 text-[13px] font-medium">
              <input type="color" value={d[k]} onChange={(e) => set({ [k]: e.target.value })} className="size-9 cursor-pointer rounded-lg border border-line bg-white p-0.5" aria-label={k === "c1" ? "Main colour" : "Second colour"} />
              {k === "c1" ? "Main" : "Second"}
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <label className="block text-[13px] font-medium">
          Font
          <select value={d.font} onChange={(e) => set({ font: e.target.value })} className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 text-[15px]">
            {CARD_FONTS.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </label>
        <label className="block text-[13px] font-medium">
          Your tagline
          <Input className="mt-1.5" value={d.tagline} maxLength={60} onChange={(e) => set({ tagline: e.target.value })} placeholder="One world. Many possibilities." />
        </label>
      </div>
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-wider text-faint">Show on card</p>
        <div className="divide-y divide-line">
          {CARD_SHOW.map((k) => (
            <SwitchRow key={k} label={SHOW_LABEL[k]} checked={d.show[k]} onChange={(v) => set({ show: { ...d.show, [k]: v } })} />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={saving}
          onClick={() => startSave(async () => setNote((await saveCardDesignAction(d))?.message ?? "Saved"))}
        >
          <Save className="size-4" /> {saving ? "Saving…" : "Save my design"}
        </Button>
        <Button variant="outline" onClick={() => setD(DEFAULT_CARD)}>
          <RotateCcw className="size-4" /> Reset
        </Button>
      </div>
    </div>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5">
        <div className="rounded-3xl bg-white p-5 text-ink sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold">Your member ID card</h2>
              <p className="text-[13px] text-muted">Front and back, exactly as it downloads. Change anything and the preview updates.</p>
            </div>
            <Button variant="outline" className="lg:hidden" onClick={() => setOpen(true)}>
              <Palette className="size-4" /> Customise
            </Button>
          </div>
          <div className={cn("grid gap-4", portrait ? "mx-auto max-w-[270px]" : "md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2")}>
            {([["Front", front], ...(back ? [["Back", back]] : [])] as [string, string][]).map(([l, svg]) => (
              <figure key={l}>
                <div className="overflow-hidden rounded-[20px] shadow-lift [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
                <figcaption className="mt-1.5 text-center text-[12px] font-semibold uppercase tracking-wider text-faint">{l}</figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button disabled={!!busy} onClick={() => run("pf", async () => download(await cardPng(front), `${file}-front.png`))}>
              <Download className="size-4" /> {busy === "pf" ? "Preparing…" : back ? "Front PNG" : "Download PNG"}
            </Button>
            {back && (
              <Button disabled={!!busy} onClick={() => run("pb", async () => download(await cardPng(back), `${file}-back.png`))}>
                <Download className="size-4" /> {busy === "pb" ? "Preparing…" : "Back PNG"}
              </Button>
            )}
            <Button variant="dark" disabled={!!busy} onClick={() => run("pdf", async () => download(await cardPdf(pages), `${file}.pdf`))}>
              <FileText className="size-4" /> {busy === "pdf" ? "Preparing…" : "PDF (print size)"}
            </Button>
            <Button variant="outline" disabled={!!busy} onClick={() => run("pr", () => printCards(pages))}>
              <Printer className="size-4" /> Print
            </Button>
          </div>
          {note && <p className="mt-3 text-[13px] font-semibold text-brand" role="status">{note}</p>}
        </div>
      </div>
      <aside className="hidden h-fit rounded-3xl bg-white p-6 text-ink lg:block">
        <h3 className="mb-4 font-display text-lg font-bold">Make it yours</h3>
        {controls}
      </aside>
      <Sheet open={open} onClose={() => setOpen(false)} title="Make it yours">
        {controls}
      </Sheet>
    </div>
  );
}

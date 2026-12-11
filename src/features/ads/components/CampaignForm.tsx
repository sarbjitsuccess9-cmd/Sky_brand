"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ImagePlus, Info, Video } from "lucide-react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import type { ActionResult } from "@/features/admin/types";
import { cn } from "@/lib/utils";
import { AdCard } from "./AdCard";
import { MODEL_LABEL, MODEL_NAME, PLAN_TIERS, PRICE_MODELS, VIEWER_LABEL, VIEWER_ROLES, parseTargeting, type AdFormat, type CampaignRow, type SlotRow } from "../types";

const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export type Skin = "engine" | "seller" | "admin";
export const skinClass = (skin: Skin) =>
  skin === "seller"
    ? { input: "ph-input", card: "ph-card", muted: "ph-muted", strong: "ph-strong", label: "ph-label", soft: "ph-card" }
    : {
        input: "h-10 w-full rounded-xl border border-line bg-white px-3 text-[14px] text-ink outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10",
        card: "rounded-2xl border border-line bg-white",
        muted: "text-muted",
        strong: "text-ink",
        label: "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint",
        soft: "rounded-2xl border border-line bg-mist/50",
      };

type Props = {
  skin: Skin;
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult & { id?: number }>;
  slots: SlotRow[];
  videos: { path: string; poster: string; label: string }[];
  products: { id: number; name: string }[];
  categories: { id: number; name: string }[];
  canPromoteBrand: boolean;
  staff?: boolean;
  advertiserId?: number;
  initial?: CampaignRow | null;
  balance?: number;
  minBudget: number;
  minDaily: number;
  /** Where to go after saving (relative URL). */
  next?: string;
};

export function CampaignForm({ skin, action, slots, videos, products, categories, canPromoteBrand, staff, advertiserId, initial, balance, minBudget, minDaily, next }: Props) {
  const k = skinClass(skin);
  const router = useRouter();
  const today = new Date().toLocaleDateString("en-CA");
  const t = useMemo(() => parseTargeting(initial?.targeting), [initial]);
  const [slotKey, setSlotKey] = useState(initial?.slot_key ?? slots[0]?.slot_key ?? "");
  const slot = slots.find((s) => s.slot_key === slotKey) ?? slots[0];
  const formats = (slot?.formats ?? "image,text").split(",") as AdFormat[];
  const [format, setFormat] = useState<AdFormat>(initial?.format ?? "image");
  const fmt = formats.includes(format) ? format : formats[0]!;
  const [headline, setHeadline] = useState(initial?.headline ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [cta, setCta] = useState(initial?.cta_label ?? "Learn more");
  const [preview, setPreview] = useState<string | null>(initial?.image_path ?? null);
  const [video, setVideo] = useState(initial?.video_path ?? videos[0]?.path ?? "");
  const [promote, setPromote] = useState<"none" | "brand" | "product">(initial?.target_type ?? (products.length ? "product" : "none"));
  const [budget, setBudget] = useState(initial?.budget_total ?? 3000);
  const [daily, setDaily] = useState(initial?.daily_budget ?? 500);
  const model = (staff && initial?.price_model) || slot?.price_model || "cpm";
  const rate = Number(initial && initial.slot_key === slotKey ? initial.rate : slot?.price ?? 0);
  const clip = videos.find((v) => v.path === video);
  const est = !slot || !rate ? "" : model === "cpm" ? `about ${Math.round((budget / rate) * 1000).toLocaleString("en-IN")} views` : model === "cpc" ? `about ${Math.floor(budget / rate).toLocaleString("en-IN")} clicks` : `about ${Math.floor(budget / rate)} days on this spot`;
  const cannotSubmit = !staff && typeof balance === "number" && balance < Math.min(daily, budget);

  return (
    <ActionForm action={action} onSuccess={() => (next ? router.push(next) : router.refresh())} className="grid gap-5 lg:grid-cols-[1fr_340px]">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      {advertiserId ? <input type="hidden" name="advertiser_id" value={advertiserId} /> : null}
      <div className="min-w-0 space-y-5">
        <div>
          <label className={k.label} htmlFor="c-name">Campaign name (only you see it)</label>
          <input id="c-name" name="name" required minLength={3} maxLength={160} defaultValue={initial?.name} placeholder="e.g. Diwali lamps — home page" className={k.input} />
        </div>

        <fieldset>
          <legend className={k.label}>Where should it appear?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {slots.map((s) => (
              <label key={s.slot_key} className={cn("flex cursor-pointer items-start gap-3 p-3 transition", k.card, slotKey === s.slot_key ? "ring-2 ring-brand" : "hover:border-brand/40")}>
                <input type="radio" name="slot_key" value={s.slot_key} checked={slotKey === s.slot_key} onChange={() => setSlotKey(s.slot_key)} className="mt-1" />
                <span className="min-w-0">
                  <span className={cn("block text-[14px] font-bold", k.strong)}>{s.label}</span>
                  <span className={cn("block text-[12px]", k.muted)}>{s.location || s.description}</span>
                  <span className="mt-1 block text-[12px] font-bold text-brand">{inr(Number(s.price))} {MODEL_LABEL[s.price_model]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className={k.label}>Ad format</legend>
          <div className="flex flex-wrap gap-2">
            {formats.map((f) => (
              <label key={f} className={cn("inline-flex cursor-pointer items-center gap-2 px-3.5 py-2 text-[13px] font-semibold", k.card, fmt === f && "ring-2 ring-brand")}>
                <input type="radio" name="format" value={f} checked={fmt === f} onChange={() => setFormat(f)} /> {f === "image" ? "Image" : f === "video" ? "Video" : "Text only"}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={k.label} htmlFor="c-head">Headline</label>
            <input id="c-head" name="headline" required minLength={4} maxLength={120} value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="One clear promise, in plain words" className={k.input} />
          </div>
          <div className="sm:col-span-2">
            <label className={k.label} htmlFor="c-body">A line of detail (optional)</label>
            <textarea id="c-body" name="body" maxLength={240} rows={2} value={body} onChange={(e) => setBody(e.target.value)} className={cn(k.input, "h-auto py-2")} />
            <p className={cn("mt-1 text-[11.5px]", k.muted)}>Don’t put phone numbers or e-mails here — customers reach you through Sky Brand chat.</p>
          </div>
          <div>
            <label className={k.label} htmlFor="c-cta">Button text</label>
            <input id="c-cta" name="cta_label" maxLength={30} value={cta} onChange={(e) => setCta(e.target.value)} className={k.input} />
          </div>
          <div>
            <label className={k.label} htmlFor="c-link">Where the button leads</label>
            <input id="c-link" name="link_url" maxLength={255} defaultValue={initial?.link_url} placeholder="/store/your-shop or https://…" className={k.input} />
          </div>
        </div>

        {fmt === "image" && (
          <div>
            <label className={k.label}>Image {slot ? `(about ${slot.width}×${slot.height})` : ""}</label>
            <label className={cn("flex cursor-pointer items-center gap-3 border-dashed p-3 text-[13px]", k.soft)}>
              <ImagePlus className="size-5 text-brand" aria-hidden />
              <span className={k.muted}>JPG, PNG or WebP up to 10 MB{promote === "product" ? " — leave empty to use the product photo" : ""}</span>
              <input type="file" name="image" accept="image/*" className="ml-auto max-w-[180px] text-[12px]" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPreview(URL.createObjectURL(f)); }} />
            </label>
          </div>
        )}
        {fmt === "video" && (
          <div>
            <label className={k.label}>Clip</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {videos.map((v) => (
                <label key={v.path} className={cn("relative cursor-pointer overflow-hidden", k.card, video === v.path && "ring-2 ring-brand")}>
                  <input type="radio" name="video_path" value={v.path} checked={video === v.path} onChange={() => setVideo(v.path)} className="absolute left-2 top-2 z-10" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={v.poster} alt="" className="aspect-video w-full object-cover" />
                  <span className={cn("flex items-center gap-1 px-2 py-1.5 text-[12px] font-semibold", k.strong)}><Video className="size-3" aria-hidden /> {v.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className={k.label}>What are you promoting?</label>
          <div className="flex flex-wrap gap-2">
            {(canPromoteBrand ? (["brand", "product", "none"] as const) : (["product", "none"] as const)).map((o) => (
              <label key={o} className={cn("inline-flex cursor-pointer items-center gap-2 px-3.5 py-2 text-[13px] font-semibold", k.card, promote === o && "ring-2 ring-brand")}>
                <input type="radio" name="promote" value={o} checked={promote === o} onChange={() => setPromote(o)} /> {o === "brand" ? "My business" : o === "product" ? "One product" : "Something else"}
              </label>
            ))}
          </div>
          {promote === "product" &&
            (products.length ? (
              <select name="product_id" defaultValue={initial?.target_type === "product" ? initial.target_id : products[0]?.id} className={cn(k.input, "mt-2")}>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            ) : (
              <input name="product_id" inputMode="numeric" defaultValue={initial?.target_type === "product" ? initial.target_id : ""} placeholder="Product id (optional)" className={cn(k.input, "mt-2")} />
            ))}
          <p className={cn("mt-1 text-[11.5px]", k.muted)}>If it already has a highlight on the same spot we won’t show both, so you never pay twice for the same eyes.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={k.label} htmlFor="c-budget">Total budget (₹)</label>
            <input id="c-budget" name="budget_total" type="number" min={minBudget} step="1" required value={budget} onChange={(e) => setBudget(Number(e.target.value))} className={k.input} />
          </div>
          <div>
            <label className={k.label} htmlFor="c-daily">Daily budget (₹)</label>
            <input id="c-daily" name="daily_budget" type="number" min={minDaily} step="1" required value={daily} onChange={(e) => setDaily(Number(e.target.value))} className={k.input} />
          </div>
          <div>
            <label className={k.label} htmlFor="c-start">Starts</label>
            <input id="c-start" name="start_date" type="date" min={initial ? undefined : today} defaultValue={initial?.start_date ? String(initial.start_date).slice(0, 10) : today} className={k.input} />
          </div>
          <div>
            <label className={k.label} htmlFor="c-end">Ends (optional)</label>
            <input id="c-end" name="end_date" type="date" min={today} defaultValue={initial?.end_date ? String(initial.end_date).slice(0, 10) : ""} className={k.input} />
          </div>
          <div>
            <label className={k.label} htmlFor="c-freq">Views per person a day</label>
            <select id="c-freq" name="freq_cap" defaultValue={initial?.freq_cap ?? 3} className={k.input}>
              {[1, 2, 3, 5, 8, 0].map((n) => <option key={n} value={n}>{n === 0 ? "No limit" : `${n} at most`}</option>)}
            </select>
          </div>
          {staff && (
            <>
              <div>
                <label className={k.label} htmlFor="c-model">Pricing</label>
                <select id="c-model" name="price_model" defaultValue={initial?.price_model ?? slot?.price_model} className={k.input}>{PRICE_MODELS.map((m) => <option key={m} value={m}>{MODEL_NAME[m]}</option>)}</select>
              </div>
              <div>
                <label className={k.label} htmlFor="c-rate">Rate (₹) — blank = place price</label>
                <input id="c-rate" name="rate" type="number" step="0.01" min="0" defaultValue={initial?.rate ?? ""} placeholder={slot ? String(slot.price) : ""} className={k.input} />
              </div>
            </>
          )}
        </div>
        <p className={cn("flex items-start gap-2 p-3 text-[12.5px]", k.soft, k.muted)}>
          <Info className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
          <span>
            {slot ? `${slot.label}: ${inr(rate)} ${MODEL_LABEL[model]}. ` : ""}Your {inr(budget)} buys {est || "—"}. You only pay for what really happens, never above the budget.
          </span>
        </p>

        <details className={cn("p-4", k.card)}>
          <summary className={cn("cursor-pointer text-[14px] font-bold", k.strong)}>Who should see it? <span className={cn("font-normal", k.muted)}>(optional — empty means everyone)</span></summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={k.label}>Searches & pages about… (comma separated)</label>
              <input name="t_keywords" defaultValue={t.keywords?.join(", ")} placeholder="desk lamp, home decor" className={k.input} />
            </div>
            <div>
              <label className={k.label}>States</label>
              <input name="t_states" defaultValue={t.states?.join(", ")} placeholder="maharashtra, karnataka" className={k.input} />
            </div>
            <div>
              <label className={k.label}>Cities</label>
              <input name="t_cities" defaultValue={t.cities?.join(", ")} placeholder="pune, mumbai" className={k.input} />
            </div>
            <div className="sm:col-span-2">
              <label className={k.label}>Categories (hold Ctrl / ⌘ to pick several)</label>
              <select name="t_categories" multiple defaultValue={(t.categories ?? []).map(String)} className={cn(k.input, "h-28 py-1")}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <span className={k.label}>Who is looking</span>
              <div className="space-y-1">
                {VIEWER_ROLES.map((r) => <label key={r} className={cn("flex items-center gap-2 text-[13px]", k.strong)}><input type="checkbox" name="t_roles" value={r} defaultChecked={t.roles?.includes(r)} /> {VIEWER_LABEL[r]}</label>)}
              </div>
            </div>
            <div>
              <span className={k.label}>Their plan (entrepreneurs)</span>
              <div className="space-y-1">
                {PLAN_TIERS.map((p) => <label key={p} className={cn("flex items-center gap-2 text-[13px] capitalize", k.strong)}><input type="checkbox" name="t_plans" value={p} defaultChecked={t.plans?.includes(p)} /> {p}</label>)}
              </div>
            </div>
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton name="intent" value="draft" variant="outline">Save draft</SubmitButton>
          {staff ? (
            <>
              <SubmitButton name="intent" value="submit" variant="dark">Save to review queue</SubmitButton>
              <SubmitButton name="intent" value="approve">Save &amp; approve now</SubmitButton>
            </>
          ) : (
            <SubmitButton name="intent" value="submit">{initial && initial.status === "approved" ? "Save & send for review again" : "Send for review"}</SubmitButton>
          )}
          {cannotSubmit && <span className="text-[12.5px] font-medium text-warn">Wallet is {inr(balance ?? 0)} — add at least {inr(Math.min(daily, budget))} first.</span>}
        </div>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <p className={cn("text-[11px] font-semibold uppercase tracking-wider", k.muted)}>Live preview</p>
        <AdCard ad={{ format: fmt, headline: headline || "Your headline appears here", body, cta, image: preview ?? (fmt === "video" ? clip?.poster : null), video: fmt === "video" ? video : null, advertiser: "Your business", w: slot?.width, h: slot?.height }} />
        <p className={cn("text-[12px]", k.muted)}>Every ad is labelled “Sponsored”. Ads are checked by our team before they show — usually within a working day.</p>
      </aside>
    </ActionForm>
  );
}

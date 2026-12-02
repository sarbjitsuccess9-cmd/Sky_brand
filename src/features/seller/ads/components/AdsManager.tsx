"use client";

import { useActionState, useRef, useState } from "react";
import { ImagePlus, Megaphone, Pause, Play, Square, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { Field } from "../../ui/kit";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { createCampaignAction, setCampaignStatusAction } from "../actions";
import type { AdPlacement, AdStatus, AdType } from "../queries";
import type { ProductOption } from "../products";

type Opt<T> = { value: T; label: string; hint: string; cpc?: number };

/** Create-a-campaign form with visual pickers for type, placement, product and clip. */
export function CreateCampaign({
  products,
  types,
  placements,
  videos,
}: {
  products: ProductOption[];
  types: Opt<AdType>[];
  placements: Opt<AdPlacement>[];
  videos: { path: string; poster: string; label: string }[];
}) {
  const [state, action] = useActionState(createCampaignAction, undefined);
  const form = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<AdType>("banner");
  const [placement, setPlacement] = useState<AdPlacement>("home");
  const [productId, setProductId] = useState<number>(products[0]?.id ?? 0);
  const [video, setVideo] = useState(videos[0]?.path ?? "");
  const [preview, setPreview] = useState<string | null>(null);
  const [headline, setHeadline] = useState("");
  const [budget, setBudget] = useState(3000);
  const [cap, setCap] = useState(300);
  useActionToast(state, () => {
    form.current?.reset();
    setPreview(null);
    setHeadline("");
  });

  const product = products.find((p) => p.id === productId);
  const clip = videos.find((v) => v.path === video);
  const cpc = types.find((t) => t.value === type)?.cpc ?? 4;
  const today = new Date().toLocaleDateString("en-CA");

  return (
    <form ref={form} action={action} className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <div className="space-y-5">
        <Field label="Campaign name">
          <input name="name" required minLength={3} maxLength={160} className="ph-input" placeholder="e.g. Diwali lamps — home page" />
        </Field>

        <div>
          <span className="ph-label">Ad format</span>
          <div className="grid gap-2 sm:grid-cols-3">
            {types.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setType(t.value)}
                className={cn("ph-card ph-hover p-3 text-left transition", type === t.value && "ring-2")}
                style={type === t.value ? { borderColor: "var(--phoenix-primary)", boxShadow: "0 0 0 3px rgba(var(--phoenix-primary-rgb),.15)" } : undefined}
              >
                <span className="ph-strong flex items-center gap-2 text-[14px] font-extrabold">
                  {t.value === "video" ? <Video className="size-4" /> : <Megaphone className="size-4" />} {t.label}
                </span>
                <span className="ph-muted mt-1 block text-[12px]">{t.hint}</span>
                <span className="ph-primary mt-1 block text-[11px] font-bold">₹{t.cpc} per click</span>
              </button>
            ))}
          </div>
          <input type="hidden" name="type" value={type} />
        </div>

        <div>
          <span className="ph-label">Where it runs</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {placements.map((p) => (
              <label key={p.value} className="ph-card ph-hover flex cursor-pointer items-start gap-3 p-3">
                <input type="radio" name="placement" value={p.value} checked={placement === p.value} onChange={() => setPlacement(p.value)} className="mt-1" />
                <span>
                  <span className="ph-strong block text-[13.5px] font-bold">{p.label}</span>
                  <span className="ph-muted block text-[12px]">{p.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Product to promote" hint="Clicks go to this product unless you add a link.">
            <select name="product_id" className="ph-input" value={productId} onChange={(e) => setProductId(Number(e.target.value))}>
              <option value={0}>No product (use a link)</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Headline">
            <input name="headline" maxLength={160} className="ph-input" placeholder="Hand-made lamps · Free delivery" value={headline} onChange={(e) => setHeadline(e.target.value)} />
          </Field>
        </div>

        {type === "video" ? (
          <div>
            <span className="ph-label">Clip</span>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {videos.map((v) => (
                <button
                  key={v.path}
                  type="button"
                  onClick={() => setVideo(v.path)}
                  className="group relative aspect-video overflow-hidden rounded-xl"
                  style={video === v.path ? { outline: "3px solid var(--phoenix-primary)", outlineOffset: 2 } : undefined}
                  title={v.label}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={v.poster} alt={v.label} className="size-full object-cover transition group-hover:scale-105" />
                </button>
              ))}
            </div>
            <input type="hidden" name="video_path" value={video} />
          </div>
        ) : (
          <Field label="Ad image (optional)" hint="JPG/PNG/WebP up to 10 MB. Leave empty to use the product photo.">
            <label className="ph-input flex cursor-pointer items-center gap-2" style={{ height: "auto", padding: "0.6rem 0.8rem" }}>
              <ImagePlus className="ph-primary size-4" />
              <span className="ph-muted text-[13px]">{preview ? "Image chosen — tap to change" : "Choose an image"}</span>
              <input
                type="file"
                name="image"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setPreview(f ? URL.createObjectURL(f) : null);
                }}
              />
            </label>
          </Field>
        )}

        <Field label="Destination link (optional)" hint="A page on Sky Brand (/store/your-shop) or an https:// link.">
          <input name="link_url" maxLength={255} className="ph-input" placeholder="/store/your-shop" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Total budget · ₹${budget.toLocaleString("en-IN")}`}>
            <input type="range" min={500} max={50000} step={500} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full accent-[var(--phoenix-primary)]" />
            <input type="hidden" name="budget" value={budget} />
          </Field>
          <Field label={`Daily cap · ₹${cap.toLocaleString("en-IN")}`}>
            <input type="range" min={50} max={Math.max(100, Math.min(5000, budget))} step={50} value={Math.min(cap, budget)} onChange={(e) => setCap(Number(e.target.value))} className="w-full accent-[var(--phoenix-primary)]" />
            <input type="hidden" name="daily_cap" value={Math.min(cap, budget)} />
          </Field>
          <Field label="Start">
            <input type="date" name="start_date" min={today} defaultValue={today} required className="ph-input" />
          </Field>
          <Field label="End (optional)">
            <input type="date" name="end_date" min={today} className="ph-input" />
          </Field>
        </div>
      </div>

      {/* Live preview */}
      <aside className="space-y-3">
        <span className="ph-label">Preview</span>
        <div className="relative aspect-[16/10] overflow-hidden rounded-2xl" style={{ background: "var(--phoenix-gray-100)" }}>
          {type === "video" && clip ? (
            <video key={clip.path} src={clip.path} poster={clip.poster} autoPlay muted loop playsInline className="size-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview ?? product?.image ?? "/media/banners/banner-product-pedestal.jpg"} alt="" className="size-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-black">Ad</span>
          <p className="absolute inset-x-3 bottom-3 text-[15px] font-extrabold leading-tight text-white">{headline || product?.name || "Your headline here"}</p>
        </div>
        <div className="ph-card space-y-1.5 p-3 text-[12.5px]">
          <p className="flex justify-between">
            <span className="ph-muted">Cost per click</span> <b className="ph-strong">₹{cpc}</b>
          </p>
          <p className="flex justify-between">
            <span className="ph-muted">Up to clicks / day</span> <b className="ph-strong">{Math.floor(Math.min(cap, budget) / cpc)}</b>
          </p>
          <p className="flex justify-between">
            <span className="ph-muted">Total clicks</span> <b className="ph-strong">≈ {Math.floor(budget / cpc).toLocaleString("en-IN")}</b>
          </p>
        </div>
        <SubmitBtn className="w-full" size="lg">
          <Megaphone className="size-4" /> Launch ad
        </SubmitBtn>
        <p className="ph-muted text-[11.5px]">You only pay for clicks. Pause any time — paused ads cost nothing.</p>
      </aside>
    </form>
  );
}

/** Pause / resume / end buttons for one campaign. */
export function CampaignControls({ id, status }: { id: number; status: AdStatus }) {
  const [state, action] = useActionState(setCampaignStatusAction, undefined);
  useActionToast(state);
  if (status === "ended") return <span className="ph-faint text-[12px]">Finished</span>;
  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      {status === "active" ? (
        <SubmitBtn variant="soft-warning" size="sm" name="to" value="paused">
          <Pause className="size-3.5" /> Pause
        </SubmitBtn>
      ) : (
        <SubmitBtn variant="soft-success" size="sm" name="to" value="active">
          <Play className="size-3.5" /> Resume
        </SubmitBtn>
      )}
      <SubmitBtn variant="ghost" size="sm" name="to" value="ended" confirm="End this campaign? It can't be restarted.">
        <Square className="size-3.5" />
        <span className="sr-only">End</span>
      </SubmitBtn>
    </form>
  );
}


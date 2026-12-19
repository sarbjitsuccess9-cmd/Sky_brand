"use client";

import { shrinkAll } from "@/lib/imageShrink";
import { useActionState, useEffect, useRef, useState } from "react";
import { Boxes, Clock3, ImagePlus, IndianRupee, Percent, Sparkles, X } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { resolveImage } from "@/lib/media";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card, Field } from "../../ui/kit";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { saveProductAction } from "../actions";
import type { ProductChannel } from "../queries";

type Initial = {
  id?: number;
  name?: string;
  headline?: string | null;
  category_id?: number | null;
  price?: string;
  reg_price?: string;
  cost_price?: number | null;
  stock?: string;
  tax?: string;
  pack_name?: string;
  pack_info?: string;
  sku?: string;
  tags?: string;
  description?: string;
  warranty?: string | null;
  status?: number;
  delivery_free?: number;
  images?: { id: number; image_url: string }[];
};

/** Create / edit a product. Photos preview instantly; profit and discount update as you type. */
export function ProductForm({
  initial = {},
  categories,
  taxRates,
  sellerRole = "retailer",
  channel,
}: {
  initial?: Initial;
  categories: { id: number; name: string }[];
  taxRates: string[];
  sellerRole?: "vendor" | "retailer";
  channel?: ProductChannel | null;
}) {
  const [state, action] = useActionState(saveProductAction, undefined);
  // B2B sellers choose where it sells: B2B (MOQ) or an MLM special (commission mandatory). Retail sellers stay retail.
  const [ch, setCh] = useState<"b2b" | "mlm_special">(channel?.channel === "mlm_special" ? "mlm_special" : "b2b");
  useActionToast(state);
  const [live, setLive] = useState(initial.status === undefined ? true : Number(initial.status) === 1);
  const [freeDelivery, setFreeDelivery] = useState(Number(initial.delivery_free ?? 0) === 1);
  const [price, setPrice] = useState(initial.price ?? "");
  const [mrp, setMrp] = useState(initial.reg_price ?? "");
  const [cost, setCost] = useState(initial.cost_price === null || initial.cost_price === undefined ? "" : String(initial.cost_price));
  const [removed, setRemoved] = useState<number[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const p = Number(price) || 0;
  const m = Number(mrp) || 0;
  const c = cost === "" ? null : Number(cost) || 0;
  const discount = m > p && p > 0 ? Math.round(((m - p) / m) * 100) : 0;
  const margin = c !== null && p > 0 ? p - c : null;
  const existing = (initial.images ?? []).filter((i) => !removed.includes(i.id));

  return (
    <form action={action} className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      {removed.map((id) => (
        <input key={id} type="hidden" name="remove_image" value={id} />
      ))}
      <div className="space-y-4">
        <Card title="What are you selling?" subtitle="A clear name and one-line promise help buyers decide in seconds.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Product name" className="sm:col-span-2">
              <input name="name" required minLength={2} maxLength={200} defaultValue={initial.name} className="ph-input" placeholder="e.g. Handblock Cotton Kurta" />
            </Field>
            <Field label="One-line highlight" hint="Shown under the name in search results." className="sm:col-span-2">
              <input name="headline" maxLength={150} defaultValue={initial.headline ?? ""} className="ph-input" placeholder="e.g. Jaipur print, breathable, pre-washed" />
            </Field>
            <Field label="Category">
              <select name="category_id" defaultValue={initial.category_id ?? ""} className="ph-input">
                <option value="">Choose a category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="SKU" hint="Leave blank and we'll create one.">
              <input name="sku" maxLength={60} defaultValue={initial.sku && initial.sku !== "0" ? initial.sku : ""} className="ph-input" placeholder="Your own code" />
            </Field>
            <Field label="Description" className="sm:col-span-2">
              <textarea name="description" rows={5} maxLength={8000} defaultValue={initial.description ?? ""} className="ph-input" placeholder="Material, size, what's in the box, care instructions…" />
            </Field>
            <Field label="Search tags" hint="Comma separated — how buyers search for it." className="sm:col-span-2">
              <input name="tags" maxLength={250} defaultValue={initial.tags ?? ""} className="ph-input" placeholder="kurta, cotton, ethnic wear" />
            </Field>
          </div>
        </Card>

        <Card title="Photos" subtitle="Up to 8 photos. The first one is your cover.">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {existing.map((img, i) => (
              <div key={img.id} className="group relative aspect-square overflow-hidden rounded-2xl" style={{ background: "var(--phoenix-gray-100)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={resolveImage(img.image_url)} alt="" className="size-full object-cover" />
                {i === 0 && <span className="ph-badge ph-badge-primary ph-badge-solid absolute left-1.5 top-1.5">Cover</span>}
                <button
                  type="button"
                  onClick={() => setRemoved((r) => [...r, img.id])}
                  className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
                  aria-label="Remove photo"
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
            {previews.map((src) => (
              <div key={src} className="relative aspect-square overflow-hidden rounded-2xl ring-2" style={{ ["--tw-ring-color" as string]: "var(--phoenix-primary)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="size-full object-cover" />
                <span className="ph-badge ph-badge-success ph-badge-solid absolute left-1.5 top-1.5">New</span>
              </div>
            ))}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="ph-muted grid aspect-square place-items-center rounded-2xl border-2 border-dashed text-[12px] font-bold transition hover:text-[var(--phoenix-primary)]"
              style={{ borderColor: "var(--phoenix-gray-300)" }}
            >
              <span className="flex flex-col items-center gap-1">
                <ImagePlus className="size-6" /> {previews.length ? "Change new" : "Add photos"}
              </span>
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            name="images"
            multiple
            accept="image/png,image/jpeg,image/webp,image/heic"
            className="sr-only"
            onChange={async (e) => {
              const input = e.target;
              const shrunk = await shrinkAll(Array.from(input.files ?? []).slice(0, 8)); // phone photos are shrunk before they are sent
              try { const dt = new DataTransfer(); shrunk.forEach((f) => dt.items.add(f)); input.files = dt.files; } catch { /* keep the originals */ }
              setPreviews(Array.from(input.files ?? []).slice(0, 8).map((f) => URL.createObjectURL(f)));
            }}
          />
        </Card>

        <Card title="Pack & warranty">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Pack / unit">
              <input name="pack_name" maxLength={120} defaultValue={initial.pack_name ?? ""} className="ph-input" placeholder="1 pc, 10 kg sack, carton of 20" />
            </Field>
            <Field label="Pack details">
              <input name="pack_info" maxLength={250} defaultValue={initial.pack_info ?? ""} className="ph-input" placeholder="Size M · 480 g" />
            </Field>
            <Field label="Warranty">
              <input name="warranty" maxLength={150} defaultValue={initial.warranty && initial.warranty !== "0" ? initial.warranty : ""} className="ph-input" placeholder="e.g. 1 year" />
            </Field>
          </div>
        </Card>
      </div>

      <div className="space-y-4 lg:sticky lg:top-32 lg:self-start">
        <Card title="Price & stock">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Selling price (₹)">
              <input name="price" required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="ph-input" placeholder="1299" />
            </Field>
            <Field label="MRP (₹)">
              <input name="reg_price" inputMode="decimal" value={mrp} onChange={(e) => setMrp(e.target.value)} className="ph-input" placeholder="1999" />
            </Field>
            <Field label="Your cost (₹)" hint="Private — for profit.">
              <input name="cost_price" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} className="ph-input" placeholder="650" />
            </Field>
            <Field label="Stock (units)">
              <input name="stock" required inputMode="numeric" defaultValue={initial.stock ?? ""} className="ph-input" placeholder="50" />
            </Field>
            <Field label="GST rate" className="col-span-2">
              <select name="tax" defaultValue={initial.tax ?? "18"} className="ph-input">
                {taxRates.map((t) => (
                  <option key={t} value={t}>
                    {t}% GST
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-[12px]">
            <div className="ph-surface rounded-2xl p-3">
              <p className="ph-muted flex items-center gap-1 font-bold"><Percent className="size-3.5" /> Discount</p>
              <p className="ph-strong mt-1 text-[17px] font-extrabold">{discount ? `${discount}% off` : "—"}</p>
            </div>
            <div className="ph-surface rounded-2xl p-3">
              <p className="ph-muted flex items-center gap-1 font-bold"><IndianRupee className="size-3.5" /> Profit / unit</p>
              <p className={cn("mt-1 text-[17px] font-extrabold", margin !== null && margin < 0 ? "text-[var(--phoenix-danger)]" : "ph-strong")}>
                {margin === null ? "—" : formatINR(margin)}
              </p>
            </div>
          </div>
        </Card>

        {sellerRole === "vendor" && (
          <Card title="Where it sells">
            <input type="hidden" name="channel" value={ch} />
            <div className="grid grid-cols-2 gap-2">
              {([
                ["b2b", "B2B · bulk", "Businesses buy in MOQ; also offered for MLM repurchase.", Boxes],
                ["mlm_special", "MLM special", "Kits, combos or single items that pay network commission.", Sparkles],
              ] as const).map(([v, label, hint, Icon]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setCh(v)}
                  aria-pressed={ch === v}
                  className={cn("rounded-2xl border p-3 text-left transition", ch === v ? "border-[var(--phoenix-primary)] ring-2 ring-[rgba(var(--phoenix-primary-rgb),.2)]" : "ph-border")}
                >
                  <Icon className="size-4 text-[var(--phoenix-primary)]" />
                  <span className="ph-strong mt-1.5 block text-[13px] font-bold">{label}</span>
                  <span className="ph-muted block text-[11.5px] leading-snug">{hint}</span>
                </button>
              ))}
            </div>
            {ch === "b2b" ? (
              <Field label="Minimum order quantity (MOQ)" hint="Buyers can't order fewer units than this." className="mt-3">
                <input name="moq" required inputMode="numeric" defaultValue={channel?.moq ?? 10} className="ph-input" placeholder="10" />
              </Field>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Field label="Type" className="col-span-2">
                  <select name="mlm_kind" defaultValue={channel?.mlm_kind ?? "single"} className="ph-input">
                    <option value="single">Single product</option>
                    <option value="combo">Combo</option>
                    <option value="kit">Kit / starter pack</option>
                    <option value="service">Service</option>
                  </select>
                </Field>
                <Field label="Commission (₹)" hint="Required — paid into the network's 1:1 legs.">
                  <input name="mlm_commission" required inputMode="decimal" defaultValue={channel?.mlm_commission ?? ""} className="ph-input" placeholder="800" />
                </Field>
                <Field label="Joining bonus (₹)" hint="Optional — to the buyer's sponsor.">
                  <input name="mlm_direct_bonus" inputMode="decimal" defaultValue={channel?.mlm_direct_bonus ?? ""} className="ph-input" placeholder="0" />
                </Field>
                <p className="ph-muted col-span-2 flex items-start gap-1.5 text-[12px]">
                  <Clock3 className="mt-0.5 size-3.5 shrink-0" />
                  {channel?.channel === "mlm_special" && Number(channel.approved) === 1
                    ? "Approved — live in the marketplace and the network shop. Changing the commission sends it for approval again."
                    : "Sky Brand approves MLM specials before they go live (usually within a day). No MOQ — sold as single units, combos or kits."}
                </p>
              </div>
            )}
          </Card>
        )}

        <Card title="Visibility">
          <div className="space-y-4 [--lq-checked:var(--phoenix-success)]">
            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="ph-strong block text-[13.5px] font-bold">{live ? "Live in the marketplace" : "Hidden from buyers"}</span>
                <span className="ph-muted block text-[12px]">Hide it anytime without deleting.</span>
              </span>
              <LiquidToggle checked={live} onChange={setLive} label="Product is live" name="status" />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="ph-strong block text-[13.5px] font-bold">Free delivery</span>
                <span className="ph-muted block text-[12px]">Otherwise your courier charges apply.</span>
              </span>
              <LiquidToggle checked={freeDelivery} onChange={setFreeDelivery} label="Free delivery" name="delivery_free" />
            </label>
          </div>
          {state?.error && <p className="mt-3 rounded-xl px-3 py-2 text-[12.5px] font-semibold" style={{ background: "rgba(var(--phoenix-danger-rgb), .1)", color: "var(--phoenix-danger)" }}>{state.error}</p>}
          <SubmitBtn className="mt-4 w-full" size="lg">
            {initial.id ? "Save changes" : "Put it on sale"}
          </SubmitBtn>
        </Card>
      </div>
    </form>
  );
}

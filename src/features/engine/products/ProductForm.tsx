"use client";

import { shrinkAll } from "@/lib/imageShrink";
import { useActionState, useEffect, useRef, useState } from "react";
import { ImagePlus, Sparkles, Trash2, X } from "lucide-react";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { discountPercent, formatINR, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { saveProductAction } from "./actions";
import { BillingCycleFields } from "@/features/sales/components/BillingCycleFields";
import type { ProductBilling } from "@/features/sales/billing-label";
import { SubmitButton, useActionToast } from "../shared/client";
import type { MyCategory } from "../shared/context";

type Initial = {
  id?: number;
  name?: string;
  headline?: string | null;
  category_id?: number | null;
  price?: string;
  reg_price?: string;
  stock?: string;
  pack_name?: string;
  pack_info?: string;
  tags?: string;
  description?: string;
  warranty?: string;
  tax?: string;
  sku?: string;
  status?: number;
  images?: { id: number; image_url: string }[];
  channel?: "retail" | "b2b";
  moq?: number | null;
};

export function ProductForm({ initial = {}, categories, taxRates, billing }: { initial?: Initial; categories: MyCategory[]; taxRates: string[]; billing?: ProductBilling }) {
  const [state, action] = useActionState(saveProductAction, undefined);
  useActionToast(state);
  const [price, setPrice] = useState(initial.price ?? "");
  const [mrp, setMrp] = useState(initial.reg_price ?? "");
  const [name, setName] = useState(initial.name ?? "");
  const [newCat, setNewCat] = useState(false);
  const [live, setLive] = useState(initial.status !== 0);
  const [bulk, setBulk] = useState(initial.channel === "b2b");
  const off = discountPercent(price, mrp);

  return (
    <form action={action} className="grid gap-5 xl:grid-cols-[1fr_380px]">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="status" value={live ? "1" : "0"} />
      <div className="space-y-5">
        <FormError message={state?.error} />
        <Box title="Photos" body="Up to 8 photos. The first one is your cover. Natural light and a plain background sell best.">
          <ImagesField existing={initial.images ?? []} />
        </Box>
        <Box title="Basics">
          <div className="grid gap-4">
            <Field label="Product name" htmlFor="p-name">
              <Input id="p-name" name="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Halo Walnut Desk Lamp" />
            </Field>
            <Field label="One-line highlight" htmlFor="p-head" hint="Shown under the name — materials, size, the thing people love.">
              <Input id="p-head" name="headline" defaultValue={initial.headline ?? ""} placeholder="Hand-turned walnut · warm 2700K · touch dimmer" />
            </Field>
            <Field label="Description" htmlFor="p-desc">
              <Textarea id="p-desc" name="description" rows={5} defaultValue={initial.description ?? ""} placeholder="What it is, who it's for, how it's made, care instructions." />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="p-cat">
                {newCat ? (
                  <div className="flex gap-2">
                    <Input id="p-cat" name="new_category" placeholder="e.g. Pendant lights" autoFocus />
                    <button type="button" onClick={() => setNewCat(false)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-line hover:bg-mist" aria-label="Pick existing category">
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <Select
                    id="p-cat"
                    name="category_id"
                    defaultValue={initial.category_id ?? ""}
                    onChange={(e) => {
                      if (e.target.value === "__new") setNewCat(true);
                    }}
                  >
                    <option value="">Choose a category…</option>
                    {categories.some((c) => c.own) && (
                      <optgroup label="Your categories">
                        {categories.filter((c) => c.own).map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Sky marketplace">
                      {categories.filter((c) => !c.own).map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </optgroup>
                    <option value="__new">+ I have a new category</option>
                  </Select>
                )}
              </Field>
              <Field label="Search tags" htmlFor="p-tags" hint="Comma separated.">
                <Input id="p-tags" name="tags" defaultValue={initial.tags ?? ""} placeholder="lamp, walnut, gift" />
              </Field>
            </div>
          </div>
        </Box>
        <Box title="How it's sold">
          <BillingCycleFields defaultValue={billing} />
        </Box>
        <Box title="Packaging & warranty">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Sold as" htmlFor="p-pack">
              <Input id="p-pack" name="pack_name" defaultValue={initial.pack_name ?? "Unit"} placeholder="Unit, Pack of 6, 25 kg sack" />
            </Field>
            <Field label="Variant / size" htmlFor="p-packinfo">
              <Input id="p-packinfo" name="pack_info" defaultValue={initial.pack_info ?? ""} placeholder="Walnut, 500 g, UK 6–11" />
            </Field>
            <Field label="Warranty" htmlFor="p-war">
              <Input id="p-war" name="warranty" defaultValue={initial.warranty === "0" ? "" : (initial.warranty ?? "")} placeholder="1 year" />
            </Field>
          </div>
        </Box>
      </div>

      <div className="space-y-5 xl:sticky xl:top-24 xl:self-start">
        <Box title="Who buys it">
          <input type="hidden" name="channel" value={bulk ? "b2b" : "retail"} />
          <div className="grid grid-cols-2 gap-2">
            {([
              [false, "Retail", "Shoppers buy one or a few — shown across the marketplace."],
              [true, "B2B · bulk", "Businesses buy in a minimum order quantity (MOQ)."],
            ] as const).map(([v, label, hint]) => (
              <button
                key={label}
                type="button"
                onClick={() => setBulk(v)}
                aria-pressed={bulk === v}
                className={`rounded-2xl border p-3 text-left transition ${bulk === v ? "border-brand bg-brand-50 ring-4 ring-brand/10" : "border-line hover:border-ink/30"}`}
              >
                <span className="block text-[14px] font-semibold">{label}</span>
                <span className="block text-[12px] text-muted">{hint}</span>
              </button>
            ))}
          </div>
          {bulk && (
            <Field label="Minimum order quantity (MOQ)" htmlFor="p-moq" className="mt-3">
              <Input id="p-moq" name="moq" inputMode="numeric" required defaultValue={initial.moq ?? 10} />
            </Field>
          )}
        </Box>
        <Box title="Price & stock">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Selling price (₹)" htmlFor="p-price">
              <Input id="p-price" name="price" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field label="MRP (₹)" htmlFor="p-mrp">
              <Input id="p-mrp" name="reg_price" inputMode="decimal" value={mrp} onChange={(e) => setMrp(e.target.value)} />
            </Field>
            <Field label="In stock" htmlFor="p-stock">
              <Input id="p-stock" name="stock" inputMode="numeric" defaultValue={initial.stock ?? "10"} />
            </Field>
            <Field label="GST %" htmlFor="p-tax">
              <Select id="p-tax" name="tax" defaultValue={initial.tax ?? "18"}>
                {taxRates.map((t) => (
                  <option key={t} value={t}>{t}%</option>
                ))}
              </Select>
            </Field>
            {initial.id && (
              <Field label="SKU" htmlFor="p-sku" className="col-span-2">
                <Input id="p-sku" name="sku" defaultValue={initial.sku ?? ""} />
              </Field>
            )}
          </div>
          <div className="mt-4 rounded-2xl bg-mist p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">Customers will see</p>
            <p className="mt-1 truncate text-[14px] font-semibold">{name || "Your product"}</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-xl font-bold">{formatINR(toNumber(price))}</span>
              {off > 0 && (
                <>
                  <span className="text-[13px] text-faint line-through">{formatINR(toNumber(mrp))}</span>
                  <span className="rounded-md bg-sale px-1.5 py-0.5 text-[11px] font-bold text-white">-{off}%</span>
                </>
              )}
            </div>
          </div>
        </Box>
        <Box title="Visibility">
          <button type="button" onClick={() => setLive((l) => !l)} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line p-4 text-left transition hover:border-brand/40">
            <span>
              <span className="block text-[14px] font-semibold">{live ? "Live on your store & marketplace" : "Hidden (draft)"}</span>
              <span className="text-[12px] text-muted">{live ? "Customers can find and buy it." : "Only you can see it in the Engine."}</span>
            </span>
            <Switch on={live} />
          </button>
        </Box>
        <div className="flex gap-2">
          <SubmitButton size="lg" className="flex-1" arrow>
            {initial.id ? "Save changes" : "Publish product"}
          </SubmitButton>
        </div>
        {!initial.id && (
          <p className="flex items-start gap-2 text-[12px] text-muted">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-brand" /> New products appear on your storefront immediately and in the Sky marketplace after a quick quality check.
          </p>
        )}
      </div>
    </form>
  );
}

export function Switch({ on, className }: { on: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition", on ? "bg-ok" : "bg-line", className)} aria-hidden>
      <span className={cn("size-5 rounded-full bg-white shadow transition", on ? "translate-x-[22px]" : "translate-x-0.5")} />
    </span>
  );
}

function Box({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="font-display text-[16px] font-bold tracking-tight">{title}</h2>
      {body && <p className="mt-0.5 text-[13px] text-muted">{body}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ImagesField({ existing }: { existing: { id: number; image_url: string }[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [removed, setRemoved] = useState<number[]>([]);
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), [files]);

  // Keep the real <input type=file> in sync with the preview list so the form submits exactly what's shown.
  const sync = (next: { file: File; url: string }[]) => {
    setFiles(next);
    if (input.current) {
      const dt = new DataTransfer();
      next.forEach((f) => dt.items.add(f.file));
      input.current.files = dt.files;
    }
  };
  const keep = existing.filter((e) => !removed.includes(e.id));
  return (
    <div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        {keep.map((img, i) => (
          <Thumb key={img.id} src={img.image_url} cover={i === 0} onRemove={() => setRemoved((r) => [...r, img.id])} />
        ))}
        {files.map((f, i) => (
          <Thumb key={f.url} src={f.url} cover={keep.length === 0 && i === 0} fresh onRemove={() => sync(files.filter((x) => x !== f))} />
        ))}
        {keep.length + files.length < 8 && (
          <button type="button" onClick={() => input.current?.click()} className="grid aspect-square place-items-center rounded-2xl border border-dashed border-line bg-mist text-muted transition hover:border-brand hover:text-brand">
            <span className="flex flex-col items-center gap-1 text-[12px] font-semibold">
              <ImagePlus className="size-6" /> Add photos
            </span>
          </button>
        )}
      </div>
      {removed.map((id) => (
        <input key={id} type="hidden" name="remove_image" value={id} />
      ))}
      <input
        ref={input}
        type="file"
        name="images"
        multiple
        accept="image/png,image/jpeg,image/webp,image/heic"
        className="sr-only"
        onChange={async (e) => {
          const picked = await shrinkAll(Array.from(e.target.files ?? []).filter((f) => !files.some((x) => x.file === f))); // phone photos are shrunk before they are sent
          const fresh = picked.map((file) => ({ file, url: URL.createObjectURL(file) }));
          sync([...files, ...fresh].slice(0, 8 - keep.length));
        }}
      />
    </div>
  );
}

function Thumb({ src, cover, fresh, onRemove }: { src: string; cover?: boolean; fresh?: boolean; onRemove: () => void }) {
  return (
    <div className="group relative aspect-square overflow-hidden rounded-2xl bg-mist">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="size-full object-cover" />
      {cover && <span className="absolute left-2 top-2 rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-bold text-white">Cover</span>}
      {fresh && <span className="absolute bottom-2 left-2 rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">New</span>}
      <button type="button" onClick={onRemove} className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-white/90 text-sale opacity-0 shadow transition group-hover:opacity-100 max-lg:opacity-100" aria-label="Remove photo">
        <Trash2 className="size-3.5" />
      </button>
    </div>
  );
}

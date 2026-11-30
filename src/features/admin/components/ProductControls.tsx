"use client";

import { useState } from "react";
import { Eye, EyeOff, Flame, Plus, Sparkles, Star, Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { createHouseProduct, deleteProduct, toggleProductFlag, updateProductQuick } from "../actions";
import { ActionForm, ConfirmButton, SubmitButton } from "./ActionForm";
import { cn } from "@/lib/utils";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";

export function ProductFlags({ id, status, featured, trending, spotlight }: { id: number; status: number; featured: number; trending: number; spotlight: number }) {
  const flags = [
    { flag: "status", on: status === 1, icon: status ? Eye : EyeOff, label: status ? "Live" : "Hidden", onCls: "bg-ok/10 text-ok ring-ok/25" },
    { flag: "is_featured", on: featured === 1, icon: Star, label: "Featured", onCls: "bg-gold/15 text-[#9a6400] ring-gold/40" },
    { flag: "is_trending", on: trending === 1, icon: Flame, label: "Trending", onCls: "bg-sale/10 text-sale ring-sale/25" },
    { flag: "is_spotlight", on: spotlight === 1, icon: Sparkles, label: "Spotlight", onCls: "bg-brand-50 text-brand ring-brand/25" },
  ];
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map(({ flag, on, icon: Icon, label, onCls }) => (
        <ActionForm key={flag} action={toggleProductFlag}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="flag" value={flag} />
          <button
            type="submit"
            title={`Toggle ${label.toLowerCase()}`}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold ring-1 ring-inset transition hover:scale-[1.03] active:scale-95",
              on ? onCls : "bg-white text-faint ring-line hover:text-ink",
            )}
          >
            <Icon className={cn("size-3", on && flag === "is_featured" && "fill-current")} />
            {label}
          </button>
        </ActionForm>
      ))}
    </div>
  );
}

export function ProductQuickEdit({ id, price, regPrice, stock }: { id: number; price: string; regPrice: string; stock: string }) {
  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-[12px] font-semibold text-brand marker:hidden">Edit price</summary>
      <ActionForm action={updateProductQuick} className="mt-2 grid w-64 grid-cols-3 gap-1.5">
        <input type="hidden" name="id" value={id} />
        <label className="text-[10px] text-muted">
          Price
          <input name="price" defaultValue={price} inputMode="decimal" className={input} />
        </label>
        <label className="text-[10px] text-muted">
          MRP
          <input name="reg_price" defaultValue={regPrice} inputMode="decimal" className={input} />
        </label>
        <label className="text-[10px] text-muted">
          Stock
          <input name="stock" defaultValue={stock} inputMode="numeric" className={input} />
        </label>
        <SubmitButton size="sm" variant="dark" className="col-span-3">
          Save
        </SubmitButton>
      </ActionForm>
    </details>
  );
}

export function ProductDelete({ id }: { id: number }) {
  return (
    <ActionForm action={deleteProduct}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Remove?">
        <Trash2 className="size-3.5" />
      </ConfirmButton>
    </ActionForm>
  );
}

export function NewProductButton({ categories }: { categories: { id: number; name: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600">
        <Plus className="size-4" /> New house product
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="New Sky Brand product">
        <ActionForm action={createHouseProduct} resetOnSuccess onSuccess={() => setOpen(false)} className="space-y-3 p-5">
          <p className="text-[13px] text-muted">Sold as “Sky Brand Official” (house stock). Entrepreneurs add their own products from the Engine.</p>
          <label className="block text-[12px] font-medium">
            Product name
            <input name="name" required minLength={3} className={`${input} mt-1`} placeholder="e.g. Aura ANC Wireless Headphones" />
          </label>
          <label className="block text-[12px] font-medium">
            Headline
            <input name="headline" className={`${input} mt-1`} placeholder="40 h battery · hybrid noise cancelling" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[12px] font-medium">
              Category
              <select name="category_id" required defaultValue="" className={`${input} mt-1`}>
                <option value="" disabled>
                  Choose…
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[12px] font-medium">
              GST %
              <select name="tax" defaultValue="18" className={`${input} mt-1`}>
                {["0", "5", "12", "18", "28"].map((t) => (
                  <option key={t} value={t}>
                    {t}%
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-[12px] font-medium">
              Price ₹
              <input name="price" required inputMode="decimal" className={`${input} mt-1`} placeholder="7999" />
            </label>
            <label className="block text-[12px] font-medium">
              MRP ₹
              <input name="reg_price" inputMode="decimal" className={`${input} mt-1`} placeholder="12999" />
            </label>
            <label className="block text-[12px] font-medium">
              Stock
              <input name="stock" inputMode="numeric" defaultValue="100" className={`${input} mt-1`} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[12px] font-medium">
              Pack
              <input name="pack_name" defaultValue="Unit" className={`${input} mt-1`} />
            </label>
            <label className="block text-[12px] font-medium">
              Pack info
              <input name="pack_info" className={`${input} mt-1`} placeholder="Matte black" />
            </label>
          </div>
          <label className="block text-[12px] font-medium">
            Description
            <textarea name="description" rows={3} className={`${input} mt-1 h-auto py-2`} placeholder="What makes it worth buying" />
          </label>
          <label className="block text-[12px] font-medium">
            Search tags (comma separated)
            <input name="tags" className={`${input} mt-1`} placeholder="audio,headphones,wireless" />
          </label>
          <label className="block text-[12px] font-medium">
            Product photo
            <input name="image" type="file" accept="image/*" className="mt-1 block w-full text-[12px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-3 file:py-1.5 file:text-white" />
          </label>
          <label className="block text-[12px] font-medium">
            …or existing image path
            <input name="image_url" className={`${input} mt-1`} placeholder="/media/products/p-headphones.jpg" />
          </label>
          <div className="flex flex-wrap gap-4 text-[13px]">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="is_featured" className="size-4 accent-brand" /> Featured
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="is_trending" className="size-4 accent-brand" /> Trending
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="status" value="0" className="size-4 accent-brand" /> Save hidden
            </label>
          </div>
          <SubmitButton className="w-full">Publish product</SubmitButton>
        </ActionForm>
      </Sheet>
    </>
  );
}

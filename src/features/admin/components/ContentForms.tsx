"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { deleteBanner, deleteCategory, deleteTutorial, saveBanner, saveCategory, saveTutorial } from "../actions";
import { ActionForm, ConfirmButton, SubmitButton } from "./ActionForm";
import { BANNER_ZONES, TUTORIAL_LEVELS } from "../types";
import type { BannerRow, CategoryAdmin, TutorialRow } from "../queries";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "block text-[11px] font-medium uppercase tracking-wider text-faint";
const file = "mt-1 block w-full text-[12px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-3 file:py-1.5 file:text-white";

function ImagePick({ name, current, onPick }: { name: string; current?: string | null; onPick?: (url: string) => void }) {
  return (
    <input
      name={name}
      type="file"
      accept="image/*"
      className={file}
      onChange={(e) => {
        const f = e.currentTarget.files?.[0];
        if (f && onPick) onPick(URL.createObjectURL(f));
      }}
      aria-label={current ? "Replace image" : "Upload image"}
    />
  );
}

/* ── Banners ──────────────────────────────────────────────────────────────────────── */
export function BannerForm({ b }: { b?: BannerRow }) {
  const [preview, setPreview] = useState(b?.image_path ?? "");
  return (
    <ActionForm action={saveBanner} resetOnSuccess={!b} onSuccess={() => !b && setPreview("")} className="grid gap-3 md:grid-cols-[220px_1fr]">
      {b && <input type="hidden" name="id" value={b.id} />}
      <input type="hidden" name="image_path" value={b?.image_path ?? ""} />
      <div>
        <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-mist">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center text-[12px] text-faint">No image yet</span>
          )}
        </div>
        <ImagePick name="image" current={b?.image_path} onPick={setPreview} />
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className={label}>
          Zone
          <select name="zone" defaultValue={b?.zone ?? "hero"} className={`${input} mt-1`}>
            {BANNER_ZONES.map((z) => (
              <option key={z} value={z}>
                {z === "hero" ? "Hero slider" : z === "spotlight" ? "Spotlight cards" : "Advert banners"}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Eyebrow
          <input name="eyebrow" defaultValue={b?.eyebrow ?? ""} placeholder="Rush hour · ends tonight" className={`${input} mt-1`} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Title
          <input name="title" required defaultValue={b?.title ?? ""} placeholder="Up to 52% off on 1,200+ bestsellers" className={`${input} mt-1`} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Subtitle
          <input name="subtitle" defaultValue={b?.subtitle ?? ""} className={`${input} mt-1`} />
        </label>
        <label className={label}>
          Link
          <input name="link" defaultValue={b?.link ?? "/shop"} className={`${input} mt-1`} />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <label className={label}>
            Price
            <input name="price" defaultValue={b?.price ?? ""} inputMode="decimal" className={`${input} mt-1`} />
          </label>
          <label className={label}>
            Was
            <input name="old_price" defaultValue={b?.old_price ?? ""} inputMode="decimal" className={`${input} mt-1`} />
          </label>
          <label className={label}>
            Order
            <input name="sort_order" defaultValue={b?.sort_order ?? 0} inputMode="numeric" className={`${input} mt-1`} />
          </label>
        </div>
        <div className="flex items-center justify-between gap-2 sm:col-span-2">
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" name="status" value="0" defaultChecked={b ? b.status === 0 : false} className="size-4 accent-brand" /> Hidden
          </label>
          <SubmitButton size="sm" variant={b ? "dark" : "primary"}>
            {b ? "Save banner" : "Add banner"}
          </SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}

export function BannerDelete({ id }: { id: number }) {
  return (
    <ActionForm action={deleteBanner}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Delete banner?">
        <Trash2 className="size-3.5" /> Delete
      </ConfirmButton>
    </ActionForm>
  );
}

/* ── Categories ───────────────────────────────────────────────────────────────────── */
export function CategoryForm({ c }: { c?: CategoryAdmin }) {
  const [preview, setPreview] = useState(c?.image ?? "");
  return (
    <ActionForm action={saveCategory} resetOnSuccess={!c} onSuccess={() => !c && setPreview("")} className="grid gap-3 sm:grid-cols-[96px_1fr]">
      {c && <input type="hidden" name="id" value={c.id} />}
      <input type="hidden" name="image_path" value={c?.image ?? ""} />
      <div>
        <div className="aspect-square overflow-hidden rounded-xl bg-mist">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center text-[11px] text-faint">Image</span>
          )}
        </div>
      </div>
      <div className="grid gap-2">
        <div className="grid grid-cols-[1fr_80px] gap-2">
          <label className={label}>
            Name
            <input name="name" required defaultValue={c?.name ?? ""} className={`${input} mt-1`} />
          </label>
          <label className={label}>
            Order
            <input name="sort_order" defaultValue={c?.sort_order ?? 0} inputMode="numeric" className={`${input} mt-1`} />
          </label>
        </div>
        <label className={label}>
          Description
          <input name="description" defaultValue={c?.description ?? ""} className={`${input} mt-1`} />
        </label>
        <ImagePick name="image" current={c?.image} onPick={setPreview} />
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" name="status" value="0" defaultChecked={c ? c.status === 0 : false} className="size-4 accent-brand" /> Hidden
          </label>
          <SubmitButton size="sm" variant={c ? "dark" : "primary"}>
            {c ? "Save" : "Add category"}
          </SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}

export function CategoryDelete({ id }: { id: number }) {
  return (
    <ActionForm action={deleteCategory}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Remove?">
        <Trash2 className="size-3.5" />
      </ConfirmButton>
    </ActionForm>
  );
}

/* ── Tutorials ────────────────────────────────────────────────────────────────────── */
export function TutorialForm({ t }: { t?: TutorialRow }) {
  return (
    <ActionForm action={saveTutorial} resetOnSuccess={!t} className="grid gap-2.5 sm:grid-cols-2">
      {t && <input type="hidden" name="id" value={t.id} />}
      <input type="hidden" name="thumbnail" value={t?.thumbnail ?? ""} />
      <label className={`${label} sm:col-span-2`}>
        Title
        <input name="title" required defaultValue={t?.title ?? ""} className={`${input} mt-1`} />
      </label>
      <label className={label}>
        URL slug
        <input name="slug" defaultValue={t?.slug ?? ""} placeholder="auto from title" className={`${input} mt-1`} />
      </label>
      <label className={label}>
        Category
        <input name="category" defaultValue={t?.category ?? "Getting started"} className={`${input} mt-1`} />
      </label>
      <label className={label}>
        Level
        <select name="level" defaultValue={t?.level ?? "beginner"} className={`${input} mt-1`}>
          {TUTORIAL_LEVELS.map((l) => (
            <option key={l} value={l}>
              {l[0]!.toUpperCase() + l.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>
          Minutes
          <input name="duration_min" defaultValue={t?.duration_min ?? 5} inputMode="numeric" className={`${input} mt-1`} />
        </label>
        <label className={label}>
          Order
          <input name="sort_order" defaultValue={t?.sort_order ?? 0} inputMode="numeric" className={`${input} mt-1`} />
        </label>
      </div>
      <label className={`${label} sm:col-span-2`}>
        Summary
        <input name="summary" defaultValue={t?.summary ?? ""} className={`${input} mt-1`} />
      </label>
      <label className={label}>
        Video URL
        <input name="video_url" defaultValue={t?.video_url ?? ""} placeholder="/media/video/presenter.mp4" className={`${input} mt-1`} />
      </label>
      <label className={label}>
        Thumbnail {t?.thumbnail ? "(replace)" : ""}
        <input name="thumbnail_file" type="file" accept="image/*" className={file} />
      </label>
      <label className={`${label} sm:col-span-2`}>
        Lesson
        <textarea name="body" rows={4} defaultValue={t?.body ?? ""} className={`${input} mt-1 h-auto py-2 normal-case tracking-normal`} />
      </label>
      <div className="flex items-center justify-between gap-2 sm:col-span-2">
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="status" value="0" defaultChecked={t ? t.status === 0 : false} className="size-4 accent-brand" /> Draft (hidden)
        </label>
        <SubmitButton size="sm" variant={t ? "dark" : "primary"}>
          {t ? "Save tutorial" : "Publish tutorial"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function TutorialDelete({ id }: { id: number }) {
  return (
    <ActionForm action={deleteTutorial}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Delete?">
        <Trash2 className="size-3.5" />
      </ConfirmButton>
    </ActionForm>
  );
}

/** Collapsible "add new" panel used at the top of content pages. */
export function AddPanel({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4 rounded-2xl border border-dashed border-brand/30 bg-brand-50/40">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-4 py-3 text-[13px] font-semibold text-brand">
        <Plus className={`size-4 transition ${open ? "rotate-45" : ""}`} /> {title}
      </button>
      {open && <div className="border-t border-brand/15 bg-white p-4">{children}</div>}
    </div>
  );
}

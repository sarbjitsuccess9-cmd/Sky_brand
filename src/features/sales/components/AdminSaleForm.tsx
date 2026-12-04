"use client";

import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Input, Label, Select, Textarea } from "@/components/ui/Form";
import { reviewEntryAction, saveSaleAction } from "../actions";
import { parseCategoryIds, type Sale } from "../types";

// DB datetimes carry no zone; show them as written.
const local = (s?: string) => (s ? s.replace(" ", "T").slice(0, 16) : "");

export function SaleForm({ sale, categories }: { sale?: Sale; categories: { id: number; name: string }[] }) {
  const chosen = new Set(parseCategoryIds(sale?.category_ids));
  return (
    <ActionForm action={saveSaleAction} resetOnSuccess={!sale} className="grid gap-3 sm:grid-cols-2">
      {sale && <input type="hidden" name="id" value={sale.id} />}
      <div className="sm:col-span-2"><Label htmlFor="s-name">Sale name</Label><Input id="s-name" name="name" required defaultValue={sale?.name} placeholder="Monsoon Mega Sale" /></div>
      <div className="sm:col-span-2"><Label htmlFor="s-tag">Tagline</Label><Input id="s-tag" name="tagline" defaultValue={sale?.tagline ?? ""} placeholder="Up to 50% off, three days only" /></div>
      <div><Label htmlFor="s-start">Starts</Label><Input id="s-start" type="datetime-local" name="startsAt" required defaultValue={local(sale?.starts_at)} /></div>
      <div><Label htmlFor="s-end">Ends</Label><Input id="s-end" type="datetime-local" name="endsAt" required defaultValue={local(sale?.ends_at)} /></div>
      <div><Label htmlFor="s-min">Minimum discount (%)</Label><Input id="s-min" name="minDiscount" inputMode="numeric" required defaultValue={sale?.min_discount ?? 10} /></div>
      <div><Label htmlFor="s-status">Status</Label>
        <Select id="s-status" name="status" defaultValue={sale?.status ?? "published"}><option value="published">Published — sellers can opt in</option><option value="draft">Draft — hidden</option><option value="archived">Archived</option></Select>
      </div>
      <div className="sm:col-span-2"><Label htmlFor="s-banner">Banner image (path or https link)</Label><Input id="s-banner" name="banner" defaultValue={sale?.banner_image ?? ""} placeholder="/media/…" /></div>
      <div className="sm:col-span-2"><Label htmlFor="s-desc">What sellers should know</Label><Textarea id="s-desc" name="description" defaultValue={sale?.description ?? ""} /></div>
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-[13px] font-medium">Categories allowed <span className="font-normal text-faint">· none ticked = every category</span></legend>
        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-auto">
          {categories.map((c) => (
            <label key={c.id} className="cursor-pointer">
              <input type="checkbox" name="categories" value={c.id} defaultChecked={chosen.has(c.id)} className="peer sr-only" />
              <span className="inline-block rounded-full border border-line px-3 py-1 text-[12.5px] peer-checked:border-brand peer-checked:bg-brand/10 peer-checked:font-semibold">{c.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-[13.5px] sm:col-span-2"><input type="checkbox" name="autoApprove" defaultChecked={sale?.auto_approve === 1} /> Approve entries automatically when they meet the rules</label>
      <div className="sm:col-span-2"><SubmitButton>{sale ? "Save changes" : "Create sale"}</SubmitButton></div>
    </ActionForm>
  );
}

export function ReviewButtons({ entryId, status }: { entryId: number; status: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {status !== "approved" && (
        <ActionForm action={reviewEntryAction}><input type="hidden" name="entryId" value={entryId} /><input type="hidden" name="status" value="approved" /><SubmitButton variant="ok" size="xs">Approve</SubmitButton></ActionForm>
      )}
      {status !== "rejected" && (
        <ActionForm action={reviewEntryAction} className="flex items-center gap-1"><input type="hidden" name="entryId" value={entryId} /><input type="hidden" name="status" value="rejected" /><input name="note" placeholder="Reason (optional)" className="h-8 w-36 rounded-lg border border-line px-2 text-[12px]" /><SubmitButton variant="danger" size="xs">Reject</SubmitButton></ActionForm>
      )}
    </div>
  );
}

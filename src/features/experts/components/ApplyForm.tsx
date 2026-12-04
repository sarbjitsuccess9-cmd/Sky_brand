"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { applyAsExpertAction } from "../listing";
import { EXPERT_TYPES, PLATFORMS } from "../types";
import type { MyListing } from "../listingQueries";

const field = "mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none focus:border-brand";
const area = "mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[14px] outline-none focus:border-brand";
const label = "block text-[12px] font-semibold uppercase tracking-wider text-muted";

export function ApplyForm({ listing, name, email }: { listing: MyListing | null; name: string; email: string }) {
  const [state, action, pending] = useActionState(applyAsExpertAction, undefined);
  const plat = (k: string) => listing?.platforms.find((p) => p.platform === k);
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(PLATFORMS.map((p) => [p.key, Boolean(plat(p.key)) || (!listing && p.key !== "in_person")])));
  let provides = "";
  try {
    provides = (JSON.parse(listing?.provides ?? "[]") as string[]).join("\n");
  } catch {}

  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Your name<input name="name" required defaultValue={listing?.name ?? name} className={field} /></label>
        <label className={label}>Profile photo<input name="photo" type="file" accept="image/*" className={`${field} py-2`} /></label>
        <label className={`${label} sm:col-span-2`}>Title<input name="title" required defaultValue={listing?.title ?? ""} placeholder="e.g. Soap manufacturing consultant · 12 years" className={field} /></label>
        <label className={label}>
          Category
          <select name="type" defaultValue={listing?.type ?? "business_coach"} className={field}>
            {EXPERT_TYPES.map((t) => (
              <option key={t.key} value={t.key}>{t.label}</option>
            ))}
          </select>
        </label>
        <label className={label}>Your speciality<input name="specialty" required defaultValue={listing?.specialty ?? ""} placeholder="Soaps & cosmetics, trading, clinic setup…" className={field} /></label>
        <label className={`${label} sm:col-span-2`}>About you<textarea name="bio" required rows={4} defaultValue={listing?.bio ?? ""} placeholder="Who you help, what you've built, why people trust you." className={area} /></label>
        <label className={`${label} sm:col-span-2`}>What you provide (one per line)<textarea name="provides" required rows={4} defaultValue={provides} placeholder={"Factory setup & machinery list\nBIS / FSSAI licences\nFirst 100 customers plan"} className={area} /></label>
        <label className={label}>Languages<input name="languages" defaultValue={listing?.languages ?? "Hindi, English"} className={field} /></label>
        <label className={label}>City<input name="city" defaultValue={listing?.city ?? ""} className={field} /></label>
        <label className={label}>Years of experience<input name="years_experience" type="number" min={0} max={60} defaultValue={listing?.years_experience ?? 3} className={field} /></label>
        <label className={label}>Phone (private)<input name="phone" required defaultValue={listing?.phone ?? ""} inputMode="tel" className={field} /></label>
        <label className={`${label} sm:col-span-2`}>Email (private)<input name="email" type="email" required defaultValue={listing?.email ?? email} className={field} /></label>
      </div>

      <fieldset className="rounded-2xl border border-line p-4">
        <legend className="px-1 text-[13px] font-semibold">How people can meet you — and your price per hour</legend>
        <div className="mt-2 space-y-3">
          {PLATFORMS.map((p) => (
            <div key={p.key} className="grid items-center gap-2 sm:grid-cols-[170px_120px_1fr]">
              <label className="flex items-center gap-2 text-[14px] font-medium">
                <input type="checkbox" name={`p_${p.key}`} checked={on[p.key]} onChange={(e) => setOn({ ...on, [p.key]: e.target.checked })} className="size-4 accent-brand" />
                {p.label}
              </label>
              <input name={`price_${p.key}`} type="number" min={0} step={50} disabled={!on[p.key]} defaultValue={plat(p.key)?.price_per_hour ?? 1000} aria-label={`${p.label} price per hour`} className="h-10 rounded-xl border border-line px-3 text-[14px] disabled:opacity-40" />
              <input name={`details_${p.key}`} disabled={!on[p.key]} defaultValue={plat(p.key)?.details ?? ""} placeholder={p.key === "in_person" ? "City / address (required)" : "Optional note, e.g. evenings only"} className="h-10 rounded-xl border border-line px-3 text-[14px] disabled:opacity-40" />
            </div>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-[14px]">
          <input type="checkbox" name="free_first_session" defaultChecked={listing ? Boolean(listing.free_first_session) : true} className="size-4 accent-brand" />
          Offer the first session free to new Sky Brand members (recommended — it brings you clients)
        </label>
      </fieldset>

      {state && <p className={`flex items-center gap-2 text-[14px] font-medium ${state.ok ? "text-ok" : "text-sale"}`}>{state.ok && <CheckCircle2 className="size-4" />}{state.message}</p>}
      <button type="submit" disabled={pending} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-7 text-[15px] font-semibold text-white shadow-glow hover:bg-brand-600 disabled:opacity-60">
        {pending && <Loader2 className="size-4 animate-spin" />} {listing ? "Send changes for review" : "List my consultancy"}
      </button>
    </form>
  );
}

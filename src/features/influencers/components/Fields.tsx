"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { DELIVERABLES, FOLLOWER_FIELDS, PLATFORMS, type Option } from "../config";
import { fieldCls } from "./ActionForm";

export const Lbl = ({ children, hint }: { children: React.ReactNode; hint?: string }) => (
  <span className="mb-1.5 block text-[13px] font-semibold text-ink">
    {children}
    {hint && <span className="ml-1.5 font-normal text-muted">{hint}</span>}
  </span>
);

/** Tap-to-select chips that submit as repeated `name` values. */
export function ChipPicker({ name, options, defaults = [], max }: { name: string; options: Option[]; defaults?: string[]; max?: number }) {
  const [on, setOn] = useState<string[]>(defaults);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const sel = on.includes(o.slug);
        return (
          <label key={o.slug} className={cn("cursor-pointer select-none rounded-full border px-3.5 py-2 text-[13px] font-medium transition active:scale-95", sel ? "border-brand bg-brand text-white shadow-glow" : "border-line bg-white text-ink hover:border-ink")}>
            <input
              type="checkbox"
              name={name}
              value={o.slug}
              checked={sel}
              onChange={() => setOn((cur) => (cur.includes(o.slug) ? cur.filter((x) => x !== o.slug) : max && cur.length >= max ? cur : [...cur, o.slug]))}
              className="sr-only"
            />
            {o.label}
          </label>
        );
      })}
    </div>
  );
}

type Ch = { platform: string; handle: string; url: string; followers: number };
export function ChannelsEditor({ defaults = [] }: { defaults?: Ch[] }) {
  const [rows, setRows] = useState<Partial<Ch>[]>(defaults.length ? defaults : [{}, {}]);
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2 rounded-2xl border border-line bg-mist/50 p-3 sm:grid-cols-[150px_1fr_1fr_130px_auto]">
          <select name={`ch_platform_${i}`} defaultValue={r.platform ?? ""} className={cn(fieldCls, "h-11")} aria-label="Platform">
            <option value="">Platform</option>
            {PLATFORMS.map((p) => <option key={p.slug} value={p.slug}>{p.label}</option>)}
          </select>
          <input name={`ch_handle_${i}`} defaultValue={r.handle ?? ""} placeholder="@handle" className={cn(fieldCls, "h-11")} aria-label="Handle" />
          <input name={`ch_url_${i}`} defaultValue={r.url ?? ""} placeholder="https://… public profile link" inputMode="url" className={cn(fieldCls, "h-11")} aria-label="Profile link" />
          <input name={`ch_followers_${i}`} defaultValue={r.followers ?? ""} placeholder="Followers" inputMode="numeric" className={cn(fieldCls, "h-11")} aria-label="Followers" />
          <button type="button" onClick={() => setRows((x) => (x.length > 1 ? x.filter((_, k) => k !== i) : x))} className="grid size-11 place-items-center rounded-xl text-muted hover:bg-sale/10 hover:text-sale" aria-label="Remove channel">
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      {rows.length < FOLLOWER_FIELDS && (
        <button type="button" onClick={() => setRows((x) => [...x, {}])} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-dashed border-line px-4 text-[13px] font-semibold text-brand hover:border-brand">
          <Plus className="size-4" /> Add another channel
        </button>
      )}
    </div>
  );
}

export function RateInputs({ defaults = [] }: { defaults?: { deliverable: string; price: number }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {DELIVERABLES.map((d) => (
        <label key={d.slug} className="block">
          <span className="mb-1 block text-[12.5px] font-medium text-muted">{d.label}</span>
          <span className="relative block">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] text-muted">₹</span>
            <input name={`rate_${d.slug}`} defaultValue={defaults.find((x) => x.deliverable === d.slug)?.price ?? ""} inputMode="numeric" placeholder="Not offered" className={cn(fieldCls, "h-11 pl-8")} />
          </span>
        </label>
      ))}
    </div>
  );
}

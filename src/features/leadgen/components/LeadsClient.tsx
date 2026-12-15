"use client";

import { useActionState, useState } from "react";
import { Download, Mail, MessageCircle, Phone, Plus, Star } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { PayButton } from "@/features/payments/components/PayButton";
import { addLeadAction, buyPackAction, rateRequestAction, updateLeadAction } from "../actions";
import { AD_PLATFORMS } from "../config";
import { useResultToast } from "./hooks";
import { pill, skin, type Skin } from "./skin";
import type { Lead, Pack, PlatformSummary } from "../queries";
import { cn } from "@/lib/utils";

const E = skin("engine");
const STATUSES = ["new", "contacted", "qualified", "won", "lost"] as const;
const TONE = { new: "brand", contacted: "warn", qualified: "brand", won: "ok", lost: "muted" } as const;
const PLATFORM_NAME: Record<string, string> = { amazon_ads: "Amazon Ads", meta: "Facebook · Instagram · WhatsApp", google_ads: "YouTube & Google", seo: "Brand SEO", sky: "Sent by Sky", manual: "Added by you" };
const nameOf = (p: string) => PLATFORM_NAME[p] ?? AD_PLATFORMS.find((a) => a.slug === p)?.name ?? p.replace(/^\w/, (c) => c.toUpperCase());
const num = (n: number) => n.toLocaleString("en-IN");

export function LeadsPanel({ skin: s, leads, summary, exportHref }: { skin: Skin; leads: Lead[]; summary: PlatformSummary[]; exportHref: string }) {
  const S = skin(s);
  const [filter, setFilter] = useState<"all" | (typeof STATUSES)[number]>("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const rows = filter === "all" ? leads : leads.filter((l) => l.status === filter);
  const open = leads.find((l) => l.id === openId) ?? null;
  const totalImp = summary.reduce((n, x) => n + x.impressions, 0);

  return (
    <div className="space-y-4">
      {summary.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className={cn("p-4", S.card)}>
            <p className={cn("text-[11px] font-semibold uppercase tracking-wider", S.muted)}>Impressions · 30 days</p>
            <p className="font-display text-2xl font-bold tabular-nums">{num(totalImp)}</p>
            <p className={cn("text-[12px]", S.muted)}>{num(leads.length)} leads so far</p>
          </div>
          {summary.map((x) => (
            <div key={x.platform} className={cn("p-4", S.card)}>
              <p className="truncate text-[13px] font-semibold">{nameOf(x.platform)}</p>
              <p className="mt-1 text-[12.5px]"><b className="tabular-nums">{num(x.impressions)}</b> <span className={S.muted}>impressions</span></p>
              <p className="text-[12.5px]"><b className="tabular-nums">{x.leads}</b> <span className={S.muted}>leads</span> · <b className="tabular-nums">{x.won}</b> <span className={S.muted}>won</span></p>
            </div>
          ))}
        </div>
      )}

      <div className={cn("p-5", S.card)}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(["all", ...STATUSES] as const).map((k) => (
              <button key={k} onClick={() => setFilter(k)} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold capitalize transition", filter === k ? "bg-brand text-white" : cn(S.soft, S.muted))}>
                {k}
                {k !== "all" && ` ${leads.filter((l) => l.status === k).length}`}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <a href={exportHref} className={S.btn("outline", "sm")}><Download className="mr-1.5 size-4" /> CSV</a>
            <button onClick={() => setAdding(true)} className={S.btn("dark", "sm")}><Plus className="mr-1 size-4" /> Add lead</button>
          </div>
        </div>
        {rows.length === 0 ? (
          <p className={cn("py-8 text-center text-[14px]", S.muted)}>No leads here yet. Start a campaign with an agent and they&apos;ll land in this list.</p>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13.5px]">
              <thead>
                <tr className={cn("border-b text-left text-[11px] font-semibold uppercase tracking-wider", S.line, S.muted)}>
                  {["Lead", "Interest", "Source", "City", "Status", ""].map((h) => (
                    <th key={h} className="px-5 py-2 first:pl-5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id} onClick={() => setOpenId(l.id)} className={cn("cursor-pointer border-b transition hover:bg-brand/5", S.line)}>
                    <td className="px-5 py-3"><p className="font-semibold">{l.name}</p><p className={cn("text-[12px]", S.muted)}>{l.phone ?? l.email}</p></td>
                    <td className="max-w-[220px] truncate px-5 py-3">{l.interest ?? "—"}</td>
                    <td className="px-5 py-3">{nameOf(l.platform)}{l.campaign && <p className={cn("text-[12px]", S.muted)}>{l.campaign}</p>}</td>
                    <td className="px-5 py-3">{l.city ?? "—"}</td>
                    <td className="px-5 py-3"><span className={pill(TONE[l.status])}>{l.status}</span></td>
                    <td className="px-5 py-3 text-right text-[12px] font-semibold text-brand">Open</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.name ?? ""}>{open && <LeadDetail key={open.id} lead={open} onDone={() => setOpenId(null)} />}</Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a lead">{adding && <AddLead onDone={() => setAdding(false)} />}</Sheet>
    </div>
  );
}

function LeadDetail({ lead, onDone }: { lead: Lead; onDone: () => void }) {
  const [state, action, pending] = useActionState(updateLeadAction, undefined);
  useResultToast(state, onDone);
  const wa = lead.phone?.replace(/\D/g, "");
  return (
    <form action={action} className="space-y-4 p-5">
      <input type="hidden" name="id" value={lead.id} />
      <div className="flex flex-wrap gap-2">
        {lead.phone && <a href={`tel:${lead.phone}`} className={E.btn("dark", "sm")}><Phone className="mr-1.5 size-4" /> {lead.phone}</a>}
        {wa && <a href={`https://wa.me/${wa.length === 10 ? `91${wa}` : wa}`} target="_blank" rel="noreferrer" className={E.btn("outline", "sm")}><MessageCircle className="mr-1.5 size-4" /> WhatsApp</a>}
        {lead.email && <a href={`mailto:${lead.email}`} className={E.btn("outline", "sm")}><Mail className="mr-1.5 size-4" /> Email</a>}
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-mist p-4 text-[13px]">
        {[["Wants", lead.interest], ["City", lead.city], ["Source", nameOf(lead.platform)], ["Campaign", lead.campaign]].map(([k, v]) => (
          <div key={k as string}><dt className="text-[11px] font-semibold uppercase tracking-wider text-faint">{k}</dt><dd className="font-medium">{v || "—"}</dd></div>
        ))}
      </dl>
      <label className="block">
        <span className={E.label}>Status</span>
        <select name="status" defaultValue={lead.status} className={E.input}>{STATUSES.map((x) => <option key={x} value={x}>{x.replace(/^\w/, (c) => c.toUpperCase())}</option>)}</select>
      </label>
      <label className="block"><span className={E.label}>Notes</span><textarea name="notes" rows={4} defaultValue={lead.notes ?? ""} className={E.textarea} placeholder="What did they say? What's next?" /></label>
      <button disabled={pending} className={E.btn("primary", "md", "w-full")}>Save</button>
    </form>
  );
}

function AddLead({ onDone }: { onDone: () => void }) {
  const [state, action, pending] = useActionState(addLeadAction, undefined);
  useResultToast(state, onDone);
  return (
    <form action={action} className="space-y-3 p-5">
      {[["name", "Name", true], ["phone", "Phone", false], ["email", "Email", false], ["city", "City", false], ["interest", "What are they looking for?", false]].map(([n, l, req]) => (
        <label key={n as string} className="block"><span className={E.label}>{l as string}</span><input name={n as string} required={req as boolean} className={E.input} /></label>
      ))}
      <button disabled={pending} className={E.btn("primary", "md", "w-full")}>Add lead</button>
    </form>
  );
}

/* ── Impression packs ─────────────────────────────────────────────────────────────────── */
export function PackGrid({ skin: s, packs }: { skin: Skin; packs: Pack[] }) {
  const S = skin(s);
  const [orders, setOrders] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const start = async (p: Pack) => {
    setBusy(p.id);
    const r = await buyPackAction(p.id);
    setBusy(null);
    if (r?.ok && r.id) setOrders((o) => ({ ...o, [p.id]: r.id! }));
  };
  const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {packs.map((p) => (
        <div key={p.id} className={cn("relative flex flex-col p-5", S.card, p.is_featured && "ring-2 ring-brand")}>
          {p.is_featured ? <span className="absolute -top-2.5 left-4 rounded-full bg-brand px-2.5 py-0.5 text-[10.5px] font-bold text-white">Most picked</span> : null}
          <p className="text-[13px] font-semibold">{p.name}</p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{inr(p.price)}</p>
          <p className={cn("text-[12px]", S.muted)}>+ 18% GST</p>
          <ul className="my-3 flex-1 space-y-1 text-[13px]">
            <li><b className="tabular-nums">{num(p.impressions)}</b> impressions</li>
            <li>≈ <b className="tabular-nums">{num(p.est_leads)}</b> leads{p.per_lead ? <span className={S.muted}> · ≈ {inr(Number(p.per_lead))} each</span> : null}</li>
            <li className={S.muted}>Runs on Google, YouTube, Instagram &amp; Facebook</li>
          </ul>
          {orders[p.id] ? (
            <PayButton input={{ purpose: "lead_pack", refId: String(orders[p.id]), amount: Number(p.price), gstPercent: 18, description: `Lead pack ${p.name}` }} label={`Pay ${inr(Number(p.price) * 1.18)}`} className="w-full" />
          ) : (
            <button onClick={() => start(p)} disabled={busy === p.id} className={S.btn(p.is_featured ? "primary" : "dark", "md", "w-full")}>{busy === p.id ? "One moment…" : "Buy this pack"}</button>
          )}
        </div>
      ))}
    </div>
  );
}

export function RatingForm({ requestId }: { requestId: number }) {
  const [stars, setStars] = useState(0);
  const [state, action, pending] = useActionState(rateRequestAction, undefined);
  useResultToast(state);
  return (
    <form action={action} className="mt-2 flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={requestId} />
      <input type="hidden" name="stars" value={stars} />
      <span className="flex">{[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => setStars(n)} aria-label={`${n} stars`}><Star className={cn("size-5", n <= stars ? "fill-gold text-gold" : "text-faint")} /></button>
      ))}</span>
      <input name="comment" placeholder="How was your agent? (optional)" className="h-9 min-w-[160px] flex-1 rounded-lg border border-line bg-white px-3 text-[13px] text-ink outline-none focus:border-brand" />
      <button disabled={pending || !stars} className="rounded-full bg-brand px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40">Rate</button>
    </form>
  );
}

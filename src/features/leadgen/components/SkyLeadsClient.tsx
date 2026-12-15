"use client";

import { useActionState, useState } from "react";
import { Clock, Gift, Hand, Mail, MapPin, MessageCircle, Phone, ShieldCheck, Users, X } from "lucide-react";
import { updateLeadAction } from "../actions";
import { claimSkyLeadAction, declineSkyLeadAction, introSkyLeadAction } from "../sky/actions";
import type { SkyOffer, SkyStats } from "../sky/queries";
import { budgetLabel, humanize } from "../admin/types";
import { useResultToast } from "./hooks";
import { pill, skin, type Skin } from "./skin";
import { cn } from "@/lib/utils";

const STATUSES = ["new", "contacted", "qualified", "won", "lost"] as const;
const TONE = { new: "brand", contacted: "warn", qualified: "brand", won: "ok", lost: "muted" } as const;
const STATE_LABEL: Record<string, string> = { declined: "Passed", expired: "Expired", withdrawn: "Taken by someone else" };

function left(exp: string | null) {
  if (!exp) return null;
  const ms = new Date(exp.replace(" ", "T")).getTime() - Date.now();
  if (ms <= 0) return "closing now";
  const h = Math.floor(ms / 3_600_000);
  return h >= 48 ? `${Math.floor(h / 24)} days left` : h >= 1 ? `${h}h ${Math.floor((ms % 3_600_000) / 60_000)}m left` : `${Math.max(1, Math.floor(ms / 60_000))} min left`;
}

export function SkyLeads({ skin: s, offers, stats, paused }: { skin: Skin; offers: SkyOffer[]; stats: SkyStats; paused: boolean }) {
  const S = skin(s);
  const waiting = offers.filter((o) => o.state === "offered");
  const mine = offers.filter((o) => o.state === "claimed");
  const past = offers.filter((o) => !["offered", "claimed"].includes(o.state));
  return (
    <div className="space-y-5">
      <div className={cn("flex flex-wrap items-center gap-4 p-4", S.card)}>
        <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand"><Gift className="size-5" /></span>
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-[15px] font-bold">Leads Sky finds for you — on every plan</p>
          <p className={cn("text-[13px]", S.muted)}>Our team brings in buyers and matches them to your business. You see the need first; phone and e-mail open once you claim a lead. Not for you? Pass and it goes to someone else.</p>
        </div>
        <dl className="flex gap-5 text-center">
          {[["Received", stats.received], ["Claimed", stats.claimed], ["Won", stats.won]].map(([k, v]) => (
            <div key={k as string}><dd className="font-display text-xl font-bold tabular-nums">{v as number}</dd><dt className={cn("text-[11px] font-semibold uppercase tracking-wider", S.muted)}>{k as string}</dt></div>
          ))}
        </dl>
      </div>
      {paused && <p className="rounded-xl bg-warn/10 p-3 text-[13px] text-warn">Sky leads are paused on your account. Ask the Sky team if you would like them back.</p>}

      <section>
        <h2 className="mb-2 text-[15px] font-bold">Waiting for you {waiting.length > 0 && <span className={pill("brand")}>{waiting.length}</span>}</h2>
        {waiting.length === 0 ? (
          <p className={cn("p-6 text-center text-[14px]", S.card, S.muted)}>No new leads right now. We&apos;ll tell you the moment one arrives.</p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">{waiting.map((o) => <WaitingCard key={o.id} o={o} s={s} />)}</div>
        )}
      </section>

      {mine.length > 0 && (
        <section>
          <h2 className="mb-2 text-[15px] font-bold">Your claimed leads</h2>
          <div className="grid gap-3 lg:grid-cols-2">{mine.map((o) => <ClaimedCard key={o.id} o={o} s={s} />)}</div>
        </section>
      )}

      {past.length > 0 && (
        <section>
          <h2 className={cn("mb-2 text-[13px] font-bold uppercase tracking-wider", S.muted)}>Earlier</h2>
          <ul className={cn("divide-y text-[13.5px]", S.card, S.line)}>
            {past.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate"><b>{o.first_name}</b> · {o.need_text || humanize(o.category)}{o.city ? ` · ${o.city}` : ""}</span>
                <span className={pill("muted")}>{STATE_LABEL[o.state] ?? o.state}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Chips({ o, s }: { o: SkyOffer; s: Skin }) {
  const S = skin(s);
  const place = [o.city, o.lead_state].filter(Boolean).join(", ");
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]", S.muted)}>
      {o.category && <span className={pill("brand")}>{humanize(o.category)}</span>}
      {place && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{place}</span>}
      {o.budget && <span>Budget {budgetLabel(o.budget)}</span>}
    </div>
  );
}

function WaitingCard({ o, s }: { o: SkyOffer; s: Skin }) {
  const S = skin(s);
  const [claim, claimAct, claiming] = useActionState(claimSkyLeadAction, undefined);
  const [decl, declAct, declining] = useActionState(declineSkyLeadAction, undefined);
  const [asking, setAsking] = useState(false);
  useResultToast(claim);
  useResultToast(decl);
  const assigned = o.kind === "assigned";
  const slots = Math.max(0, o.max_claims - o.claims_count);
  const t = left(o.expires_at);
  return (
    <article className={cn("flex flex-col gap-3 p-4", S.card)}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={pill(assigned ? "warn" : "brand")}>{assigned ? "Assigned to you" : "First to claim"}</span>
        {!assigned && o.max_claims > 1 && <span className={cn("inline-flex items-center gap-1 text-[12px]", S.muted)}><Users className="size-3.5" />{slots} of {o.max_claims} places left</span>}
        {t && <span className={cn("ml-auto inline-flex items-center gap-1 text-[12px] font-semibold", S.muted)}><Clock className="size-3.5" />{t}</span>}
      </div>
      <div>
        <p className="font-display text-lg font-bold">{o.first_name} · {o.need_text || humanize(o.category) || "New enquiry"}</p>
        {o.brief && <p className={cn("mt-0.5 text-[13.5px]", S.muted)}>{o.brief}</p>}
      </div>
      <Chips o={o} s={s} />
      <p className={cn("inline-flex items-center gap-1.5 text-[12px]", S.muted)}><ShieldCheck className="size-3.5" />
        {o.contact_policy === "masked" ? "Contact stays with Sky — we connect the call for you." : `Phone${o.has_email ? " and e-mail" : ""} open when you ${assigned ? "accept" : "claim"}.`}
      </p>
      {asking ? (
        <form action={declAct} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="offer" value={o.id} />
          <select name="reason" className={cn(S.input, "!h-10 flex-1 basis-40")} defaultValue="">
            <option value="">Why? (optional)</option>
            <option>Not my kind of business</option><option>Too far away</option><option>Budget too low</option><option>Too busy right now</option>
          </select>
          <button disabled={declining} className={S.btn("dark", "sm")}>Pass</button>
          <button type="button" onClick={() => setAsking(false)} className={S.btn("outline", "sm")}>Back</button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <form action={claimAct} className="flex-1 basis-40">
            <input type="hidden" name="offer" value={o.id} />
            <button disabled={claiming} className={S.btn("primary", "md", "w-full")}><Hand className="mr-1.5 size-4" />{claiming ? "One moment…" : assigned ? "Accept lead" : "Claim lead"}</button>
          </form>
          <button type="button" onClick={() => setAsking(true)} className={S.btn("outline", "md")}><X className="mr-1 size-4" />{assigned ? "Decline" : "Not for me"}</button>
        </div>
      )}
    </article>
  );
}

function ClaimedCard({ o, s }: { o: SkyOffer; s: Skin }) {
  const S = skin(s);
  const [upd, updAct, saving] = useActionState(updateLeadAction, undefined);
  const [intro, introAct, asking] = useActionState(introSkyLeadAction, undefined);
  useResultToast(upd);
  useResultToast(intro);
  const masked = o.contact_policy === "masked";
  const wa = o.phone?.replace(/\D/g, "");
  const status = o.pipeline_status ?? "new";
  return (
    <article className={cn("flex flex-col gap-3 p-4", S.card)}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-display text-lg font-bold">{o.name ?? o.first_name}</p>
        <span className={pill(TONE[status])}>{status}</span>
      </div>
      <p className="text-[14px]">{o.need_text || humanize(o.category)}</p>
      <Chips o={o} s={s} />
      {masked ? (
        <div className={cn("flex flex-wrap items-center gap-2 rounded-xl p-3 text-[13px]", S.soft)}>
          <ShieldCheck className="size-4 shrink-0 text-brand" />
          <span className="min-w-0 flex-1">Contact is kept by Sky. {o.intro_requested_at ? "Introduction requested — the Sky team will reach out." : "Ask us to connect you."}</span>
          {!o.intro_requested_at && (
            <form action={introAct}><input type="hidden" name="offer" value={o.id} /><button disabled={asking} className={S.btn("primary", "sm")}>Introduce us</button></form>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {o.phone && <a href={`tel:${o.phone}`} className={S.btn("dark", "sm")}><Phone className="mr-1.5 size-4" />{o.phone}</a>}
          {wa && <a href={`https://wa.me/${wa.length === 10 ? `91${wa}` : wa}`} target="_blank" rel="noreferrer" className={S.btn("outline", "sm")}><MessageCircle className="mr-1.5 size-4" />WhatsApp</a>}
          {o.email && <a href={`mailto:${o.email}`} className={S.btn("outline", "sm")}><Mail className="mr-1.5 size-4" />Email</a>}
        </div>
      )}
      {o.member_lead_id && (
        <form action={updAct} className="flex flex-wrap items-end gap-2 border-t pt-3 border-line">
          <input type="hidden" name="id" value={o.member_lead_id} />
          <input type="hidden" name="notes" value={o.notes ?? ""} />
          <label className="min-w-0 flex-1 basis-32"><span className={S.label}>Where is it?</span>
            <select name="status" defaultValue={status} className={cn(S.input, "!h-10")}>{STATUSES.map((x) => <option key={x} value={x}>{humanize(x)}</option>)}</select>
          </label>
          <button disabled={saving} className={S.btn("primary", "sm")}>Update</button>
        </form>
      )}
    </article>
  );
}

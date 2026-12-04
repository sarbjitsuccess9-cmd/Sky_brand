"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { BadgeCheck, CheckCircle2, Globe, Loader2, PhoneCall, Upload, XCircle } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { PayButton } from "@/features/payments/components/PayButton";
import { checkDomainAction, claimDomainAction, importAdStatsAction, linkAdAccountAction, requestAdProfileAction, requestServiceAction } from "../actions";
import { AD_PROFILE_FEE, AD_PROFILE_GST, SKY_DOMAIN } from "../config";
import { useResultToast } from "./hooks";
import { MiniChart } from "./MiniChart";
import { pill, skin, type Skin } from "./skin";
import type { AdAccount, AdDay, Domain } from "../queries";
import { cn } from "@/lib/utils";

const E = skin("engine");
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const num = (n: number) => n.toLocaleString("en-IN");

/* ── Brand domain: name.skybrand.in or your own ───────────────────────────────────────── */
export function DomainPicker({ skin: s, mine, suggestion }: { skin: Skin; mine: Domain[]; suggestion: string }) {
  const S = skin(s);
  const [mode, setMode] = useState<"sky" | "own">("sky");
  const [name, setName] = useState(suggestion);
  const [check, setCheck] = useState<{ ok: boolean; fqdn: string; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [state, action, pending] = useActionState(claimDomainAction, undefined);
  useResultToast(state);
  const run = useRef(0);
  useEffect(() => {
    if (mode !== "sky" || name.trim().length < 3) return setCheck(null);
    const id = ++run.current;
    setBusy(true);
    const t = setTimeout(async () => {
      const r = await checkDomainAction(name);
      if (id === run.current) {
        setCheck(r);
        setBusy(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [name, mode]);

  return (
    <div className={cn("p-5", S.card)}>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand"><Globe className="size-5" /></span>
        <div>
          <h3 className="text-[16px] font-bold">Make your brand findable</h3>
          <p className={cn("text-[13px]", S.muted)}>Pick a name — it becomes <b>yourname.{SKY_DOMAIN}</b>. Search engines and ads need a domain; free with every plan.</p>
        </div>
      </div>
      <div className={cn("mt-4 grid grid-cols-2 gap-1 rounded-full p-1 text-[13px] font-semibold sm:w-72", S.soft)}>
        {([["sky", `.${SKY_DOMAIN} name`], ["own", "My own domain"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setMode(k)} className={cn("rounded-full py-1.5 transition", mode === k ? "bg-brand text-white shadow-glow" : S.muted)}>{l}</button>
        ))}
      </div>
      <form action={action} className="mt-4 flex flex-wrap items-start gap-2">
        <input type="hidden" name="type" value={mode} />
        <div className="min-w-[220px] flex-1">
          <div className="flex items-center">
            <input name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={mode === "sky" ? "your-brand" : "mybrand.com"} className={cn(S.input, mode === "sky" && "rounded-r-none")} autoComplete="off" />
            {mode === "sky" && <span className={cn("flex h-11 items-center rounded-r-xl border border-l-0 px-3 text-[13px] font-semibold", S.line, S.soft)}>.{SKY_DOMAIN}</span>}
          </div>
          {mode === "sky" && (
            <p className={cn("mt-1.5 flex min-h-5 items-center gap-1.5 text-[12.5px]", check?.ok ? "text-ok" : "text-sale")}>
              {busy ? <><Loader2 className="size-3.5 animate-spin text-faint" /> <span className="text-faint">Checking…</span></> : check ? (check.ok ? <><CheckCircle2 className="size-3.5" /> {check.fqdn} is available</> : <><XCircle className="size-3.5" /> {check.reason}</>) : null}
            </p>
          )}
        </div>
        <button disabled={pending || (mode === "sky" && !check?.ok)} className={S.btn("primary")}>{mode === "sky" ? "Claim this name" : "Link my domain"}</button>
      </form>
      {mine.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {mine.map((d) => (
            <li key={d.id} className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold", S.line)}>
              <BadgeCheck className="size-4 text-ok" /> {d.fqdn}
              <span className={pill(d.status === "live" || d.status === "claimed" ? "ok" : "warn")}>{d.status.replace("_", " ")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── "Start with an agent": live chat, a call, or a recorded request ──────────────────── */
export function AgentStart({ skin: s, topic, kind, title, body, free, phone, icon }: { skin: Skin; topic: string; kind: string; title: string; body: string; free: boolean; phone: string; icon: React.ReactNode }) {
  const S = skin(s);
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(requestServiceAction, undefined);
  useResultToast(state, () => setOpen(false));
  return (
    <div className={cn("flex flex-col p-5", S.card)}>
      <div className="flex items-start justify-between gap-2">
        <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand">{icon}</span>
        <span className={pill(free ? "ok" : "warn")}>{free ? "Included in your plan" : "Quoted on call"}</span>
      </div>
      <h3 className="mt-3 text-[16px] font-bold">{title}</h3>
      <p className={cn("mt-1 flex-1 text-[13px] leading-relaxed", S.muted)}>{body}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <LiveChatButton topic={topic} label="Live chat" className="h-10 px-4 text-[13px]" />
        <CallbackButton topic={topic} label="Get a call" className="h-10 px-4 text-[13px]" />
        <button type="button" onClick={() => setOpen(true)} className={S.btn("outline", "sm", "h-10")}>Start with an agent</button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <form action={action} className="space-y-4 p-5">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="subject" value={topic} />
          <p className="text-[13px] text-muted">An agent will call you, understand your business and set this up with you. {free ? "It's included in your plan." : "They'll share the price on the call — nothing is charged now."}</p>
          <label className="block"><span className={E.label}>Phone</span><input name="phone" required defaultValue={phone} className={E.input} /></label>
          <label className="block"><span className={E.label}>Anything we should know? (optional)</span><textarea name="notes" rows={3} className={E.textarea} /></label>
          <button disabled={pending} className={E.btn("primary", "md", "w-full")}><PhoneCall className="mr-2 size-4" /> Ask an agent to start</button>
        </form>
      </Sheet>
    </div>
  );
}

/* ── Ad history tracker (Amazon Ads · Meta · YouTube/Google Ads) ─────────────────────── */
type Def = { slug: string; name: string; hint: string };
export function AdAccountCard({ skin: s, def, account, history, phone }: { skin: Skin; def: Def; account: AdAccount | null; history: AdDay[]; phone: string }) {
  const S = skin(s);
  const [sheet, setSheet] = useState<null | "link" | "import" | "agent">(null);
  const [reqId, setReqId] = useState<number | null>(account?.request_id ?? null);
  const [l, linkAction, lp] = useActionState(linkAdAccountAction, undefined);
  const [r, agentAction, ap] = useActionState(requestAdProfileAction, undefined);
  const [i, importAction, ip] = useActionState(importAdStatsAction, undefined);
  useResultToast(l, () => setSheet(null));
  useResultToast(r, (x) => {
    if (x.id) setReqId(x.id);
    setSheet(null);
  });
  useResultToast(i, () => setSheet(null));

  const total = (k: keyof AdDay) => history.reduce((n, d) => n + Number(d[k] ?? 0), 0);
  const impressions = total("impressions"), clicks = total("clicks"), spend = total("spend"), sales = total("sales"), conv = total("conversions");
  const linked = account && account.has_profile && ["linked", "active"].includes(account.status);
  const waiting = account && !account.has_profile;
  const dates = history.map((d) => d.stat_date.slice(5));

  return (
    <div className={cn("flex flex-col p-5", S.card)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-bold">{def.name}</h3>
          <p className={cn("text-[12.5px]", S.muted)}>{def.hint}</p>
        </div>
        {linked ? <span className={pill("ok")}>Tracking free</span> : waiting ? <span className={pill("warn")}>{account.status === "setup_paid" ? "Agent setting up" : "Setup requested"}</span> : <span className={pill("muted")}>Not linked</span>}
      </div>

      {linked ? (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
            {[
              ["Impressions", num(impressions)],
              ["Clicks", `${num(clicks)}${impressions ? ` · ${((clicks / impressions) * 100).toFixed(1)}%` : ""}`],
              ["Spend", inr(spend)],
              [def.slug === "amazon_ads" ? "ACOS" : "Conversions", def.slug === "amazon_ads" ? (sales ? `${((spend / sales) * 100).toFixed(1)}%` : "—") : num(conv)],
            ].map(([k, v]) => (
              <div key={k}>
                <p className={cn("text-[11px] font-semibold uppercase tracking-wider", S.muted)}>{k}</p>
                <p className="font-display text-[17px] font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          {history.length > 0 ? (
            <div className={cn("mt-3", S.accent)}>
              <MiniChart values={history.map((d) => d.impressions)} labels={dates} />
              <p className={cn("mt-1 text-[11px]", S.muted)}>Daily impressions · last {history.length} days</p>
            </div>
          ) : (
            <p className={cn("mt-4 rounded-xl p-3 text-[13px]", S.soft, S.muted)}>No numbers yet — import your daily export to see your history.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setSheet("import")} className={S.btn("dark", "sm")}><Upload className="mr-1.5 size-4" /> Import daily numbers</button>
            <span className={cn("self-center text-[12px]", S.muted)}>Account: {account!.account_ref}</span>
          </div>
        </>
      ) : waiting ? (
        <div className={cn("mt-4 rounded-xl p-4 text-[13px]", S.soft)}>
          {account.status === "setup_paid" ? (
            <p>Paid — thank you! Our agent is creating your {def.name} profile and will call you.</p>
          ) : reqId ? (
            <>
              <p className="mb-3">Our agents create and verify your profile for <b>{inr(AD_PROFILE_FEE)} + {AD_PROFILE_GST}% GST</b>. Pay now to start{" "}— we&apos;ll call you within a working day.</p>
              <PayButton input={{ purpose: "agent_setup", refId: String(reqId), amount: AD_PROFILE_FEE, gstPercent: AD_PROFILE_GST, description: `Ad profile setup — ${def.name}` }} label={`Pay ${inr(AD_PROFILE_FEE * (1 + AD_PROFILE_GST / 100))} to start`} size="sm" />
            </>
          ) : null}
        </div>
      ) : (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => setSheet("link")} className={cn("rounded-xl border p-3 text-left transition hover:border-brand", S.line)}>
            <p className="text-[13.5px] font-semibold">I already have an account</p>
            <p className={cn("text-[12px]", S.muted)}>Track your whole history — free.</p>
          </button>
          <button type="button" onClick={() => setSheet("agent")} className={cn("rounded-xl border p-3 text-left transition hover:border-brand", S.line)}>
            <p className="text-[13.5px] font-semibold">I don&apos;t have a profile</p>
            <p className={cn("text-[12px]", S.muted)}>Our agents create it — {inr(AD_PROFILE_FEE)} + GST.</p>
          </button>
        </div>
      )}

      <Sheet open={sheet === "link"} onClose={() => setSheet(null)} title={`Link ${def.name}`}>
        <form action={linkAction} className="space-y-4 p-5">
          <input type="hidden" name="platform" value={def.slug} />
          <p className="text-[13px] text-muted">Your history tracker is free. Enter your ad account id (or profile link); then import your daily numbers or ask an agent to do it with you.</p>
          <label className="block"><span className={E.label}>Ad account id / link</span><input name="account_ref" required className={E.input} placeholder="e.g. act_1234567890" /></label>
          <button disabled={lp} className={E.btn("primary", "md", "w-full")}>Link account</button>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <LiveChatButton topic={`ads:${def.slug}`} label="Connect with agent help" variant="outline" className="h-10 px-4 text-[13px]" />
          </div>
        </form>
      </Sheet>
      <Sheet open={sheet === "agent"} onClose={() => setSheet(null)} title={`Create my ${def.name} profile`}>
        <form action={agentAction} className="space-y-4 p-5">
          <input type="hidden" name="platform" value={def.slug} />
          <div className="rounded-2xl bg-brand-50 p-4 text-[13.5px]">
            <p className="font-semibold">{inr(AD_PROFILE_FEE)} + {AD_PROFILE_GST}% GST per platform</p>
            <p className="mt-1 text-muted">Our agents set up and verify the account, connect your payment method and brief your first campaign.</p>
          </div>
          <label className="block"><span className={E.label}>Phone</span><input name="phone" required defaultValue={phone} className={E.input} /></label>
          <button disabled={ap} className={E.btn("primary", "md", "w-full")}>Request setup</button>
        </form>
      </Sheet>
      <Sheet open={sheet === "import"} onClose={() => setSheet(null)} title="Import daily numbers">
        <form action={importAction} className="space-y-4 p-5">
          <input type="hidden" name="account_id" value={account?.id ?? 0} />
          <p className="text-[13px] text-muted">Paste rows from your {def.name} export (CSV). One day per row — existing days are updated.</p>
          <textarea name="csv" rows={9} required className={cn(E.textarea, "font-mono text-[12px]")} defaultValue={"date,impressions,clicks,spend,conversions,sales\n2026-11-30,12400,310,1850,22,15400"} />
          <button disabled={ip} className={E.btn("primary", "md", "w-full")}>Import</button>
        </form>
      </Sheet>
    </div>
  );
}

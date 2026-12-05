"use client";

import { CheckCircle2, Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Form";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { PayButton } from "@/features/payments/components/PayButton";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BANDS, CAPACITY_TIERS, FEATURES, type Quote } from "../engine/bill";
import { describeComponentMsg } from "../engine/describe";
import type { Plan } from "../engine/types";
import { Glossified, Hint, tone } from "../ui/kit";
import { MODELS, inr, type BizIntake, type Health } from "../ui/model";
import { SustainMeter } from "../ui/kit";
import { useT } from "../i18n";
import { toneOf } from "./Story";

export function ComplianceStep({ plan, hasRepeat, checks, setChecks, name, programId }: { plan: Plan; hasRepeat: boolean; checks: boolean[]; setChecks: (c: boolean[]) => void; name: string; programId: number }) {
  const { t } = useT();
  const auto: [boolean, string][] = [
    [true, "Every payout in this plan is triggered by a real product order. Nothing is paid for joining fees alone."],
    [hasRepeat, hasRepeat ? "Your plan rewards repeat purchases, not just recruiting." : "Your plan pays almost only on joining orders. Add repeat-purchase income so it rewards real product use."],
    [plan.components.length <= 6, plan.components.length <= 6 ? "The plan is simple enough to explain in one minute." : "Seven or more income types is hard to explain honestly. Consider trimming."],
    [true, "Sky does not promise members any income. You must not either."],
  ];
  const acks = ["Members earn only from genuine product sales and repurchases, never from joining or recruiting fees alone.", "I will not advertise guaranteed or unrealistic income, and I will show members this plan in plain words.", "I understand I am responsible for registrations, taxes and legal compliance in every state where I operate."];
  return (
    <div className="space-y-5">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {auto.map(([okk, t], i) => (
          <div key={i} className={cn("flex gap-3 rounded-2xl border-2 p-3.5 text-[14px]", okk ? "border-emerald-200 bg-emerald-50" : "border-amber-300 bg-amber-50")}>
            {okk ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" /> : <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />}
            {t}
          </div>
        ))}
      </div>
      <div className="rounded-3xl border-2 border-violet-200 bg-violet-50/60 p-4">
        <p className="mb-3 font-display text-lg font-extrabold">{t("comp.confirm")}</p>
        <div className="space-y-2.5">
          {acks.map((t, i) => (
            <div key={i} className={cn("flex items-center gap-3 rounded-2xl border-2 bg-white p-3.5 text-[14px] font-medium transition", checks[i] ? "border-emerald-300" : "border-line")}>
              <span className="min-w-0 flex-1">{t}</span>
              <LiquidToggle checked={checks[i]!} onChange={(v: boolean) => setChecks(checks.map((x, j) => (j === i ? v : x)))} label={`Confirm ${i + 1}`} />
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-3xl border-2 border-amber-300 bg-amber-50 p-4 text-[14px]">
        <b className="flex items-center gap-2"><ShieldCheck className="size-5" /> {t("comp.legal")}</b>
        <p className="mt-1.5 text-[13.5px]">Direct-selling and network-marketing rules, registrations, GST, consumer-protection and anti-pyramid laws differ by state. Sky provides the software; it cannot give legal advice. An expert can review your plan before launch.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <CallbackButton topic="mlm-business" context={`Compliance review of "${name}" (program ${programId})`} label={t("comp.expert")} variant="solid" />
          <LiveChatButton topic="mlm-business" context={`Compliance question — program ${programId}`} label={t("comp.ask")} variant="outline" />
        </div>
      </div>
    </div>
  );
}

export function SummaryStep(p: {
  plan: Plan; intake: BizIntake; quote: Quote; health: Health | null; capacity: number; setCapacity: (n: number) => void; features: string[]; setFeatures: (f: string[]) => void;
  ack: boolean; errors: string[]; pending: boolean; billId: number | null; resetBill: () => void; makeBill: () => void; offline: boolean; onPaid: (r: string) => void; name: string; programId: number;
}) {
  const { plan, intake, quote, health } = p;
  const { t, msg } = useT();
  const m = MODELS.find((x) => x.key === intake.model);
  return (
    <div className="space-y-6">
      <section>
        <h3 className="font-display text-xl font-extrabold">{t("sum.glance")}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plan.components.map((c) => {
            const t = tone(toneOf(c.type));
            return (
              <div key={c.id} className="overflow-hidden rounded-3xl border-2 border-line bg-white">
                <div className={cn("bg-gradient-to-r px-4 py-2.5 font-display text-[15px] font-extrabold text-white", t.grad, toneOf(c.type) === "amber" && "text-amber-950")}>{c.type === "extra" ? String(c.params.name ?? "Custom bonus") : msg({ k: `comp.${c.type}` })}</div>
                <p className="p-4 text-[13.5px] leading-snug"><Glossified text={msg(describeComponentMsg(c, plan)).replace(/^[^:\d₹%]{2,40}: /, "")} /></p>
              </div>
            );
          })}
          <div className="overflow-hidden rounded-3xl border-2 border-line bg-white">
            <div className="bg-gradient-to-r from-slate-700 to-slate-900 px-4 py-2.5 font-display text-[15px] font-extrabold text-white">{t("sum.biz")}</div>
            <ul className="space-y-1 p-4 text-[13.5px]">
              {m && <li><b>{m.title}</b></li>}
              {intake.offers.map((o) => <li key={o.id} className="flex justify-between gap-2"><span className="truncate">{o.name}</span><b>{inr(o.price)}{o.kind === "subscription" ? (o.period === "yearly" ? " / yr" : " / mo") : ""}</b></li>)}
              <li className="text-muted">About {intake.expected.toLocaleString("en-IN")} members expected</li>
              <li className="text-muted">Payout day {intake.payoutDay}, TDS {intake.tdsPct}%, minimum withdrawal {inr(intake.minWithdraw)}</li>
            </ul>
          </div>
        </div>
        <div className="mt-3 max-w-xl"><SustainMeter h={health} /></div>
      </section>

      <section className="rounded-3xl border-2 border-brand/25 bg-white p-4 sm:p-5">
        <h3 className="font-display text-xl font-extrabold">{t("bill.title")}</h3>
        <ul className="mt-3 divide-y divide-line text-[14px]">
          {quote.lines.map((l, i) => (
            <li key={i} className="flex items-start justify-between gap-3 py-3">
              <span className="flex min-w-0 gap-3"><span className={cn("mt-1 size-3 shrink-0 rounded-full", l.amount < 0 ? "bg-emerald-500" : i === 0 ? "bg-brand" : "bg-glow")} /><span><b className="font-bold">{msg(l.labelMsg)}</b><span className="block text-[12.5px] text-muted">{msg(l.detailMsg)}</span></span></span>
              <span className={cn("shrink-0 font-display text-[16px] font-extrabold", l.amount < 0 && "text-emerald-600")}>{l.amount < 0 ? "−" : ""}{formatINR(Math.abs(l.amount))}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-2 space-y-1 border-t-2 border-line pt-3 text-[14px]">
          <div className="flex justify-between"><dt className="text-muted">{t("bill.subtotal")}</dt><dd className="font-bold">{formatINR(quote.subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">{t("bill.gst", { n: quote.gstPercent })}</dt><dd className="font-bold">{formatINR(quote.gst)}</dd></div>
          <div className="flex items-baseline justify-between text-[18px]"><dt className="font-extrabold">{t("bill.total")}</dt><dd className="font-display text-2xl font-extrabold text-brand">{formatINR(quote.total)}</dd></div>
        </dl>
        <p className="mt-3 rounded-xl bg-mist px-3 py-2 text-[12.5px] text-muted"><b className="text-ink">{quote.tier === "normal" ? "Normal plan" : quote.tier === "powerful" ? "Powerful plan" : "Custom plan"}.</b> Normal plans cost {formatINR(BANDS.normal.min)} to {formatINR(BANDS.normal.max)}; powerful plans {formatINR(BANDS.powerful.min)} to {formatINR(BANDS.powerful.max)}. More ways to pay, ranks, members and extras move you up.</p>
        <Hint>You pay once to set the programme up. Members then buy your products from you, and the plan pays them out of those sales.</Hint>
      </section>

      <section className="rounded-3xl border-2 border-line bg-white p-4 sm:p-5">
        <h3 className="mb-3 font-display text-lg font-extrabold">{t("bill.addons")}</h3>
        <div className="space-y-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold">{t("bill.capacity")}</label>
            <Select className="max-w-xs" value={String(CAPACITY_TIERS.find((t) => p.capacity <= t.members)?.members ?? 250)} onChange={(e) => { p.setCapacity(Number(e.target.value)); p.resetBill(); }}>
              {CAPACITY_TIERS.map((t) => <option key={t.members} value={t.members}>{t.label}{t.price ? ` (+${formatINR(t.price)})` : ""}</option>)}
            </Select>
          </div>
          {FEATURES.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-line px-3.5 py-2.5">
              <span className="text-[14px] font-bold">{f.label} <span className="font-normal text-muted">· +{formatINR(f.price)}</span><span className="block text-[12.5px] font-normal text-muted">{f.help}</span></span>
              <LiquidToggle checked={p.features.includes(f.id)} onChange={(v: boolean) => { p.setFeatures(v ? [...p.features, f.id] : p.features.filter((x) => x !== f.id)); p.resetBill(); }} label={f.label} />
            </div>
          ))}
        </div>
      </section>

      {!p.ack && <p className="flex gap-2 text-[13.5px] font-semibold text-sale"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> Switch on the three confirmations in step 8 to continue.</p>}
      {quote.needsCall ? (
        <div className="rounded-2xl border-2 border-brand/30 bg-brand/5 p-4 text-[14px]">A plan this large is priced after a quick call, so we can scope it properly.</div>
      ) : p.billId ? (
        <div className="rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-4">
          <p className="text-[15px] font-bold">{t("bill.locked", { amt: formatINR(quote.total) })}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <PayButton input={{ purpose: "mlm_plan", refId: String(p.billId), amount: quote.subtotal, gstPercent: quote.gstPercent, description: `MLM business plan setup — ${p.name}` }} label={t("bill.pay", { amt: formatINR(quote.total) })} size="lg" onDone={p.onPaid} />
          </div>
          {p.offline && <p className="mt-2 text-[13px] text-muted">Payment noted. We will confirm it and switch your programme on.</p>}
        </div>
      ) : (
        <Button size="lg" disabled={!p.ack || p.pending || p.errors.length > 0} onClick={p.makeBill}>{p.pending ? <Loader2 className="size-4 animate-spin" /> : null} {t("bill.lock")}</Button>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <span className="text-[13.5px] font-semibold">{t("bill.talk")}</span>
        <CallbackButton topic="mlm-business" context={`Plan quote ${formatINR(quote.total)} — program ${p.programId}`} label={t("bill.call")} />
        <LiveChatButton topic="mlm-business" context={`Plan quote — program ${p.programId}`} label={t("bill.chat")} variant="outline" />
      </div>
    </div>
  );
}

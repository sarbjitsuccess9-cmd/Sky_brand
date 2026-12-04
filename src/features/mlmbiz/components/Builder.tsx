"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, Plus, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Form";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { PayButton } from "@/features/payments/components/PayButton";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BANDS, CAPACITY_TIERS, FEATURES, quoteBill } from "../engine/bill";
import { describeComponent, describePlan, exampleFor, exampleForPlan } from "../engine/describe";
import { validatePlan } from "../engine/evaluate";
import { PARAM_DEFS, TYPE_LABEL } from "../engine/params";
import { clonePlan, comp, DEFAULT_RULES, type Template } from "../engine/templates";
import type { ComponentType, Plan } from "../engine/types";
import { ackComplianceAction, createBillAction, offlinePaymentNoticeAction, saveDraftAction, saveProductsAction } from "../actions";
import { Num, ParamEditor, RankEditor } from "./ParamEditor";
import { Simulator } from "./Simulator";

export type BuilderProps = {
  program: { id: number; name: string; tagline: string; goal: "recruit" | "retail" | "both"; status: string; step: number; templateSlug: string | null; capacity: number; features: string[]; complianceAck: boolean; plan: Plan | null; staffNote: string | null };
  templates: Template[];
  products: { id: number; name: string; price: number; image_path: string | null; selected: number }[];
  bill: { id: number; total: number; subtotal: number; status: string } | null;
};

const STEPS = [
  ["Products & goal", "What are you selling, and what should the plan reward?"],
  ["Pick a structure", "Start from a proven plan. You can change everything after."],
  ["Tune the numbers", "Percentages, levels and pair sizes — one at a time."],
  ["Who qualifies", "Decide who gets paid, and when."],
  ["Caps, carry & ranks", "Keep payouts predictable and reward growth."],
  ["Your own bonuses", "Add bonuses only your brand has."],
  ["Test it with a team", "Drag people into a sample team and watch the payouts."],
  ["Compliance check", "Genuine products, honest income, your state's rules."],
  ["Your bill & go live", "Priced by the resources your plan uses."],
] as const;

const FAMILIES = [["all", "All"], ["binary", "Binary"], ["unilevel", "Unilevel"], ["matrix", "Matrix"], ["rank", "Ranks"], ["hybrid", "Hybrid"], ["other", "Other"]] as const;
const sectionTitle = "font-display text-xl font-bold tracking-tight sm:text-2xl";

export function Builder({ program, templates, products, bill }: BuilderProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [step, setStep] = useState(Math.min(9, Math.max(1, program.step)));
  const [plan, setPlan] = useState<Plan>(program.plan ?? { components: [], ranks: [], rules: { ...DEFAULT_RULES } });
  const [name, setName] = useState(program.name);
  const [goal, setGoal] = useState(program.goal);
  const [capacity, setCapacity] = useState(program.capacity);
  const [features, setFeatures] = useState<string[]>(program.features);
  const [slug, setSlug] = useState<string | null>(program.templateSlug);
  const [picked, setPicked] = useState<number[]>(products.filter((p) => p.selected).map((p) => p.id));
  const [ack, setAck] = useState(program.complianceAck);
  const [checks, setChecks] = useState<boolean[]>([program.complianceAck, program.complianceAck, program.complianceAck]);
  const [fam, setFam] = useState<(typeof FAMILIES)[number][0]>("all");
  const [err, setErr] = useState<string | null>(null);
  const [billId, setBillId] = useState<number | null>(bill && bill.status === "quote" ? bill.id : null);
  const [offline, setOffline] = useState(program.status === "pending_review");

  const quote = useMemo(() => quoteBill(plan, capacity, features), [plan, capacity, features]);
  const errors = useMemo(() => validatePlan(plan), [plan]);
  const hasRepeat = plan.components.some((c) => ["unilevel", "repurchase", "matrix", "generation", "stairstep", "monoline", "pool"].includes(c.type) || (c.type === "direct" && c.params.firstOnly === false) || (c.type === "binary" && plan.rules.repurchaseCounts));
  const rankUse = { pct: plan.components.some((c) => c.type === "stairstep"), pool: plan.components.some((c) => c.type === "pool"), cap: plan.components.some((c) => c.type === "rank_cap") };

  const updComp = (id: string, params: Record<string, number | boolean | string | number[]>) => setPlan((p) => ({ ...p, components: p.components.map((c) => (c.id === id ? { ...c, params } : c)) }));
  const addComp = (t: ComponentType) => setPlan((p) => ({ ...p, components: [...p.components, comp(t)], ranks: p.ranks.length || !["stairstep", "generation", "pool", "rank_cap"].includes(t) ? p.ranks : clonePlan({ components: [], rules: p.rules, ranks: templates.find((x) => x.plan.ranks.length)?.plan.ranks ?? [] }).ranks }));

  const save = (next: number, extra: Parameters<typeof saveDraftAction>[0] = {}) =>
    start(async () => {
      setErr(null);
      const r = await saveDraftAction({ step: next, name, goal, capacity, features, templateSlug: slug, ...(step >= 2 ? { plan } : {}), ...(extra as object) });
      if (step === 1) await saveProductsAction(picked);
      if (!r?.ok) return setErr(r?.error ?? "Couldn't save. Try again.");
      setStep(next);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

  const canNext = step === 2 ? plan.components.length > 0 : step === 3 ? errors.length === 0 : step === 1 ? name.trim().length >= 2 : true;
  const lock = program.status === "live" || program.status === "paused";

  const pickTemplate = (t: Template) => {
    setPlan(clonePlan(t.plan));
    setSlug(t.slug);
    setGoal(t.goal === "both" ? goal : t.goal);
  };

  const makeBill = () =>
    start(async () => {
      setErr(null);
      await saveDraftAction({ step: 9, plan, capacity, features });
      await ackComplianceAction(true);
      const r = await createBillAction();
      if (!r?.ok || !r.billId) return setErr(r?.error ?? "Couldn't prepare your bill.");
      setBillId(r.billId);
    });

  return (
    <div className="pb-28">
      <ol className="no-scrollbar -mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {STEPS.map(([t], i) => {
          const n = i + 1;
          const done = n < step;
          return (
            <li key={t} className="shrink-0">
              <button
                type="button"
                onClick={() => (n <= step || plan.components.length ? setStep(n) : null)}
                className={cn("flex h-10 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition", n === step ? "border-brand bg-brand text-white" : done ? "border-ok/40 bg-ok/10 text-ok" : "border-line bg-white text-muted")}
              >
                <span className={cn("grid size-5 place-items-center rounded-full text-[11px]", n === step ? "bg-white/25" : done ? "bg-ok text-white" : "bg-mist")}>{done ? <Check className="size-3" /> : n}</span>
                <span className="hidden sm:inline">{t}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className={cn("grid gap-6", step !== 7 && "lg:grid-cols-[1fr_320px]")}>
        <section className="min-w-0">
          <p className="eyebrow mb-1 text-brand">Step {step} of 9</p>
          <h2 className={sectionTitle}>{STEPS[step - 1]![0]}</h2>
          <p className="mb-5 mt-1 text-[14px] text-muted">{STEPS[step - 1]![1]}</p>

          {program.status === "pending_review" && (
            <div className="mb-4 rounded-2xl border border-brand/30 bg-brand/5 p-4 text-[14px]">Your payment is noted. Our team confirms it and switches your programme on — usually within a few hours.</div>
          )}
          {program.staffNote && <div className="mb-4 rounded-2xl border border-gold/40 bg-gold/10 p-4 text-[14px]">Note from our team: {program.staffNote}</div>}

          {step === 1 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold">Name of your network</label>
                  <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold">How many members do you expect in year one?</label>
                  <Select value={String(CAPACITY_TIERS.find((t) => capacity <= t.members)?.members ?? 250)} onChange={(e) => setCapacity(Number(e.target.value))}>
                    {CAPACITY_TIERS.map((t) => (
                      <option key={t.members} value={t.members}>{t.label}</option>
                    ))}
                  </Select>
                </div>
              </div>
              <div>
                <label className="mb-2 block text-[13px] font-semibold">What should the plan reward most?</label>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {([["recruit", "Building a team", "Pay for growing the network"], ["retail", "Selling products", "Pay for repeat purchases"], ["both", "A bit of both", "Balanced income"]] as const).map(([k, t, d]) => (
                    <button key={k} type="button" onClick={() => setGoal(k)} className={cn("rounded-2xl border p-4 text-left transition", goal === k ? "border-brand bg-brand/5 ring-2 ring-brand/20" : "border-line bg-white hover:border-ink")}>
                      <b className="block text-[15px]">{t}</b>
                      <span className="text-[13px] text-muted">{d}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-semibold">Which of your products will members buy?</label>
                <p className="mb-2.5 text-[13px] text-muted">Income must come from real product sales. You can add more later, including B2B stock from Sky sellers.</p>
                {products.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line p-5 text-[14px] text-muted">
                    You haven&apos;t added products yet. <a className="font-semibold text-brand underline" href="/engine/products">Add products</a> — or carry on and pick B2B products after you go live.
                  </div>
                ) : (
                  <div className="grid max-h-80 gap-2 overflow-y-auto rounded-2xl border border-line p-2 sm:grid-cols-2">
                    {products.map((p) => {
                      const on = picked.includes(p.id);
                      return (
                        <button key={p.id} type="button" onClick={() => setPicked((a) => (on ? a.filter((x) => x !== p.id) : [...a, p.id]))} className={cn("flex items-center gap-3 rounded-xl border p-2.5 text-left transition", on ? "border-brand bg-brand/5" : "border-line hover:border-ink")}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {p.image_path ? <img src={p.image_path} alt="" className="size-11 shrink-0 rounded-lg object-cover" /> : <span className="size-11 shrink-0 rounded-lg bg-mist" />}
                          <span className="min-w-0 flex-1">
                            <b className="block truncate text-[13.5px]">{p.name}</b>
                            <span className="text-[12.5px] text-muted">{formatINR(p.price)}</span>
                          </span>
                          <span className={cn("grid size-6 place-items-center rounded-full border", on ? "border-brand bg-brand text-white" : "border-line")}>{on && <Check className="size-3.5" />}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
                {FAMILIES.map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setFam(k)} className={cn("h-10 shrink-0 rounded-full border px-4 text-[13.5px] font-semibold", fam === k ? "border-ink bg-ink text-white" : "border-line bg-white")}>{l}</button>
                ))}
                <button type="button" onClick={() => { setPlan({ components: [], ranks: [], rules: { ...DEFAULT_RULES } }); setSlug(null); setStep(3); }} className="h-10 shrink-0 rounded-full border border-dashed border-brand px-4 text-[13.5px] font-semibold text-brand">Build from scratch</button>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                {templates.filter((t) => fam === "all" || t.family === fam).map((t) => {
                  const on = slug === t.slug;
                  const ex = exampleForPlan(t.plan);
                  return (
                    <button key={t.slug} type="button" onClick={() => pickTemplate(t)} className={cn("flex flex-col rounded-2xl border bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift", on ? "border-brand ring-2 ring-brand/25" : "border-line")}>
                      <span className="flex items-center gap-2">
                        <b className="font-display text-[16px] leading-tight">{t.name}</b>
                        {on && <CheckCircle2 className="ml-auto size-5 shrink-0 text-brand" />}
                      </span>
                      <span className="mt-1 text-[13.5px] text-muted">{t.summary}</span>
                      {ex.slice(0, 2).map((e) => (
                        <span key={e} className="mt-2 rounded-lg bg-mist px-2.5 py-1.5 text-[12.5px] font-medium">{e}</span>
                      ))}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {plan.components.filter((c) => c.type !== "extra").map((c) => (
                <div key={c.id} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <h3 className="font-display text-[17px] font-bold">{TYPE_LABEL[c.type]}</h3>
                    <button type="button" aria-label={`Remove ${TYPE_LABEL[c.type]}`} onClick={() => setPlan((p) => ({ ...p, components: p.components.filter((x) => x.id !== c.id) }))} className="ml-auto grid size-10 place-items-center rounded-full text-muted hover:bg-mist hover:text-sale"><Trash2 className="size-4" /></button>
                  </div>
                  {PARAM_DEFS[c.type].some((d) => d.group === "core") ? <ParamEditor comp={c} groups={["core"]} onChange={(p) => updComp(c.id, p)} /> : <p className="text-[13.5px] text-muted">Nothing to tune here — set it up in the next steps.</p>}
                  <p className="mt-3 rounded-lg bg-mist px-3 py-2 text-[12.5px] font-medium">{exampleFor(c, plan) || describeComponent(c, plan)}</p>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line p-3">
                <Plus className="size-4 text-brand" />
                <span className="text-[13.5px] font-semibold">Add another way to pay</span>
                <Select className="max-w-[260px]" value="" onChange={(e) => e.target.value && addComp(e.target.value as ComponentType)}>
                  <option value="">Choose…</option>
                  {(Object.keys(TYPE_LABEL) as ComponentType[]).filter((t) => t !== "extra").map((t) => (
                    <option key={t} value={t}>{TYPE_LABEL[t]}</option>
                  ))}
                </Select>
              </div>
              {errors.map((e) => (
                <p key={e} className="flex gap-2 text-[13.5px] font-medium text-sale"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> {e}</p>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                <h3 className="mb-3 font-display text-[17px] font-bold">Rules for everyone</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5">
                    <span className="text-[14px] font-medium">Spill income is eligible<span className="block text-[12.5px] font-normal text-muted">Earn from members placed under you by others.</span></span>
                    <LiquidToggle checked={plan.rules.spillEligible} onChange={(v: boolean) => setPlan((p) => ({ ...p, rules: { ...p.rules, spillEligible: v } }))} label="Spill income eligible" />
                  </div>
                  <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5">
                    <span className="text-[14px] font-medium">Repeat orders count as team volume<span className="block text-[12.5px] font-normal text-muted">Keeps members buying, not just joining.</span></span>
                    <LiquidToggle checked={plan.rules.repurchaseCounts} onChange={(v: boolean) => setPlan((p) => ({ ...p, rules: { ...p.rules, repurchaseCounts: v } }))} label="Repeat orders count" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold">Personal PV that makes a member &quot;active&quot;</label>
                    <Num value={plan.rules.activePV} min={0} step={100} onChange={(n) => setPlan((p) => ({ ...p, rules: { ...p.rules, activePV: n } }))} />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold">Where new members go</label>
                    <Select value={plan.rules.placement} onChange={(e) => setPlan((p) => ({ ...p, rules: { ...p.rules, placement: e.target.value as "auto" | "manual" } }))}>
                      <option value="auto">Placed automatically</option>
                      <option value="manual">Sponsor drags them into place</option>
                    </Select>
                  </div>
                </div>
              </div>
              {plan.components.map((c) =>
                PARAM_DEFS[c.type].some((d) => d.group === "qual") ? (
                  <div key={c.id} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                    <h3 className="mb-3 font-display text-[16px] font-bold">{c.type === "extra" ? String(c.params.name) : TYPE_LABEL[c.type]} — who gets paid</h3>
                    <ParamEditor comp={c} groups={["qual"]} onChange={(p) => updComp(c.id, p)} />
                  </div>
                ) : null,
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                <h3 className="mb-3 font-display text-[17px] font-bold">How often do you close the books?</h3>
                <Select className="max-w-xs" value={plan.rules.cycle} onChange={(e) => setPlan((p) => ({ ...p, rules: { ...p.rules, cycle: e.target.value as Plan["rules"]["cycle"] } }))}>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </Select>
                <p className="mt-2 text-[12.5px] text-muted">Caps, carry limits, flush and pools settle at each close. Active status and ranks reset each cycle.</p>
              </div>
              {plan.components.map((c) =>
                PARAM_DEFS[c.type].some((d) => d.group === "caps") ? (
                  <div key={c.id} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                    <h3 className="mb-3 font-display text-[16px] font-bold">{c.type === "extra" ? String(c.params.name) : TYPE_LABEL[c.type]} — limits</h3>
                    <ParamEditor comp={c} groups={["caps"]} onChange={(p) => updComp(c.id, p)} />
                  </div>
                ) : null,
              )}
              <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                <h3 className="font-display text-[17px] font-bold">Ranks</h3>
                <p className="mb-3 text-[13px] text-muted">{rankUse.pct || rankUse.pool || rankUse.cap || plan.components.some((c) => ["generation", "matching", "unilevel"].includes(c.type)) ? "Your plan uses ranks. The first three are included in your bill." : "Optional. Ranks give leaders something to climb to."}</p>
                <RankEditor ranks={plan.ranks} show={rankUse} onChange={(r) => setPlan((p) => ({ ...p, ranks: r }))} />
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              {plan.components.filter((c) => c.type === "extra").map((c) => (
                <div key={c.id} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <h3 className="font-display text-[16px] font-bold">{String(c.params.name || "Custom bonus")}</h3>
                    <button type="button" aria-label="Remove bonus" onClick={() => setPlan((p) => ({ ...p, components: p.components.filter((x) => x.id !== c.id) }))} className="ml-auto grid size-10 place-items-center rounded-full text-muted hover:bg-mist hover:text-sale"><Trash2 className="size-4" /></button>
                  </div>
                  <ParamEditor comp={c} groups={["core", "qual", "caps"]} onChange={(p) => updComp(c.id, p)} />
                  <p className="mt-3 rounded-lg bg-mist px-3 py-2 text-[12.5px] font-medium">{describeComponent(c, plan)}</p>
                </div>
              ))}
              <button type="button" onClick={() => addComp("extra")} className="inline-flex h-11 items-center gap-2 rounded-full border border-dashed border-brand/60 px-5 text-[14px] font-semibold text-brand hover:bg-brand/5"><Plus className="size-4" /> Add a bonus</button>
              <p className="text-[13px] text-muted">Examples: a ₹200 welcome bonus to the sponsor, 2% on repeat orders, a ₹1,000 reward when a member reaches 10,000 PV. Each extra adds ₹500 to your bill.</p>
            </div>
          )}

          {step === 7 && <Simulator plan={plan} />}

          {step === 8 && (
            <div className="space-y-4">
              <ul className="space-y-2.5">
                {[
                  [true, "Every payout in this plan is triggered by a real product order — nothing is paid for joining fees alone."],
                  [hasRepeat, hasRepeat ? "Your plan rewards repeat purchases, not just recruiting." : "Your plan pays almost only on joining orders. Add repeat-purchase income so it rewards real product use."],
                  [plan.components.length <= 6, plan.components.length <= 6 ? "The plan is simple enough to explain in one minute." : "Seven or more income types is hard to explain honestly. Consider trimming."],
                  [true, "Sky does not promise members any income. You must not either."],
                ].map(([okk, t], i) => (
                  <li key={i} className="flex gap-2.5 rounded-xl border border-line bg-white p-3.5 text-[14px]">
                    {okk ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-ok" /> : <TriangleAlert className="mt-0.5 size-5 shrink-0 text-gold" />}
                    {t as string}
                  </li>
                ))}
              </ul>
              <div className="rounded-2xl border border-gold/40 bg-gold/10 p-4 text-[14px]">
                <b className="flex items-center gap-2"><ShieldCheck className="size-5" /> You are responsible for legal compliance in your state.</b>
                <p className="mt-1.5 text-[13.5px]">Direct-selling and network-marketing rules, registrations, GST, consumer-protection and anti-pyramid laws differ by state. Sky provides the software; it cannot give legal advice. An expert can review your plan before launch.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <CallbackButton topic="mlm-business" context={`Compliance review of "${name}" (program ${program.id})`} label="Book an expert call" variant="solid" />
                  <LiveChatButton topic="mlm-business" context={`Compliance question — program ${program.id}`} label="Ask in chat" variant="outline" />
                </div>
              </div>
              <div className="space-y-2">
                {["Members earn only from genuine product sales and repurchases — never from joining or recruiting fees alone.", "I will not advertise guaranteed or unrealistic income, and I'll show members this plan in plain words.", "I understand I am responsible for registrations, taxes and legal compliance in every state where I operate."].map((t, i) => (
                  <label key={i} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-3.5 text-[14px]">
                    <input type="checkbox" className="mt-1 size-5 accent-[#1463ff]" checked={checks[i]} onChange={(e) => { const c = [...checks]; c[i] = e.target.checked; setChecks(c); setAck(c.every(Boolean)); }} />
                    {t}
                  </label>
                ))}
              </div>
            </div>
          )}

          {step === 9 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                <h3 className="font-display text-[17px] font-bold">Your bill, itemised</h3>
                <ul className="mt-3 divide-y divide-line text-[14px]">
                  {quote.lines.map((l, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 py-2.5">
                      <span><b className="font-semibold">{l.label}</b><span className="block text-[12.5px] text-muted">{l.detail}</span></span>
                      <span className={cn("shrink-0 font-semibold", l.amount < 0 && "text-ok")}>{l.amount < 0 ? "−" : ""}{formatINR(Math.abs(l.amount))}</span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-3 space-y-1 border-t border-line pt-3 text-[14px]">
                  <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-semibold">{formatINR(quote.subtotal)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">GST {quote.gstPercent}%</dt><dd className="font-semibold">{formatINR(quote.gst)}</dd></div>
                  <div className="flex justify-between text-[17px]"><dt className="font-bold">Total</dt><dd className="font-display font-bold">{formatINR(quote.total)}</dd></div>
                </dl>
                <p className="mt-3 rounded-lg bg-mist px-3 py-2 text-[12.5px] text-muted">
                  <b className="text-ink">{quote.tier === "normal" ? "Normal plan" : quote.tier === "powerful" ? "Powerful plan" : "Custom plan"}.</b> Normal plans cost {formatINR(BANDS.normal.min)}–{formatINR(BANDS.normal.max)}; powerful plans {formatINR(BANDS.powerful.min)}–{formatINR(BANDS.powerful.max)} — more components, ranks, members and extras move you up.
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                <h3 className="mb-3 font-display text-[16px] font-bold">Add-ons</h3>
                <div className="space-y-2">
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold">Member capacity</label>
                    <Select className="max-w-xs" value={String(CAPACITY_TIERS.find((t) => capacity <= t.members)?.members ?? 250)} onChange={(e) => { setCapacity(Number(e.target.value)); setBillId(null); }}>
                      {CAPACITY_TIERS.map((t) => <option key={t.members} value={t.members}>{t.label}{t.price ? ` (+${formatINR(t.price)})` : ""}</option>)}
                    </Select>
                  </div>
                  {FEATURES.map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5">
                      <span className="text-[14px] font-medium">{f.label} <span className="text-muted">· +{formatINR(f.price)}</span><span className="block text-[12.5px] font-normal text-muted">{f.help}</span></span>
                      <LiquidToggle checked={features.includes(f.id)} onChange={(v: boolean) => { setFeatures((a) => (v ? [...a, f.id] : a.filter((x) => x !== f.id))); setBillId(null); }} label={f.label} />
                    </div>
                  ))}
                </div>
              </div>
              {!ack && <p className="flex gap-2 text-[13.5px] font-medium text-sale"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> Tick the three compliance boxes (step 8) to continue.</p>}
              {quote.needsCall ? (
                <div className="rounded-2xl border border-brand/30 bg-brand/5 p-4 text-[14px]">A plan this large is priced after a quick call, so we can scope it properly.</div>
              ) : billId ? (
                <div className="rounded-2xl border border-ok/40 bg-ok/5 p-4">
                  <p className="text-[14px] font-semibold">Quote locked: {formatINR(quote.total)} incl. GST. Pay and your programme goes live — members can join straight away.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <PayButton input={{ purpose: "mlm_plan", refId: String(billId), amount: quote.subtotal, gstPercent: quote.gstPercent, description: `MLM business plan setup — ${name}` }} label={`Pay ${formatINR(quote.total)} & go live`} size="lg" onDone={(r) => r === "offline" && (setOffline(true), offlinePaymentNoticeAction())} />
                  </div>
                  {offline && <p className="mt-2 text-[13px] text-muted">Payment noted. We&apos;ll confirm it and switch your programme on.</p>}
                </div>
              ) : (
                <Button size="lg" disabled={!ack || pending || errors.length > 0} onClick={makeBill}>{pending ? <Loader2 className="size-4 animate-spin" /> : null} Lock this quote</Button>
              )}
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <span className="text-[13.5px] font-semibold">Prefer to talk it through?</span>
                <CallbackButton topic="mlm-business" context={`Plan quote ${formatINR(quote.total)} — program ${program.id}`} label="Talk to us" />
                <LiveChatButton topic="mlm-business" context={`Plan quote — program ${program.id}`} label="Chat" variant="outline" />
              </div>
            </div>
          )}

          {err && <p role="alert" className="mt-4 rounded-xl border border-sale/30 bg-sale/5 px-4 py-3 text-sm text-sale">{err}</p>}
        </section>

        <aside className={cn(step !== 7 && "lg:sticky lg:top-24 lg:self-start", step === 7 && "order-first")}>
          <div className="rounded-2xl border border-brand/20 bg-gradient-to-b from-brand/5 to-white p-4">
            <p className="eyebrow text-brand">Your plan in plain words</p>
            <p className="mt-2 text-[14px] leading-relaxed">{describePlan(plan)}</p>
            {step < 7 && plan.components.length > 0 && <p className="mt-3 border-t border-line pt-3 text-[12.5px] text-muted">Estimated setup: <b className="text-ink">{formatINR(quote.subtotal)}</b> + GST</p>}
          </div>
        </aside>
      </div>

      {!lock && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur lg:left-[var(--engine-side,0px)]">
          <div className="wrap flex items-center justify-between gap-3 py-3">
            <Button variant="outline" disabled={step === 1 || pending} onClick={() => setStep(step - 1)}><ArrowLeft className="size-4" /> Back</Button>
            <span className="hidden text-[13px] text-muted sm:block">{pending ? "Saving…" : "Saved when you continue"}</span>
            {step < 9 ? (
              <Button disabled={!canNext || pending} onClick={() => (step === 8 ? (ackComplianceAction(ack), save(9)) : save(step + 1))}>
                {pending ? <Loader2 className="size-4 animate-spin" /> : null} Continue <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button variant="outline" onClick={() => router.refresh()}>Done</Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

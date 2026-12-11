"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CloudOff, Loader2, Plus, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Form";
import { LiquidSlider, LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { quoteBill } from "../engine/bill";
import { describeComponentMsg, exampleForMsg } from "../engine/describe";
import { validatePlan, validatePlanMsgs } from "../engine/evaluate";
import { PARAM_DEFS, TYPE_LABEL } from "../engine/params";
import { clonePlan, comp, DEFAULT_RULES, type Template } from "../engine/templates";
import type { ComponentType, Plan } from "../engine/types";
import { ackComplianceAction, createBillAction, offlinePaymentNoticeAction, saveDraftAction, saveProductsAction } from "../actions";
import { I18nProvider, LanguagePicker, useT, type Lang } from "../i18n";
import { BigSheet, ExplainProvider, ExplainToggle, GlossaryBar, GroupCard, Hint, KitStyles, StepChips, SustainMeter, tone } from "../ui/kit";
import { MODELS, PRESETS, newOffer, applyPreset, defaultIntake, healthOf, inr, intakeFromPlan, pvRatioOf, storyOffer, syncPlan, type BizIntake, type PresetKey } from "../ui/model";
import { Examples } from "./Examples";
import { PlanFileStudio } from "./PlanFileStudio";
import { ComplianceStep, SummaryStep } from "./FinalSteps";
import { OfferPayouts } from "./OfferPayouts";
import { ModelStep, capacityFor } from "./ModelStep";
import { savePayoutSettingsAction } from "./modelActions";
import { ParamControls } from "./ParamControls";
import { RuleCanvas } from "./RuleCanvas";
import { Num, RankEditor } from "./ParamEditor";
import { TemplateDemo } from "./TemplateDemo";
import { TestBench } from "./TestBench";
import { PlanWords, StoryCard } from "./Story";
import { StructureStep } from "./StructureStep";

export type BuilderProps = {
  program: { id: number; name: string; tagline: string; goal: "recruit" | "retail" | "both"; status: string; step: number; templateSlug: string | null; capacity: number; features: string[]; complianceAck: boolean; plan: Plan | null; staffNote: string | null };
  templates: Template[];
  products: { id: number; name: string; price: number; image_path: string | null; selected: number }[];
  bill: { id: number; total: number; subtotal: number; status: string } | null;
  /** The hidden plan-file studio is only offered when the page was opened with the secret key. */
  studio?: boolean;
};

const STEPS = [
  ["Your business", "How do people get in and earn? Tell us, and every example will use your own numbers."],
  ["How it grows", "Choose one or more ways to pay. See each one move before you pick."],
  ["Set the earnings", "Choose how much people earn. Watch the story card change as you slide."],
  ["Who qualifies", "Decide who gets paid, and when."],
  ["Limits & ranks", "Keep payouts safe and give leaders something to climb to."],
  ["Your own bonuses", "Optional. Add a bonus only your brand has."],
  ["Test bench", "Add demo members, choose what they buy, and see every payout at once."],
  ["Safety check", "Genuine products, honest income, your state's rules."],
  ["Summary & bill", "Your whole plan on one page, and exactly what you are paying for."],
] as const;

const sectionTitle = "font-display text-2xl font-extrabold tracking-tight sm:text-[32px] sm:leading-tight";

export function Builder(props: BuilderProps & { lang?: Lang }) {
  return (
    <I18nProvider initial={props.lang ?? "en"}>
      <ExplainProvider>
        <KitStyles />
        <BuilderInner {...props} />
      </ExplainProvider>
    </I18nProvider>
  );
}

function BuilderInner({ program, templates, products, bill, studio: studioAllowed = false }: BuilderProps) {
  const router = useRouter();
  const { t, msg } = useT();
  const [pending, start] = useTransition();
  const [step, setStep] = useState(Math.min(9, Math.max(1, program.step)));
  const [plan, setPlanRaw] = useState<Plan>(program.plan ?? { components: [], ranks: [], rules: { ...DEFAULT_RULES } });
  const [name, setNameRaw] = useState(program.name);
  const [goal, setGoalRaw] = useState(program.goal);
  const [capacity, setCapacityRaw] = useState(program.capacity);
  const [features, setFeaturesRaw] = useState<string[]>(program.features);
  const [slug, setSlug] = useState<string | null>(program.templateSlug);
  const [intake, setIntakeRaw] = useState<BizIntake>(() => intakeFromPlan(program.plan, program.capacity) ?? defaultIntake(program.capacity));
  const [picked, setPicked] = useState<number[]>(products.filter((p) => p.selected).map((p) => p.id));
  const [checks, setChecks] = useState<boolean[]>([program.complianceAck, program.complianceAck, program.complianceAck]);
  const [preset, setPreset] = useState<PresetKey | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [billId, setBillId] = useState<number | null>(bill && bill.status === "quote" ? bill.id : null);
  const [offline, setOffline] = useState(program.status === "pending_review");
  const [save, setSave] = useState<{ s: "idle" | "dirty" | "saving" | "saved" | "error"; at?: string; msg?: string }>({ s: "idle" });
  const [stamp, setStamp] = useState(0);
  const base = useRef<Plan | null>(null);
  const ack = checks.every(Boolean);
  const lock = program.status === "live" || program.status === "paused";
  const key = `mlmbiz:intake:${program.id}`;

  // The business-model answers live in this browser (plan, name, capacity and payout limits are saved to the server).
  useEffect(() => {
    try {
      const s = localStorage.getItem(key);
      if (s && !program.plan?.offers?.length) {
        const saved = { ...defaultIntake(program.capacity), ...(JSON.parse(s) as BizIntake) };
        setIntakeRaw(saved);
        setPlanRaw((p) => syncPlan(p, saved));
      }
    } catch {}
  }, [key, program.capacity, program.plan?.offers?.length]);
  useEffect(() => {
    if (!stamp) return;
    try { localStorage.setItem(key, JSON.stringify(intake)); } catch {}
  }, [intake, key, stamp]);

  const touch = () => { setStamp((n) => n + 1); setBillId(null); setSave((s) => ({ ...s, s: "dirty" })); };
  const setPlan = (f: (p: Plan) => Plan, structural = false) => { setPlanRaw(f); if (structural) { base.current = null; setPreset(null); setSlug(null); } touch(); };
  const setIntake = (f: (i: BizIntake) => BizIntake) => {
    const n = f(intake);
    if (n.expected !== intake.expected) setCapacityRaw(capacityFor(n.expected));
    setIntakeRaw(n);
    setPlanRaw((p) => syncPlan(p, n));
    touch();
  };
  const setName = (s: string) => { setNameRaw(s); touch(); };
  const setGoal = (g: typeof goal) => { setGoalRaw(g); touch(); };
  const setCapacity = (n: number) => { setCapacityRaw(n); touch(); };
  const setFeatures = (f: string[]) => { setFeaturesRaw(f); touch(); };
  const setActivePV = (n: number) => setPlan((p) => ({ ...p, rules: { ...p.rules, activePV: n } }));

  const offer = useMemo(() => storyOffer(intake), [intake]);
  const [demo, setDemo] = useState<Template | null>(null);
  const [view, setView] = useState<"tree" | "cards">("tree");
  const [studio, setStudio] = useState(false);
  const demoFallback = useMemo(() => intake.offers.map((o) => ({ id: o.id, name: o.name, price: o.price, pv: o.pv, kind: o.kind === "pack" ? "joining_pack" : o.kind === "free" ? "free_join" : o.kind })), [intake.offers]);
  const quote = useMemo(() => quoteBill(plan, capacity, features), [plan, capacity, features]);
  const errors = useMemo(() => validatePlan(plan), [plan]);
  const health = useMemo(() => healthOf(plan, offer), [plan, offer]);
  const hasRepeat = plan.components.some((c) => ["unilevel", "repurchase", "matrix", "generation", "stairstep", "monoline", "pool"].includes(c.type) || (c.type === "direct" && c.params.firstOnly === false) || (c.type === "binary" && plan.rules.repurchaseCounts));
  const rankUse = { pct: plan.components.some((c) => c.type === "stairstep"), pool: plan.components.some((c) => c.type === "pool"), cap: plan.components.some((c) => c.type === "rank_cap") };

  const updComp = (id: string, params: Record<string, number | boolean | string | number[]>) => { base.current = null; setPreset(null); setPlan((p) => ({ ...p, components: p.components.map((c) => (c.id === id ? { ...c, params } : c)) })); };
  const addComp = (ty: ComponentType) => setPlan((p) => ({ ...p, components: [...p.components, comp(ty, ty === "binary" && offer.pv > 0 ? { pairUnit: offer.pv } : {})] }), true);
  const reorderComp = (from: number, to: number) => setPlan((p) => { const c = [...p.components]; const [m] = c.splice(from, 1); c.splice(to, 0, m!); return { ...p, components: c }; });
  /** The reference plan: pack, 1:2 opening pair then 1:1 pairs, direct income, spill for own directs once a pair exists. */
  const fillExample = () => {
    const o = storyOffer(intake);
    if (!intake.offers.length) setIntake((i) => ({ ...i, model: "pack", offers: [newOffer("pack")] }));
    const pv = o.pv > 0 ? o.pv : 2500;
    setPlan((p) => ({ ...p, components: [
      comp("binary", { mode: "fixed", opening: "1:2", fixed: 500, pairUnit: pv, reqLeft: 0, reqRight: 0, carry: "forever" }),
      comp("direct", { pct: 0, fixed: 100, firstOnly: true, requireActive: false }),
      comp("spill", { spillKind: "own_directs_after", afterDirects: 2, mode: "fixed", fixed: 50, requires: "pair_made", requireActive: false }),
    ] }), true);
  };
  const removeComp = (id: string) => setPlan((p) => ({ ...p, components: p.components.filter((x) => x.id !== id) }), true);

  /** A plan loaded from a plan file replaces the draft: plan, products and payout settings all come from the file. */
  const usePlanFile = (p: Plan) => {
    setPlanRaw(p);
    base.current = null;
    setPreset(null);
    setSlug(null);
    const i = intakeFromPlan(p, intake.expected);
    if (i) setIntakeRaw({ ...i, expected: intake.expected });
    setStudio(false);
    touch();
    setStep(3);
  };
  const pickTemplate = (t: Template) => {
    const p = clonePlan(t.plan);
    if (intake.offers.length) {
      // keep the owner's own offers; borrow the template's per-pack payouts for matching packs
      const tp = (t.plan.offers ?? []).filter((o) => o.kind === "joining_pack");
      let n = 0;
      const offers = intake.offers.map((o) => (o.kind === "pack" && !Object.keys(o.payouts).length && tp[n] ? { ...o, payouts: { ...tp[n++]!.payouts } } : o));
      const next = { ...intake, offers };
      setIntakeRaw(next);
      Object.assign(p, syncPlan(p, next));
    }
    setPlanRaw(p);
    base.current = null;
    setPreset(null);
    setSlug(t.slug);
    if (t.goal !== "both") setGoalRaw(t.goal);
    touch();
  };

  const payload = (nextStep: number) => ({ step: nextStep, name, goal, capacity, features, templateSlug: slug, ...(plan.components.length || nextStep >= 2 ? { plan } : {}) });
  const persistAll = async (nextStep: number) => {
    const r = await saveDraftAction(payload(nextStep));
    await savePayoutSettingsAction({ minWithdraw: intake.minWithdraw, pvRatio: pvRatioOf(intake) });
    return r;
  };

  // autosave (debounced): every change is saved without pressing anything
  const stepRef = useRef(step);
  stepRef.current = step;
  const latest = useRef({ payload, persistAll });
  latest.current = { payload, persistAll };
  useEffect(() => {
    if (!stamp || lock) return;
    const t = setTimeout(async () => {
      setSave({ s: "saving" });
      const r = await latest.current.persistAll(stepRef.current).catch(() => null);
      const now = new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
      setSave(r?.ok ? { s: "saved", at: now } : { s: "error", msg: r?.error ?? "Could not save" });
    }, 1300);
    return () => clearTimeout(t);
  }, [stamp, lock]);

  const go = (next: number) =>
    start(async () => {
      setErr(null);
      if (!lock) {
        const r = await persistAll(next);
        if (step === 1) await saveProductsAction(picked);
        if (step === 8) await ackComplianceAction(ack);
        if (!r?.ok) return setErr(r?.error ?? "Could not save. Try again.");
        setSave({ s: "saved", at: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) });
      }
      setStep(next);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

  const canNext = step === 2 ? plan.components.length > 0 : step === 3 ? errors.length === 0 : step === 1 ? name.trim().length >= 2 && (intake.model !== null || plan.components.length > 0) : step === 8 ? ack : true;

  const makeBill = () =>
    start(async () => {
      setErr(null);
      await persistAll(9);
      await ackComplianceAction(true);
      const r = await createBillAction();
      if (!r?.ok || !r.billId) return setErr(r?.error ?? "Could not prepare your bill.");
      setBillId(r.billId);
    });

  const planCard = (c: Plan["components"][number], groups: ("core" | "qual" | "caps")[], title: string) => {
    const g = groups[0]!;
    if (!PARAM_DEFS[c.type].some((d) => groups.includes(d.group))) return null;
    return (
      <GroupCard key={c.id} g={g} title={title}>
        <ParamControls comp={c} groups={groups} onChange={(p) => updComp(c.id, p)} />
        {g === "core" && c.type !== "rank_cap" && <p className="mt-4 rounded-xl bg-mist px-3 py-2.5 text-[13px] font-medium">{msg(exampleForMsg(c, plan) ?? describeComponentMsg(c, plan))}</p>}
      </GroupCard>
    );
  };
  const nameOf = (c: Plan["components"][number]) => (c.type === "extra" ? String(c.params.name ?? "Custom bonus") : msg({ k: `comp.${c.type}` }));

  const showAside = step !== 7 && step < 8;
  const nutshell = intake.model ? MODELS.find((m) => m.key === intake.model) : null;

  return (
    <div className="pb-44 lg:pb-32">
      <BigSheet open={studio} onClose={() => setStudio(false)} title={t("sk.title")} sub={t("sk.openSub")}>
        {studioAllowed && studio && <PlanFileStudio currentPlan={plan} onUse={usePlanFile} />}
      </BigSheet>
      <TemplateDemo template={demo} fallback={demoFallback} onClose={() => setDemo(null)} onUse={pickTemplate} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ExplainToggle /><LanguagePicker />
        <span className="ml-auto flex items-center gap-1.5 text-[12.5px] font-semibold text-muted" aria-live="polite">
          {save.s === "saving" && <><Loader2 className="size-3.5 animate-spin" /> {t("save.saving")}</>}
          {save.s === "saved" && <><Check className="size-3.5 text-emerald-600" /> {t("save.saved", { at: save.at ?? "" })}</>}
          {save.s === "dirty" && <>{t("save.dirty")}</>}
          {save.s === "error" && <span className="flex items-center gap-1 text-sale"><CloudOff className="size-3.5" /> {save.msg}</span>}
          {save.s === "idle" && <>{t("save.idle")}</>}
        </span>
      </div>
      <StepChips steps={STEPS.map((_, i) => [t(`step.${i + 1}.t`), t(`step.${i + 1}.s`)] as const)} step={step} maxOpen={plan.components.length ? 9 : step} onGo={setStep} />

      <div className={cn("grid gap-6", showAside && "lg:grid-cols-[1fr_340px]")}>
        <section className="min-w-0">
          <p className="eyebrow mb-1 text-brand">{t("nav.stepOf", { n: step })}</p>
          <h2 className={sectionTitle}>{t(`step.${step}.t`)}</h2>
          <p className="mb-5 mt-1 text-[14.5px] text-muted">{t(`step.${step}.s`)}</p>

          {studioAllowed && (step === 1 || step === 2) && !lock && (
            <button type="button" onClick={() => setStudio(true)} className="mb-5 flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-brand/50 bg-brand/5 p-3 text-left hover:bg-brand/10">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white">⇪</span>
              <span><b className="block text-[14.5px]">{t("sk.open")}</b><span className="text-[12.5px] text-muted">{t("sk.openSub")}</span></span>
            </button>
          )}
          {program.status === "pending_review" && <div className="mb-4 rounded-2xl border border-brand/30 bg-brand/5 p-4 text-[14px]">Your payment is noted. Our team confirms it and switches your programme on, usually within a few hours.</div>}
          {program.staffNote && <div className="mb-4 rounded-2xl border border-gold/40 bg-gold/10 p-4 text-[14px]">Note from our team: {program.staffNote}</div>}

          {step === 1 && <ModelStep intake={intake} setIntake={setIntake} name={name} setName={setName} goal={goal} setGoal={setGoal} products={products} picked={picked} setPicked={setPicked} activePV={plan.rules.activePV} setActivePV={setActivePV} />}

          {step === 2 && <StructureStep pv={offer.pv} plan={plan} setPlan={(f) => setPlan(f, true)} model={intake.model} templates={templates} slug={slug} onPreview={setDemo} />}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <p className="mb-2 text-[14px] font-bold">{t("tune.quick")}</p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {PRESETS.map((p, i) => (
                    <button key={p.key} type="button" onClick={() => { if (!base.current) base.current = plan; setPlan(() => applyPreset(base.current!, p.key)); setPreset(p.key); }} className={cn("rounded-2xl border-2 p-3.5 text-left transition hover:-translate-y-0.5", preset === p.key ? "border-brand bg-brand/5 ring-4 ring-brand/15" : "border-line bg-white", i === 0 && preset !== p.key && "hover:border-sky-400")}>
                      <b className={cn("font-display text-[17px]", i === 0 ? "text-sky-600" : i === 1 ? "text-emerald-600" : "text-orange-600")}>{t(`preset.${p.key}.t`)}</b>
                      <span className="mt-0.5 block text-[12.5px] text-muted">{t(`preset.${p.key}.s`)}</span>
                    </button>
                  ))}
                </div>
              </div>
              <GlossaryBar />
              <div className="inline-flex rounded-full bg-mist p-1">
                {(["tree", "cards"] as const).map((v) => <button key={v} type="button" onClick={() => setView(v)} className={cn("h-10 rounded-full px-5 text-[13.5px] font-bold", view === v ? "bg-brand text-white shadow-glow" : "text-muted")}>{t(`rc.view.${v}`)}</button>)}
              </div>
              {view === "tree" ? (
                <RuleCanvas plan={plan} offer={offer} onChange={updComp} onAdd={addComp} onRemove={removeComp} onReorder={reorderComp} onExample={fillExample} />
              ) : (
                <>
              {plan.components.filter((c) => c.type !== "extra").map((c) => (
                  <div key={c.id} className="relative">
                    {planCard(c, ["core"], nameOf(c))}
                    <button type="button" aria-label={`Remove ${nameOf(c)}`} onClick={() => removeComp(c.id)} className="absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-white/25 text-white hover:bg-white/50"><Trash2 className="size-4" /></button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-line p-3">
                  <Plus className="size-4 text-brand" />
                  <span className="text-[13.5px] font-bold">{t("tune.addWay")}</span>
                  <Select className="max-w-[260px]" value="" onChange={(e) => e.target.value && addComp(e.target.value as ComponentType)}>
                    <option value="">{t("tune.choose")}</option>
                    {(Object.keys(TYPE_LABEL) as ComponentType[]).filter((x) => x !== "extra").map((x) => <option key={x} value={x}>{msg({ k: `comp.${x}` })}</option>)}
                  </Select>
                </div>
  
                </>
              )}
              {validatePlanMsgs(plan).map((e, i) => <p key={i} className="flex gap-2 text-[13.5px] font-semibold text-sale"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> {msg(e)}</p>)}
              <OfferPayouts plan={plan} intake={intake} setIntake={setIntake} />
              <StoryCard plan={plan} offer={offer} />
              <Examples plan={plan} intake={intake} />
              <SustainMeter h={health} />
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <GroupCard g="qual" title={t("q.rules")}>
                <div className="space-y-4">
                  <div className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-violet-50 px-4 py-3">
                    <span className="text-[14.5px] font-bold">{t("q.spill")}<span className="block text-[12.5px] font-normal text-muted">{t("q.spillH")}</span></span>
                    <LiquidToggle checked={plan.rules.spillEligible} onChange={(v: boolean) => setPlan((p) => ({ ...p, rules: { ...p.rules, spillEligible: v } }))} label="Spill income eligible" />
                  </div>
                  <div className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-violet-50 px-4 py-3">
                    <span className="text-[14.5px] font-bold">{t("q.repeat")}<span className="block text-[12.5px] font-normal text-muted">{t("q.repeatH")}</span></span>
                    <LiquidToggle checked={plan.rules.repurchaseCounts} onChange={(v: boolean) => setPlan((p) => ({ ...p, rules: { ...p.rules, repurchaseCounts: v } }))} label="Repeat orders count" />
                  </div>
                  <div>
                    <label className="mb-2 block text-[14.5px] font-bold">{t("q.active")}</label>
                    <div className="flex items-center gap-3">
                      <LiquidSlider className="min-w-0 flex-1" value={Math.min(plan.rules.activePV, 10000)} min={0} max={10000} step={100} label="Active points" onChange={setActivePV} style={{ ["--lq-checked" as string]: "var(--color-brand)" }} />
                      <Num className="w-[110px] shrink-0" value={plan.rules.activePV} min={0} step={100} onChange={setActivePV} />
                    </div>
                    <Hint>Active means: bought at least this many points this round. Inactive members do not earn.</Hint>
                  </div>
                  <div>
                    <label className="mb-2 block text-[14.5px] font-bold">{t("q.where")}</label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {([["auto", t("q.auto")], ["manual", t("q.manual")]] as const).map(([k, lbl]) => (
                        <button key={k} type="button" onClick={() => setPlan((p) => ({ ...p, rules: { ...p.rules, placement: k } }))} className={cn("min-h-12 rounded-2xl border-2 px-3.5 py-2 text-left text-[14px] font-semibold", plan.rules.placement === k ? "border-violet-300 bg-violet-50 ring-4 ring-violet-300/50" : "border-line")}>{lbl}</button>
                      ))}
                    </div>
                    {plan.rules.placement === "auto" && (
                      <div className="mt-3">
                        <label className="mb-2 block text-[14.5px] font-bold">{t("q.fill")}</label>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {([["extreme", t("q.fillExtreme")], ["breadth", t("q.fillBreadth")]] as const).map(([k, lbl]) => (
                            <button key={k} type="button" onClick={() => setPlan((p) => ({ ...p, rules: { ...p.rules, placeBy: k } }))} className={cn("min-h-12 rounded-2xl border-2 px-3.5 py-2 text-left text-[14px] font-semibold", (plan.rules.placeBy ?? "extreme") === k ? "border-violet-300 bg-violet-50 ring-4 ring-violet-300/50" : "border-line bg-white hover:border-ink/30")}>
                              {lbl}
                            </button>
                          ))}
                        </div>
                        <Hint>{t("q.fillHint")}</Hint>
                      </div>
                    )}
                  </div>
                </div>
              </GroupCard>
              {plan.components.map((c) => planCard(c, ["qual"], `${nameOf(c)}: who gets paid`))}
              <StoryCard plan={plan} offer={offer} title="Who earns from this order" />
              <Examples plan={plan} intake={intake} />
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <GroupCard g="caps" title={t("l.books")}>
                <div className="grid gap-2 sm:grid-cols-3">
                  {([["daily", t("l.daily")], ["weekly", t("l.weekly")], ["monthly", t("l.monthly")]] as const).map(([k, lbl]) => (
                    <button key={k} type="button" onClick={() => setPlan((p) => ({ ...p, rules: { ...p.rules, cycle: k } }))} className={cn("min-h-12 rounded-2xl border-2 px-3.5 text-[14.5px] font-bold", plan.rules.cycle === k ? "border-amber-300 bg-amber-50 ring-4 ring-amber-300/50" : "border-line")}>{lbl}</button>
                  ))}
                </div>
                <p className="mt-2 text-[12.5px] text-muted">Caps, saved points (carry), expiry (flush) and pools settle at each close. A <i>cycle</i> is one round between two closes.</p>
              </GroupCard>
              {plan.components.map((c) => planCard(c, ["caps"], `${nameOf(c)}: limits`))}
              <div className="rounded-2xl border-2 border-line bg-white p-4 sm:p-5">
                <h3 className="font-display text-[18px] font-extrabold">{t("l.ranks")}</h3>
                <p className="mb-3 text-[13px] text-muted">{rankUse.pct || rankUse.pool || rankUse.cap || plan.components.some((c) => ["generation", "matching", "unilevel"].includes(c.type)) ? "Your plan uses ranks. The first three are included in your bill." : "Optional. Ranks give leaders something to climb to."}</p>
                <RankEditor ranks={plan.ranks} show={rankUse} onChange={(r) => setPlan((p) => ({ ...p, ranks: r }))} />
              </div>
              <Examples plan={plan} intake={intake} title="Ranks and limits in action" />
              <SustainMeter h={health} />
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              {plan.components.filter((c) => c.type === "extra").map((c) => (
                <div key={c.id} className="rounded-2xl border-2 border-line bg-white p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <h3 className="font-display text-[17px] font-extrabold">{String(c.params.name || "Custom bonus")}</h3>
                    <button type="button" aria-label="Remove bonus" onClick={() => removeComp(c.id)} className="ml-auto grid size-10 place-items-center rounded-full text-muted hover:bg-mist hover:text-sale"><Trash2 className="size-4" /></button>
                  </div>
                  <ParamControls comp={c} groups={["core", "qual", "caps"]} onChange={(p) => updComp(c.id, p)} />
                  <p className="mt-3 rounded-xl bg-mist px-3 py-2.5 text-[13px] font-medium">{msg(describeComponentMsg(c, plan))}</p>
                </div>
              ))}
              <button type="button" onClick={() => addComp("extra")} className="inline-flex h-12 items-center gap-2 rounded-full border-2 border-dashed border-brand/60 px-5 text-[14px] font-bold text-brand hover:bg-brand/5"><Plus className="size-4" /> Add a bonus</button>
              <p className="text-[13px] text-muted">Examples: a ₹200 welcome bonus to the sponsor, 2% on repeat orders, a ₹1,000 reward when a member reaches 10,000 points. Each extra adds ₹500 to your bill. You can skip this step.</p>
            </div>
          )}

          {step === 7 && <TestBench plan={plan} fallback={demoFallback} />}

          {step === 8 && <ComplianceStep plan={plan} hasRepeat={hasRepeat} checks={checks} setChecks={(c) => { setChecks(c); touch(); }} name={name} programId={program.id} />}

          {step === 9 && <SummaryStep plan={plan} intake={intake} quote={quote} health={health} capacity={capacity} setCapacity={setCapacity} features={features} setFeatures={setFeatures} ack={ack} errors={errors} pending={pending} billId={billId} resetBill={() => setBillId(null)} makeBill={makeBill} offline={offline} onPaid={(r) => r === "offline" && (setOffline(true), offlinePaymentNoticeAction())} name={name} programId={program.id} />}

          {err && <p role="alert" className="mt-4 rounded-xl border border-sale/30 bg-sale/5 px-4 py-3 text-sm text-sale">{err}</p>}
        </section>

        {showAside && (
          <aside className="lg:sticky lg:top-24 lg:self-start">
            {step === 1 ? (
              <div className="overflow-hidden rounded-3xl border-2 border-brand/25 bg-white shadow-card">
                <div className="bg-gradient-to-r from-brand to-brand-600 px-4 py-2.5"><p className="eyebrow text-white/80">Your business so far</p></div>
                <div className="space-y-2 p-4 text-[14px]">
                  {nutshell ? <p className={cn("rounded-xl px-3 py-2 font-extrabold", tone(nutshell.tone).soft)}>{nutshell.title}</p> : <p className="text-muted">Pick a card on the left to begin.</p>}
                  {intake.offers.map((o) => <p key={o.id} className="flex justify-between gap-2"><span className="truncate">{o.name}</span><b>{inr(o.price)}</b></p>)}
                  {intake.model && <p className="border-t border-line pt-2 text-[13px] text-muted">About {intake.expected.toLocaleString("en-IN")} members. Minimum to stay active: {inr(intake.minJoin)}.</p>}
                </div>
              </div>
            ) : (
              <PlanWords plan={plan} extra={<>{health && step >= 3 && <SustainMeter h={health} compact />}<p className="rounded-2xl bg-mist p-3 text-[12.5px] text-muted">{t("words.est", { amt: inr(quote.subtotal) })}</p></>} />
            )}
          </aside>
        )}
      </div>

      {!lock && (
        <div className="fixed inset-x-0 bottom-[60px] z-30 border-t border-line bg-white/95 backdrop-blur lg:bottom-0 lg:left-[var(--engine-side,0px)]">
          <div className="wrap flex items-center justify-between gap-3 py-3">
            <Button variant="outline" size="lg" disabled={step === 1 || pending} onClick={() => setStep(step - 1)}><ArrowLeft className="size-4" /> {t("nav.back")}</Button>
            <span className="hidden text-[13px] text-muted sm:block">{step < 9 ? t("nav.next", { name: t(`step.${step + 1}.t`) }) : t("nav.last")}</span>
            {step < 9 ? (
              <Button size="lg" disabled={!canNext || pending} onClick={() => go(step + 1)}>{pending ? <Loader2 className="size-4 animate-spin" /> : null} {t("nav.continue")} <ArrowRight className="size-4" /></Button>
            ) : (
              <Button variant="outline" size="lg" onClick={() => router.refresh()}>{t("nav.done")}</Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

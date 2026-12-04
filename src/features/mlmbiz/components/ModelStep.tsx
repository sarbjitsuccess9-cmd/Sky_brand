"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/Form";
import { LiquidSlider, LiquidToggle } from "@/components/ui/LiquidGlass";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CAPACITY_TIERS } from "../engine/bill";
import { ModelArt } from "../ui/art";
import { Glossified, Hint, tone } from "../ui/kit";
import { MODELS, inr, newOffer, offersFor, pvRatioOf, storyOffer, type BizIntake, type BizOffer, type ModelKind, type OfferKind } from "../ui/model";
import { Num } from "./ParamEditor";

const KIND: Record<OfferKind, { label: string; tone: string }> = { pack: { label: "Joining pack", tone: "sky" }, subscription: { label: "Subscription", tone: "violet" }, product: { label: "Product", tone: "emerald" }, free: { label: "Free joining", tone: "orange" } };
export const EXPECTED = [50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 100000];
const storyPrice = (i: BizIntake) => storyOffer(i).price;
export const capacityFor = (n: number) => (CAPACITY_TIERS.find((t) => n <= t.members) ?? CAPACITY_TIERS[CAPACITY_TIERS.length - 1]!).members;

type Props = {
  intake: BizIntake;
  setIntake: (f: (i: BizIntake) => BizIntake) => void;
  name: string;
  setName: (s: string) => void;
  goal: "recruit" | "retail" | "both";
  setGoal: (g: "recruit" | "retail" | "both") => void;
  products: { id: number; name: string; price: number; image_path: string | null }[];
  picked: number[];
  setPicked: (f: (a: number[]) => number[]) => void;
  activePV: number;
  setActivePV: (n: number) => void;
};

function OfferCard({ o, upd, del, only }: { o: BizOffer; upd: (p: Partial<BizOffer>) => void; del: () => void; only: boolean }) {
  const t = tone(KIND[o.kind].tone);
  return (
    <div className={cn("mlb-pop overflow-hidden rounded-2xl border-2 bg-white", t.border)}>
      <div className={cn("flex items-center gap-2 px-4 py-2 text-[13px] font-extrabold", t.soft)}>
        {KIND[o.kind].label}
        {!only && <button type="button" aria-label={`Remove ${o.name}`} onClick={del} className="ml-auto grid size-9 place-items-center rounded-full hover:bg-white/70"><Trash2 className="size-4" /></button>}
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <label className="mb-1 block text-[12.5px] font-semibold">Name people will see</label>
          <Input value={o.name} maxLength={60} onChange={(e) => upd({ name: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-[12.5px] font-semibold">{o.kind === "free" ? "Joining price" : o.kind === "subscription" ? `Price every ${o.period === "yearly" ? "year" : o.period === "quarterly" ? "3 months" : "month"}` : "Price"}</label>
          <Num value={o.price} min={0} step={50} suffix="₹" onChange={(n) => upd({ price: n })} />
        </div>
        <div>
          <label className="mb-1 block text-[12.5px] font-semibold">Points (<Glossified text="PV" />)</label>
          <Num value={o.pv} min={0} step={50} onChange={(n) => upd({ pv: n })} />
        </div>
        {o.kind === "subscription" && (
          <div className="sm:col-span-3">
            <div className="inline-flex rounded-full bg-mist p-1">
              {(["monthly", "quarterly", "yearly"] as const).map((p) => (
                <button key={p} type="button" onClick={() => upd({ period: p })} className={cn("h-10 rounded-full px-5 text-[13.5px] font-bold", o.period === p ? "bg-violet-500 text-white" : "text-muted")}>{p === "monthly" ? "Every month" : p === "quarterly" ? "Every 3 months" : "Every year"}</button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted sm:col-span-3">
          <span>Points are the &ldquo;score&rdquo; each purchase adds to your team.</span>
          {o.price > 0 && o.pv !== o.price && <button type="button" onClick={() => upd({ pv: o.price })} className="rounded-full bg-brand/10 px-2.5 py-1 font-semibold text-brand">Make points equal to price</button>}
        </div>
      </div>
    </div>
  );
}

export function ModelStep({ intake, setIntake, name, setName, goal, setGoal, products, picked, setPicked, activePV, setActivePV }: Props) {
  const m = intake.model ? MODELS.find((x) => x.key === intake.model)! : null;
  const pick = (k: ModelKind) => setIntake((i) => ({ ...i, model: k, offers: i.model === k && i.offers.length ? i.offers : offersFor(k) }));
  const updOffer = (id: string, p: Partial<BizOffer>) => setIntake((i) => ({ ...i, offers: i.offers.map((o) => (o.id === id ? { ...o, ...p } : o)) }));
  const ei = Math.max(0, EXPECTED.findIndex((x) => x >= intake.expected));
  const paid = intake.offers.find((o) => o.price > 0);
  const sales = intake.offers.filter((o) => o.price > 0).reduce((t, o) => t + o.price, 0) * intake.expected;

  return (
    <div className="space-y-7">
      <div>
        <h3 className="font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">How do people get in and earn?</h3>
        <p className="mt-1 text-[14.5px] text-muted">Pick the one that sounds most like your business. You can change it any time.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
          {MODELS.map((x) => {
            const t = tone(x.tone);
            const on = intake.model === x.key;
            return (
              <button key={x.key} type="button" onClick={() => pick(x.key)} className={cn("group relative flex flex-col overflow-hidden rounded-3xl border-2 bg-white text-left transition hover:-translate-y-1 hover:shadow-lift", on ? cn(t.border, "ring-4", t.ring) : "border-line")}>
                <span className={cn("block bg-gradient-to-br px-2 pt-3", t.grad)}><ModelArt kind={x.key} className="mx-auto h-24 w-full max-w-[160px] sm:h-28" /></span>
                <span className="flex-1 p-3.5">
                  <b className="block font-display text-[16px] leading-tight">{x.title}</b>
                  <span className="mt-1 block text-[12.5px] leading-snug text-muted">{x.sub}</span>
                </span>
                {on && <span className={cn("absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-full shadow-lg", t.solid)}><Check className="size-5" /></span>}
              </button>
            );
          })}
        </div>
        <Hint>Example: a wellness brand where people buy a ₹2,500 starter pack is a <b>paid joining pack</b>. A gym app with ₹999 every month is a <b>subscription</b>. If joining is free and people earn only when products are bought, choose <b>free joining</b>.</Hint>
      </div>

      {m && (
        <>
          <section>
            <h3 className="font-display text-xl font-extrabold">What do people buy?</h3>
            <p className="mb-3 text-[13.5px] text-muted">Add each thing a member can pay for. Your examples will use these numbers.</p>
            <div className="space-y-3">
              {intake.offers.map((o) => <OfferCard key={o.id} o={o} only={intake.offers.length === 1} upd={(p) => updOffer(o.id, p)} del={() => setIntake((i) => ({ ...i, offers: i.offers.filter((x) => x.id !== o.id) }))} />)}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["pack", "subscription", "product", "free"] as OfferKind[]).map((k) => (
                <button key={k} type="button" onClick={() => setIntake((i) => ({ ...i, offers: [...i.offers, newOffer(k)] }))} className="inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-dashed border-brand/50 px-4 text-[13.5px] font-bold text-brand hover:bg-brand/5"><Plus className="size-4" /> {KIND[k].label}</button>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border-2 border-violet-200 bg-violet-50/60 p-4 sm:p-5">
            <h3 className="font-display text-xl font-extrabold">Minimum amounts</h3>
            <p className="mb-3 text-[13.5px] text-muted">Both are optional. Leave them at zero if anyone can join and everyone is always <Glossified text="active" />.</p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl bg-white p-3.5">
                <label className="mb-1 block text-[14px] font-bold">Minimum to join</label>
                <Num value={intake.minJoin} min={0} step={100} suffix="₹" onChange={(n) => setIntake((i) => ({ ...i, minJoin: n }))} />
                <p className="mt-1.5 text-[12.5px] text-muted">A first purchase below this does not make someone a member who can earn. 0 means any amount.</p>
              </div>
              <div className="rounded-2xl bg-white p-3.5">
                <div className="mb-1 flex items-center justify-between gap-3">
                  <label className="text-[14px] font-bold">{m.min}</label>
                  <LiquidToggle checked={activePV > 0} onChange={(v: boolean) => setActivePV(v ? Math.max(100, Math.round((storyPrice(intake) || 500) * pvRatioOf(intake))) : 0)} label="Members must buy each cycle" />
                </div>
                {activePV > 0 ? (
                  <>
                    <Num value={activePV} min={0} step={100} onChange={setActivePV} />
                    <p className="mt-1.5 text-[12.5px] text-muted">Points a member must buy each round to stay <Glossified text="active" />. Only active members get paid.</p>
                  </>
                ) : (
                  <p className="text-[12.5px] text-muted">Off. Everyone who joined can earn without buying again.</p>
                )}
              </div>
            </div>
            <Hint>Say your minimum is 500 points a month. A member who buys 500 or more that month is active and can earn. A member who buys nothing earns nothing that month. &ldquo;Minimum to join&rdquo; is different: it is only about the very first purchase.</Hint>
          </section>

          <section>
            <h3 className="font-display text-xl font-extrabold">How many members do you expect?</h3>
            <p className="mb-2 text-[13.5px] text-muted">In your first year. It sets the size of your programme and your price.</p>
            <div className="max-w-xl rounded-2xl border border-line bg-white p-4">
              <LiquidSlider value={ei} min={0} max={EXPECTED.length - 1} step={1} label="Expected members" onChange={(v) => setIntake((i) => ({ ...i, expected: EXPECTED[v]! }))} style={{ ["--lq-checked" as string]: "var(--color-brand)" }} />
              <p className="mt-3 font-display text-3xl font-extrabold text-brand">{EXPECTED[ei]!.toLocaleString("en-IN")} <span className="text-base font-bold text-muted">members</span></p>
              {paid && <p className="text-[13px] text-muted">If everyone joined once with your offers, that is about <b className="text-ink">{inr(sales)}</b> in sales.</p>}
            </div>
          </section>

          <section className="rounded-3xl border-2 border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
            <h3 className="font-display text-xl font-extrabold">Payout settings</h3>
            <p className="mb-3 text-[13.5px] text-muted">We have filled in common choices. Change them only if you need to.</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold">Admin charge</label>
                <Num value={intake.adminPct} min={0} max={30} step={0.5} suffix="%" onChange={(n) => setIntake((i) => ({ ...i, adminPct: n }))} />
                <p className="mt-1 text-[12px] text-muted">Kept by you from every payout.</p>
              </div>
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold">TDS (tax deducted)</label>
                <Num value={intake.tdsPct} min={0} max={30} step={0.5} suffix="%" onChange={(n) => setIntake((i) => ({ ...i, tdsPct: n }))} />
                <p className="mt-1 text-[12px] text-muted">Tax held back for the government.</p>
              </div>
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold">Smallest withdrawal</label>
                <Num value={intake.minWithdraw} min={0} step={100} suffix="₹" onChange={(n) => setIntake((i) => ({ ...i, minWithdraw: n }))} />
                <p className="mt-1 text-[12px] text-muted">Members wait until they have this much.</p>
              </div>
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold">Payout day of the month</label>
                <Num value={intake.payoutDay} min={1} max={28} step={1} onChange={(n) => setIntake((i) => ({ ...i, payoutDay: n }))} />
                <p className="mt-1 text-[12px] text-muted">The day you send money out.</p>
              </div>
            </div>
            <Hint>If a member earns ₹1,000 with a {intake.adminPct}% admin charge and {intake.tdsPct}% TDS, they receive about {formatINR(1000 - (1000 * (intake.adminPct + intake.tdsPct)) / 100)}.</Hint>
          </section>

          <section className="grid gap-5 lg:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[14px] font-bold">Name of your network</label>
              <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-[14px] font-bold">What should the plan reward most?</label>
              <div className="grid grid-cols-3 gap-2">
                {([["recruit", "Team building"], ["retail", "Product sales"], ["both", "Both"]] as const).map(([k, t]) => (
                  <button key={k} type="button" onClick={() => setGoal(k)} className={cn("min-h-12 rounded-2xl border-2 px-2 text-[13.5px] font-bold transition", goal === k ? "border-brand bg-brand/10 text-brand ring-4 ring-brand/15" : "border-line bg-white")}>{t}</button>
                ))}
              </div>
            </div>
          </section>

          <section>
            <h3 className="font-display text-lg font-extrabold">Which of your products will members buy?</h3>
            <p className="mb-2 text-[13px] text-muted">Income must come from real product sales. You can add more later, including B2B stock.</p>
            {products.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-4 text-[14px] text-muted">You have not added products yet. <a className="font-semibold text-brand underline" href="/engine/products">Add products</a>, or carry on and pick B2B products after you go live.</div>
            ) : (
              <div className="grid max-h-72 gap-2 overflow-y-auto rounded-2xl border border-line p-2 sm:grid-cols-2">
                {products.map((p) => {
                  const on = picked.includes(p.id);
                  return (
                    <button key={p.id} type="button" onClick={() => setPicked((a) => (on ? a.filter((x) => x !== p.id) : [...a, p.id]))} className={cn("flex items-center gap-3 rounded-xl border-2 p-2.5 text-left transition", on ? "border-brand bg-brand/5" : "border-line hover:border-ink")}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.image_path ? <img src={p.image_path} alt="" className="size-11 shrink-0 rounded-lg object-cover" /> : <span className="size-11 shrink-0 rounded-lg bg-mist" />}
                      <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{p.name}</b><span className="text-[12.5px] text-muted">{formatINR(p.price)}</span></span>
                      <span className={cn("grid size-6 place-items-center rounded-full border", on ? "border-brand bg-brand text-white" : "border-line")}>{on && <Check className="size-3.5" />}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

import { currentPro } from "@/features/pros/session";
import { Card, Heading, Pill, inr, when } from "@/features/pros/components/ui";
import { creditsFor } from "@/features/pros/enquiryAdapter";
import { effectivePlan, listPlans } from "@/features/pros/queries";
import { BuyCredits, BuyPlan } from "@/features/pros/components/Forms";
import { query } from "@/lib/db";

export const metadata = { title: "Plan & credits" };

export default async function ProPlan() {
  const { pro } = await currentPro("/pro/plan");
  const [plans, now, credits, packs, history] = await Promise.all([
    listPlans(), effectivePlan(pro), creditsFor(pro.id),
    query<{ pack_key: string; label: string; credits: number; price: number; gst_percent: number }>("SELECT pack_key, label, credits, price, gst_percent FROM sky_pro_credit_packs WHERE is_active = 1 ORDER BY sort_order"),
    query<{ id: number; plan_key: string; status: string; amount: number; starts_at: string | null; ends_at: string | null }>("SELECT id, plan_key, status, amount, starts_at, ends_at FROM sky_pro_subscriptions WHERE pro_id = ? AND status <> 'pending_payment' ORDER BY id DESC LIMIT 10", [pro.id]),
  ]);
  const visible = plans.filter((p) => !p.type_keys || p.type_keys.split(",").includes(pro.type_key));
  return (
    <div className="space-y-5">
      <Heading title="Plan & credits" sub="A bigger plan means more enquiries a month and being shown the new ones first. One credit picks one enquiry." />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-[13px] text-muted">Your plan</p><p className="font-display text-2xl font-extrabold">{now?.label ?? "Free"}{pro.plan_ends_at && pro.plan_key !== "free" ? <span className="ml-2 text-[13px] font-medium text-faint">until {when(pro.plan_ends_at)}</span> : null}</p></div>
          <div className="text-right"><p className="text-[13px] text-muted">Credits this month</p><p className="font-display text-2xl font-extrabold">{credits.left}<span className="text-[14px] font-medium text-faint"> of {credits.quota + credits.extra}</span></p></div>
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {visible.map((p) => {
          const cur = p.plan_key === (now?.plan_key ?? "free");
          return (
            <section key={p.plan_key} className={`flex flex-col rounded-2xl border bg-white p-5 ${cur ? "border-brand ring-2 ring-brand/20" : "border-line"}`}>
              <div className="flex items-center justify-between"><h2 className="font-display text-xl font-extrabold">{p.label}</h2>{cur && <Pill tone="brand">Your plan</Pill>}</div>
              <p className="mt-1 text-[13px] text-muted">{p.tagline}</p>
              <p className="mt-3 font-display text-3xl font-extrabold tracking-tight">{p.price > 0 ? inr(p.price) : "Free"}<span className="text-[13px] font-medium text-faint">{p.price > 0 ? ` / ${p.duration_days} days` : ""}</span></p>
              {p.price > 0 && p.gst_percent > 0 && <p className="text-[12px] text-faint">+ {p.gst_percent}% GST</p>}
              <ul className="my-4 flex-1 space-y-1.5 text-[13.5px]">{(p.perks ?? "").split("\n").filter(Boolean).map((x) => <li key={x} className="flex gap-2"><span className="text-ok">✓</span>{x}</li>)}</ul>
              {p.price > 0 ? <BuyPlan planKey={p.plan_key} label={p.label} price={p.price} current={cur} /> : <p className="text-center text-[13px] text-faint">{cur ? "Always included" : "You'll move here when a paid plan ends"}</p>}
            </section>
          );
        })}
      </div>
      <Card title="Need a few more leads?">
        <div className="grid gap-3 sm:grid-cols-3">{packs.map((k) => (
          <div key={k.pack_key} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3.5"><span><span className="block text-[14.5px] font-semibold">{k.label}</span><span className="text-[12.5px] text-faint">{inr(k.price)} + {k.gst_percent}% GST</span></span><BuyCredits packKey={k.pack_key} label={k.label} price={k.price} /></div>))}</div>
        <p className="mt-3 text-[12.5px] text-faint">Extra credits never expire. Without payment keys, we note your request and our team calls to collect by UPI.</p>
      </Card>
      {history.length > 0 && (
        <Card title="Plan history"><ul className="divide-y divide-line text-[14px]">{history.map((h) => <li key={h.id} className="flex items-center justify-between py-2"><span className="font-semibold capitalize">{h.plan_key}</span><span className="text-faint">{when(h.starts_at)} → {when(h.ends_at)} · {inr(h.amount)} · {h.status}</span></li>)}</ul></Card>
      )}
    </div>
  );
}

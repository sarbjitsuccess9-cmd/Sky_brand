import { Gift } from "lucide-react";
import { listPlans } from "@/features/admin/queries";
import { getSettings } from "@/lib/settings";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { PlanForm, TrialSettingsForm } from "@/features/admin/components/MiscForms";
import { Badge } from "@/components/ui/Bits";
import { formatINR } from "@/lib/format";

export const metadata = { title: "Plans & trial" };

export default async function PlansPage() {
  const [plans, settings] = await Promise.all([listPlans(), getSettings()]);
  return (
    <div>
      <PageHeader title="Plans & free trial" description="Entrepreneur pricing (subscription_plans) and what every new Business Engine account gets on day one." />
      <div className="relative mb-5 overflow-hidden rounded-3xl bg-night p-5 text-white sm:p-6">
        <div className="absolute -right-20 -top-20 size-72 rounded-full bg-brand/30 blur-[90px]" />
        <div className="relative flex flex-wrap items-center gap-5">
          <span className="grid size-12 place-items-center rounded-2xl bg-white/10 text-glow">
            <Gift className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="eyebrow text-glow">Free trial for new entrepreneurs</p>
            <p className="mt-1 font-display text-xl font-bold">
              {settings.free_trial_months ?? "2"} months of {(settings.trial_plan ?? "ignite").replace(/^\w/, (c) => c.toUpperCase())} — no card needed
            </p>
            <p className="text-[13px] text-white/60">Applied by createEntrepreneur() when the wizard or Google sign-up creates an account.</p>
          </div>
        </div>
        <div className="relative mt-5 rounded-2xl bg-white p-4 text-ink">
          <TrialSettingsForm months={settings.free_trial_months ?? "2"} plan={settings.trial_plan ?? "ignite"} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {plans.map((p) => (
          <Panel
            key={p.id}
            title={`${p.plan_name} · ${p.plan_price > 0 ? `${formatINR(p.plan_price)} / ${p.plan_duration_months === 1 ? "month" : `${p.plan_duration_months} months`}` : "Free"}`}
            action={
              <div className="flex items-center gap-1.5">
                <Badge tone="muted">{p.subscribers} on it</Badge>
                <Badge tone={p.is_active ? "ok" : "muted"}>{p.is_active ? "Active" : "Retired"}</Badge>
                {p.on_site ? <Badge tone="brand">On /you</Badge> : null}
                <code className="font-mono text-[11px] text-faint">{p.plan_id}</code>
              </div>
            }
          >
            <PlanForm p={p} />
          </Panel>
        ))}
      </div>
    </div>
  );
}

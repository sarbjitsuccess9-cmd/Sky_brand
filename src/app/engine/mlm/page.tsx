import { Network, Lock } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { planAtLeast } from "@/features/home/planRank";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { BrandDashboard } from "@/features/mlmbiz/components/BrandDashboard";
import { Builder } from "@/features/mlmbiz/components/Builder";
import { StartButton } from "@/features/mlmbiz/components/StartButton";
import { exampleForPlan } from "@/features/mlmbiz/engine/describe";
import { getProgram, latestBill, listOwnProducts, listTemplates, planOf } from "@/features/mlmbiz/queries";

export const metadata = { title: "MLM business" };

export default async function MlmBusinessPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { me } = await getEngine();
  const { tab = "overview" } = await searchParams;
  const templates = await listTemplates();

  if (!planAtLeast(me.subscription_plan, "summit")) {
    return (
      <>
        <PageHeader eyebrow="Grow · MLM business" title="Run your own network-marketing business" description="Design a compensation plan step by step, test it with a sample team, pay once and go live — members, orders and payouts all in your panel." />
        <div className="mb-6 flex flex-wrap items-center gap-4 rounded-3xl bg-night p-6 text-white">
          <Lock className="size-6 text-glow" />
          <div className="min-w-0 flex-1">
            <b className="font-display text-xl">Included from the Summit plan</b>
            <p className="text-[14px] text-white/70">You&apos;re on {me.subscription_plan}. Upgrade to build and run your own MLM programme — or talk to us first.</p>
          </div>
          <ButtonLink href="/engine/billing" variant="primary">See plans</ButtonLink>
          <CallbackButton topic="mlm-business" context={`Preview: ${me.subscription_plan} plan`} label="Talk to us" variant="solid" />
          <LiveChatButton topic="mlm-business" label="Chat" variant="outline" className="bg-white/10 text-white" />
        </div>
        <p className="eyebrow mb-3 text-muted">A taste of the {templates.length} ready plans</p>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {templates.slice(0, 9).map((t) => (
            <div key={t.slug} className="rounded-2xl border border-line bg-white p-4">
              <b className="font-display text-[16px]">{t.name}</b>
              <p className="mt-1 text-[13.5px] text-muted">{t.summary}</p>
              <p className="mt-2 rounded-lg bg-mist px-2.5 py-1.5 text-[12.5px] font-medium">{exampleForPlan(t.plan)[0]}</p>
            </div>
          ))}
        </div>
      </>
    );
  }

  const program = await getProgram(me.id);
  if (!program) {
    return (
      <>
        <PageHeader eyebrow="Grow · MLM business" title="Build your own network" description="Nine short steps: tell us how people join and earn, pick a structure, set the numbers, try it with a sample team, then see your bill. Nothing goes live until you pay." />
        <div className="grid items-center gap-6 rounded-3xl border border-line bg-white p-6 sm:p-8 lg:grid-cols-[1fr_auto]">
          <div>
            <Network className="mb-3 size-8 text-brand" />
            <h2 className="font-display text-2xl font-bold tracking-tight">Turn your customers into a team that sells for you.</h2>
            <p className="mt-2 max-w-2xl text-[14.5px] text-muted">Pick from {templates.length} proven plans (binary, unilevel, matrix, stair-step and more), see each one with real numbers, add your own bonuses, and know the cost before you commit.</p>
          </div>
          <StartButton />
        </div>
      </>
    );
  }

  if (program.status === "live" || program.status === "paused") return <BrandDashboard program={program} uid={me.id} tab={tab} />;

  const [products, bill] = await Promise.all([listOwnProducts(me.id, program.id), latestBill(program.id)]);
  return (
    <>
      <PageHeader eyebrow="Grow · MLM business" title="Design your plan" description="One decision per step. Every example uses your own numbers, and your plan is explained in plain words as you go." />
      <Builder
        program={{ id: program.id, name: program.name, tagline: program.tagline ?? "", goal: program.goal as "recruit" | "retail" | "both", status: program.status, step: program.builder_step, templateSlug: program.template_slug, capacity: program.member_capacity, features: (program.features ?? "").split(",").filter(Boolean), complianceAck: program.compliance_ack === 1, plan: planOf(program), staffNote: program.staff_note }}
        templates={templates}
        products={products.map((p) => ({ ...p, price: Number(p.price) }))}
        bill={bill ? { id: bill.id, total: Number(bill.total), subtotal: Number(bill.subtotal), status: bill.status } : null}
      />
    </>
  );
}

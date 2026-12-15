import { cookies } from "next/headers";
import { Network, Lock } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { planAtLeast } from "@/features/home/planRank";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { BrandDashboard } from "@/features/mlmbiz/components/BrandDashboard";
import { Builder } from "@/features/mlmbiz/components/Builder";
import { StartButton } from "@/features/mlmbiz/components/StartButton";
import { PreviewTemplates } from "@/features/mlmbiz/components/PreviewTemplates";
import { COOKIE, isLang } from "@/features/mlmbiz/i18n/lang";
import { translate } from "@/features/mlmbiz/i18n/core";
import { wantsNetworking } from "@/features/engine/network/access";
import { enableNetworkingAction } from "@/features/engine/network/actions";
import { studioKeyOk } from "@/features/mlmbiz/studioKey";
import { getProgram, latestBill, listOwnProducts, listTemplates, planOf } from "@/features/mlmbiz/queries";

export const metadata = { title: "NICI engine" };

function NiciBanner() {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-orange-300/60 bg-gradient-to-r from-orange-50 to-rose-50 p-4">
      <span className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-white">HOT · ENGINE OPTIMIZER</span>
      <p className="min-w-0 flex-1 text-[13px] text-ink/80"><b>NICI</b> lifts your market reach fastest: it links businesses and customers into one growing network, so referrals, repeat orders and new members compound faster than ads alone.</p>
    </div>
  );
}

export default async function MlmBusinessPage({ searchParams }: { searchParams: Promise<{ tab?: string; key?: string }> }) {
  const { me } = await getEngine();
  const { tab = "overview", key } = await searchParams;
  if (!(await wantsNetworking(me.id))) {
    return (
      <>
        <NiciBanner />
        <PageHeader eyebrow="Grow · Networking" title="Is networking part of your business?" description="NICI, the Network Integration Commercial Intersector, is for businesses that grow through a referral team. Turn it on and it appears in your menu." />
        <form action={enableNetworkingAction} className="max-w-xl rounded-3xl border border-brand/30 bg-gradient-to-b from-brand-50 to-white p-6">
          <Network className="size-7 text-brand" />
          <p className="mt-3 font-display text-xl font-bold">Turn on networking for my business</p>
          <p className="mt-1 text-[14px] text-muted">You can design a commission plan, test it with sample members and run your own team. Needs the Summit plan or higher to go live.</p>
          <button type="submit" className="mt-4 inline-flex h-11 items-center rounded-full bg-brand px-6 text-[14px] font-semibold text-white transition hover:bg-brand-600 active:scale-95">Yes, turn it on</button>
        </form>
      </>
    );
  }
  const templates = await listTemplates();
  const c = (await cookies()).get(COOKIE)?.value;
  const lang = isLang(c) ? c : "en";

  if (!planAtLeast(me.subscription_plan, "summit")) {
    return (
      <>
        <NiciBanner />
        <PageHeader eyebrow="Grow · NICI engine" title="NICI — Network Integration Commercial Intersector" description="Design a compensation plan step by step, test it with a sample team, pay once and go live — members, orders and payouts all in your panel." />
        <div className="mb-6 flex flex-wrap items-center gap-4 rounded-3xl bg-night p-6 text-white">
          <Lock className="size-6 text-glow" />
          <div className="min-w-0 flex-1">
            <b className="font-display text-xl">Included from the Summit plan</b>
            <p className="text-[14px] text-white/70">You&apos;re on {me.subscription_plan}. Upgrade to build and run your own NICI network programme — or talk to us first.</p>
          </div>
          <ButtonLink href="/engine/billing" variant="primary">See plans</ButtonLink>
          <CallbackButton topic="mlm-business" context={`Preview: ${me.subscription_plan} plan`} label="Talk to us" variant="solid" />
          <LiveChatButton topic="mlm-business" label="Chat" variant="outline" className="bg-white/10 text-white" />
        </div>
        <p className="eyebrow mb-3 text-muted">A taste of the {templates.length} ready plans</p>
        <PreviewTemplates templates={templates.slice(0, 9)} lang={lang} />
      </>
    );
  }

  const program = await getProgram(me.id);
  if (!program) {
    return (
      <>
        <PageHeader eyebrow="Grow · NICI engine" title="Build your own network" description="Nine short steps: tell us how people join and earn, pick a structure, set the numbers, try it with a sample team, then see your bill. Nothing goes live until you pay." />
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
      <NiciBanner />
      <PageHeader eyebrow="Grow · NICI engine" title={translate(lang, "page.title")} description={translate(lang, "page.desc")} />
      <Builder
        lang={lang}
        studio={studioKeyOk(key)}
        program={{ id: program.id, name: program.name, tagline: program.tagline ?? "", goal: program.goal as "recruit" | "retail" | "both", status: program.status, step: program.builder_step, templateSlug: program.template_slug, capacity: program.member_capacity, features: (program.features ?? "").split(",").filter(Boolean), complianceAck: program.compliance_ack === 1, plan: planOf(program), staffNote: program.staff_note }}
        templates={templates}
        products={products.map((p) => ({ ...p, price: Number(p.price) }))}
        bill={bill ? { id: bill.id, total: Number(bill.total), subtotal: Number(bill.subtotal), status: bill.status } : null}
      />
    </>
  );
}

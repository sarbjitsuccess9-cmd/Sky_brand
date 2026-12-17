import Link from "next/link";
import { ArrowRight, Gift, Lock, Megaphone, Rocket, Search, ShieldCheck, Sparkles, Video } from "lucide-react";
import { PageHeader as EnginePageHeader } from "@/features/engine/shared/ui";
import { PageHeader as SellerPageHeader } from "@/features/seller/ui/kit";
import { CallbackButton } from "@/features/support/components/SupportActions";
import { PLAN_LABEL } from "@/features/home/planRank";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getAccess } from "../access";
import { AD_PLATFORMS, isFreeByPlan, LEADGEN_MIN_PLAN, SERVICES } from "../config";
import { adHistory, impressionSummary, listAdAccounts, listLeads, listPacks, listPlatforms, myDomains, myPackOrders, myRequests } from "../queries";
import type { Member } from "../member";
import { AdAccountCard, AgentStart, DomainPicker } from "./MarketingClient";
import { LeadsPanel, PackGrid, RatingForm } from "./LeadsClient";
import { PlatformGrid } from "./PlatformsClient";
import { SkyLeads } from "./SkyLeadsClient";
import { markSeen, skyLeadsEnabled, skyOffers, skyStats, skyWaiting } from "../sky/queries";
import { one } from "@/lib/db";
import { pill, skin, type Skin } from "./skin";

type Tab = "start" | "sky" | "ads" | "leads" | "packs" | "platforms";

/** One page for both shells: /engine/leadgen (entrepreneurs) and /seller/leadgen (B2B & retail sellers). */
export async function LeadgenPage({ member: m, tab: rawTab }: { member: Member; tab?: string }) {
  const s: Skin = m.surface;
  const S = skin(s);
  const access = await getAccess(m);
  const skyOn = await skyLeadsEnabled();
  const skyWait = skyOn ? await skyWaiting(m) : 0;
  const tabs: [Tab, string][] = [["start", "Get leads"], ...(skyOn ? ([["sky", "Leads from Sky"]] as [Tab, string][]) : []), ["ads", "Ad history"], ["leads", "Leads"], ["packs", "Buy leads"], ...(s === "seller" ? ([["platforms", "Platforms"]] as [Tab, string][]) : [])];
  const tab: Tab = tabs.some(([k]) => k === rawTab) ? (rawTab as Tab) : "start";
  const phone = m.phone ?? "";
  const title = "Fill your pipeline with real leads";
  const subtitle = "Google, SEO, YouTube, Instagram and Facebook — set up with our agents, tracked in one place.";

  return (
    <>
      {s === "seller" ? <SellerPageHeader eyebrow="Lead generator" title={title} subtitle={subtitle} /> : <EnginePageHeader eyebrow="Grow · Lead generator" title={title} description={subtitle} />}
      <AccessBanner s={s} m={m} access={access} />
      <nav className={cn("no-scrollbar mb-5 flex gap-1 overflow-x-auto border-b", S.line)} aria-label="Lead generator sections">
        {tabs.map(([k, label]) => (
          <Link key={k} href={`${m.basePath}?tab=${k}`} className={cn("relative whitespace-nowrap px-4 py-2.5 text-[14px] font-semibold transition", tab === k ? S.accent : S.muted)}>
            {label}
            {k === "leads" && !access.unlocked && <Lock className="ml-1.5 inline size-3.5" />}
            {k === "sky" && skyWait > 0 && <span className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-sale px-1.5 text-[11px] font-bold leading-5 text-white">{skyWait}</span>}
            {tab === k && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand" />}
          </Link>
        ))}
      </nav>
      {tab === "start" && <StartTab m={m} s={s} unlocked={access.unlocked} phone={phone} />}
      {tab === "sky" && <SkyTab m={m} s={s} />}
      {tab === "ads" && <AdsTab m={m} s={s} phone={phone} />}
      {tab === "leads" && <LeadsTab m={m} s={s} unlocked={access.unlocked} />}
      {tab === "packs" && <PacksTab m={m} s={s} access={access} />}
      {tab === "platforms" && (
        <>
          <p className={cn("mb-4 max-w-2xl text-[14px]", S.muted)}>Connect the stores you already sell on with their link. No store there yet? A representative will open one with you — live chat or a call.</p>
          <PlatformGrid platforms={await listPlatforms(m)} skin={s} phone={phone} />
        </>
      )}
    </>
  );
}

function AccessBanner({ s, m, access }: { s: Skin; m: Member; access: Awaited<ReturnType<typeof getAccess>> }) {
  const S = skin(s);
  const locked = access.state === "locked";
  const icon = locked ? <Lock className="size-5" /> : access.state === "free" ? <Gift className="size-5" /> : <ShieldCheck className="size-5" />;
  const headline =
    access.state === "free"
      ? `Free for your first month — ${access.daysLeft} day${access.daysLeft === 1 ? "" : "s"} left`
      : access.state === "plan"
        ? `Unlocked with your ${PLAN_LABEL[LEADGEN_MIN_PLAN]}+ plan`
        : access.state === "credits"
          ? `${access.credits.toLocaleString("en-IN")} impressions left`
          : "Your free month has ended";
  const body =
    access.state === "free"
      ? `Use every lead generator program until ${formatDate(access.freeUntil)}. After that it stays on with ${PLAN_LABEL[LEADGEN_MIN_PLAN]} or above — or buy leads by impressions.`
      : access.state === "plan"
        ? "Every program, agent and lead list is open — no per-impression charges."
        : access.state === "credits"
          ? "Your bought impressions run on Google, YouTube, Instagram and Facebook until they're used up. Top up any time."
          : m.role === "entrepreneur"
            ? `Upgrade to ${PLAN_LABEL[LEADGEN_MIN_PLAN]} or higher for unlimited lead generation — or buy a pack and pay only for the impressions you use. Ad history stays free.`
            : "Buy a pack and pay only for the impressions you use. Ad history stays free. Want it all-in? Talk to us.";
  return (
    <div className={cn("relative mb-5 overflow-hidden rounded-2xl p-5", locked ? "bg-gradient-to-br from-ink to-night-3 text-white" : "bg-gradient-to-br from-brand to-[#004099] text-white")}>
      <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-glow/30 blur-[70px]" />
      <div className="relative flex flex-wrap items-center gap-4">
        <span className="grid size-12 place-items-center rounded-2xl bg-white/15">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-bold">{headline}</p>
          <p className="max-w-2xl text-[13.5px] text-white/80">{body}</p>
        </div>
        {locked && (
          <div className="flex flex-wrap gap-2">
            {m.role === "entrepreneur" ? (
              <Link href="/engine/billing" className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-ink">Upgrade to {PLAN_LABEL[LEADGEN_MIN_PLAN]} <ArrowRight className="size-4" /></Link>
            ) : (
              <CallbackButton topic="leadgen:upgrade" label="Talk to us" variant="solid" className="bg-white text-ink hover:bg-white/90" />
            )}
            <Link href={`${m.basePath}?tab=packs`} className="inline-flex h-11 items-center rounded-full border border-white/30 px-5 text-[14px] font-semibold">Buy by impressions</Link>
          </div>
        )}
      </div>
    </div>
  );
}

async function StartTab({ m, s, unlocked, phone }: { m: Member; s: Skin; unlocked: boolean; phone: string }) {
  const S = skin(s);
  if (!unlocked) {
    return (
      <div className={cn("p-8 text-center", S.card)}>
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand/10 text-brand"><Lock className="size-6" /></span>
        <h2 className="mt-4 text-xl font-bold">Lead-generation programs are locked</h2>
        <p className={cn("mx-auto mt-1 max-w-lg text-[14px]", S.muted)}>Your free month is over. Unlock Google advertising, brand SEO and social ads by upgrading, or buy leads by impressions and pay only for what runs.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href={`${m.basePath}?tab=packs`} className={S.btn("primary")}>See impression packs</Link>
          {m.role === "entrepreneur" && <Link href="/engine/billing" className={S.btn("outline")}>Compare plans</Link>}
        </div>
      </div>
    );
  }
  const [domains, requests] = await Promise.all([myDomains(m), myRequests(m)]);
  const free = isFreeByPlan("leadgen_setup", m.role, m.plan);
  const suggestion = m.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-[15px] font-bold"><span className="grid size-6 place-items-center rounded-full bg-brand text-[12px] text-white">1</span> Get a brand name that search engines can find</h2>
        <DomainPicker skin={s} mine={domains} suggestion={suggestion} />
      </section>
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-[15px] font-bold"><span className="grid size-6 place-items-center rounded-full bg-brand text-[12px] text-white">2</span> Start a program with an agent</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <AgentStart skin={s} topic="leadgen:google" kind="leadgen_setup" title="Google advertising" body="Be the first result when buyers search for what you sell. An agent builds your campaigns, keywords and budget with you." free={free} phone={phone} icon={<Search className="size-5" />} />
          <AgentStart skin={s} topic="leadgen:seo" kind="leadgen_setup" title="Brand SEO" body="Rank on Google without paying per click: your domain, site structure and business listings set up properly." free={free} phone={phone} icon={<Rocket className="size-5" />} />
          <AgentStart skin={s} topic="leadgen:social" kind="leadgen_setup" title="YouTube, Instagram & Facebook ads" body="Reels, shorts and shop ads that reach buyers where they scroll. Creatives, targeting and tracking handled for you." free={free} phone={phone} icon={<Video className="size-5" />} />
        </div>
      </section>
      <ServiceList s={s} requests={requests} />
      <section className={cn("flex flex-wrap items-center gap-3 p-4 text-[13.5px]", S.card)}>
        <Sparkles className="size-5 shrink-0 text-brand" />
        <p className="min-w-0 flex-1">Also free with your plan: <b>{Object.entries(SERVICES).filter(([k]) => k !== "ad_profile" && k !== "other" && isFreeByPlan(k, m.role, m.plan)).map(([, v]) => v.label.toLowerCase()).join(", ")}</b>.</p>
        <Link href={`${m.basePath}?tab=ads`} className={cn("font-semibold", S.accent)}>Track your existing ads →</Link>
      </section>
    </div>
  );
}

function ServiceList({ s, requests }: { s: Skin; requests: Awaited<ReturnType<typeof myRequests>> }) {
  const S = skin(s);
  if (!requests.length) return null;
  const tone = { requested: "warn", in_progress: "brand", done: "ok", cancelled: "muted" } as const;
  return (
    <section className={cn("p-5", S.card)}>
      <h2 className="mb-3 text-[15px] font-bold">Your requests with our agents</h2>
      <ul className={cn("divide-y", S.line)}>
        {requests.map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[14px] font-semibold">{SERVICES[r.kind]?.label ?? r.kind}{r.subject ? <span className={cn("font-normal", S.muted)}> · {r.subject.replace(/^[a-z]+:/, "")}</span> : null}</p>
              <span className={pill(tone[r.status as keyof typeof tone] ?? "muted")}>{r.status.replace("_", " ")}</span>
              {r.free_by_plan ? <span className={pill("ok")}>Free with your plan</span> : r.price ? <span className={pill(r.payment_status === "paid" ? "ok" : "warn")}>{r.payment_status === "paid" ? "Paid" : `₹${r.price} + GST`}</span> : null}
            </div>
            <p className={cn("text-[12.5px]", S.muted)}>{formatDate(r.created_at)}{r.assigned_agent ? ` · Agent: ${r.assigned_agent}` : ""}{r.staff_notes ? ` · ${r.staff_notes}` : ""}</p>
            {r.status === "done" && !r.rated && <RatingForm requestId={r.id} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

async function SkyTab({ m, s }: { m: Member; s: Skin }) {
  const [offers, stats, paused] = await Promise.all([
    skyOffers(m),
    skyStats(m),
    one<{ paused: number }>("SELECT paused FROM sky_lg_member_settings WHERE member_role = ? AND member_id = ?", [m.role, m.id]),
  ]);
  await markSeen(m);
  return <SkyLeads skin={s} offers={offers} stats={stats} paused={Boolean(paused?.paused)} />;
}

async function AdsTab({ m, s, phone }: { m: Member; s: Skin; phone: string }) {
  const S = skin(s);
  const [accounts, history] = await Promise.all([listAdAccounts(m), adHistory(m, 30)]);
  return (
    <div className="space-y-4">
      <p className={cn("max-w-3xl text-[14px]", S.muted)}>
        Already advertising? Your whole history is <b>free</b> to track here. No profile yet? Our agents create one for <b>₹150 + GST per platform</b>. Impressions, clicks, spend and sales from Amazon Ads, Meta and YouTube sit side by side.
      </p>
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {AD_PLATFORMS.map((p) => {
          const a = accounts.find((x) => x.platform === p.slug) ?? null;
          return <AdAccountCard key={p.slug} skin={s} def={p} account={a} history={a ? (history[a.id] ?? []) : []} phone={phone} />;
        })}
      </div>
    </div>
  );
}

async function LeadsTab({ m, s, unlocked }: { m: Member; s: Skin; unlocked: boolean }) {
  const S = skin(s);
  if (!unlocked) {
    return (
      <div className={cn("p-8 text-center", S.card)}>
        <Lock className="mx-auto size-8 text-brand" />
        <h2 className="mt-3 text-lg font-bold">Your leads appear here once lead generation is unlocked</h2>
        <p className={cn("mx-auto mt-1 max-w-md text-[14px]", S.muted)}>Upgrade or buy an impression pack — leads, details and impressions per platform show up the moment it&apos;s on.</p>
        <Link href={`${m.basePath}?tab=packs`} className={cn("mt-4", S.btn("primary"))}>Buy by impressions</Link>
      </div>
    );
  }
  const [leads, summary] = await Promise.all([listLeads(m), impressionSummary(m)]);
  return <LeadsPanel skin={s} leads={leads} summary={summary} exportHref={`${m.basePath}/export`} />;
}

async function PacksTab({ m, s, access }: { m: Member; s: Skin; access: Awaited<ReturnType<typeof getAccess>> }) {
  const S = skin(s);
  const [packs, orders] = await Promise.all([listPacks(), myPackOrders(m)]);
  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h2 className="text-lg font-bold"><Megaphone className="mr-2 inline size-5 text-brand" />Pay only for the impressions you use</h2>
        <p className={cn("mt-1 text-[14px]", S.muted)}>Packs run across Google, YouTube, Instagram and Facebook with our agents managing the campaigns. {access.credits > 0 ? <b>You have {access.credits.toLocaleString("en-IN")} impressions left.</b> : null}</p>
      </div>
      <PackGrid skin={s} packs={packs} />
      {orders.length > 0 && (
        <div className={cn("p-5", S.card)}>
          <h3 className="mb-2 text-[14px] font-bold">Your purchases</h3>
          <ul className={cn("divide-y text-[13.5px]", S.line)}>
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{o.name} · {o.impressions.toLocaleString("en-IN")} impressions · {formatDate(o.created_at)}</span>
                <span className={pill(o.status === "paid" ? "ok" : "warn")}>{o.status === "paid" ? "Paid" : "Awaiting payment"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Clock, Link2, Megaphone, MousePointerClick, ShieldCheck, Star, UserRoundSearch } from "lucide-react";
import { Avatar } from "@/components/ui/Bits";
import { PageHeader as EnginePageHeader } from "@/features/engine/shared/ui";
import { PageHeader as SellerPageHeader } from "@/features/seller/ui/kit";
import { pill, skin, type Skin } from "@/features/leadgen/components/skin";
import { PayButton } from "@/features/payments/components/PayButton";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Brand } from "../core";
import { BANDS, GOALS, LANGUAGES, NICHES, PLATFORMS, STATUS, goalLabel, type EngagementStatus } from "../config";
import { hireAction, withdrawAction } from "../actions";
import { brandCampaign, brandCampaigns, brandedCreatorIds, brandRequests, deliverables, directory, directoryStates, disputesFor, engagementPayment, engagementStats, getInfluencerSettings, reviewFor, timeline } from "../queries";
import { QuickAction } from "./ActionForm";
import { StatusPill } from "./Bits";
import { ConversionForm, CreatorPicker, ManagerRequest, RatePanel, ReviewPanel } from "./BrandClient";
import { BriefSummary, DeliverableList, Timeline, deliverablesText } from "./Detail";
import { DirectoryFilters } from "./DirectoryFilters";
import { DisputeForm } from "./CreatorForms";
import { GuideCards } from "./GuideCards";

type SP = { tab?: string; brief?: string; q?: string; platform?: string; niche?: string; language?: string; band?: string; state?: string; verified?: string; sort?: string };
const TABS = [["creators", "Find creators"], ["campaigns", "My campaigns"], ["guides", "Free guides"]] as const;
const Header = ({ s, title, subtitle }: { s: Skin; title: string; subtitle: string }) =>
  s === "seller" ? <SellerPageHeader eyebrow="Creators" title={title} subtitle={subtitle} /> : <EnginePageHeader eyebrow="Grow · Creators" title={title} description={subtitle} />;

/** /engine/influencers and /seller/influencers — one page for both shells. */
export async function BrandHub({ brand: b, sp }: { brand: Brand; sp: SP }) {
  const s: Skin = b.surface;
  const S = skin(s);
  const tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as (typeof TABS)[number][0]) : sp.brief ? "creators" : "creators";
  const pick = <T extends { slug: string }>(list: readonly T[], v?: string) => (list.some((x) => x.slug === v) ? v : undefined);
  const settings = await getInfluencerSettings();
  return (
    <>
      <Header s={s} title="Make videos that grow your brand" subtitle="Hire verified Indian creators, compare their quotes, pay into Sky's hold — and release payment only when you love the video." />
      <nav className={cn("no-scrollbar mb-5 flex gap-1 overflow-x-auto border-b", S.line)} aria-label="Creators sections">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`${b.basePath}?tab=${k}`} className={cn("relative whitespace-nowrap px-4 py-2.5 text-[14px] font-semibold transition", tab === k ? S.accent : S.muted)}>
            {label}
            {tab === k && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand" />}
          </Link>
        ))}
      </nav>
      {tab === "creators" && (
        <CreatorsTab b={b} s={s} maxCreators={settings.max_creators_per_brief} minBudget={settings.min_budget} sp={sp} filters={{ q: sp.q?.slice(0, 60), platform: pick(PLATFORMS, sp.platform), niche: pick(NICHES, sp.niche), language: pick(LANGUAGES, sp.language), band: pick(BANDS, sp.band), state: sp.state?.slice(0, 60), verified: sp.verified === "1", sort: sp.sort }} />
      )}
      {tab === "campaigns" && <CampaignsTab b={b} s={s} />}
      {tab === "guides" && (
        <div className="space-y-4">
          <p className={cn("max-w-2xl text-[14px]", S.muted)}>Everything we tell new brands, free. Then brief a creator in two minutes.</p>
          <GuideCards />
          <Link href="/influencers/guidelines" className={cn("inline-flex items-center gap-1.5 text-[13.5px] font-semibold", S.accent)}><ShieldCheck className="size-4" /> Content guidelines (#ad rules) <ChevronRight className="size-4" /></Link>
        </div>
      )}
    </>
  );
}

async function CreatorsTab({ b, s, sp, filters, maxCreators, minBudget }: { b: Brand; s: Skin; sp: SP; filters: Parameters<typeof directory>[0]; maxCreators: number; minBudget: number }) {
  const S = skin(s);
  const [creators, states, briefed, requests] = await Promise.all([directory(filters), directoryStates(), brandedCreatorIds(b), brandRequests(b)]);
  const initial = Number(sp.brief) || undefined;
  return (
    <div className="space-y-5">
      <div className={cn("flex flex-wrap items-center justify-between gap-3 p-4", S.card)}>
        <div className="min-w-0 flex-1 basis-64">
          <p className="flex items-center gap-2 text-[15px] font-bold"><UserRoundSearch className="size-5 text-brand" /> Don&apos;t have time to browse?</p>
          <p className={cn("text-[13px]", S.muted)}>Sky&apos;s influencer manager will shortlist creators and set the campaign up with you.</p>
        </div>
        <ManagerRequest phone={b.phone} />
      </div>
      {requests.length > 0 && (
        <ul className="flex flex-wrap gap-2">{requests.slice(0, 3).map((r) => <li key={r.id} className={pill(r.status === "closed" ? "muted" : "brand")}>Request #{r.id} · {r.status.replace("_", " ")}</li>)}</ul>
      )}
      <DirectoryFilters states={states} keep={["tab"]} />
      {creators.length === 0 ? (
        <p className={cn("py-12 text-center text-[14px]", S.muted)}>No creators match those filters. Clear one, or ask Sky&apos;s influencer manager above.</p>
      ) : (
        <CreatorPicker creators={creators} briefed={briefed} brandName={b.business} minBudget={minBudget} maxCreators={maxCreators} initial={initial} />
      )}
    </div>
  );
}

async function CampaignsTab({ b, s }: { b: Brand; s: Skin }) {
  const S = skin(s);
  const list = await brandCampaigns(b);
  if (!list.length) {
    return (
      <div className={cn("flex flex-col items-center gap-3 p-10 text-center", S.card)}>
        <Megaphone className="size-8 text-brand" />
        <p className="text-[16px] font-bold">No campaigns yet</p>
        <p className={cn("max-w-sm text-[13.5px]", S.muted)}>Pick a creator in Find creators and send your first brief. Quotes from several creators appear side by side.</p>
        <Link href={`${b.basePath}?tab=creators`} className={S.btn("primary")}>Find creators</Link>
      </div>
    );
  }
  return (
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {list.map((c) => (
        <li key={c.id}>
          <Link href={`${b.basePath}/campaigns/${c.id}`} className={cn("group flex h-full flex-col gap-2 p-4 transition hover:-translate-y-0.5 hover:shadow-lift", S.card)}>
            <div className="flex items-start justify-between gap-2"><p className="font-display text-[16px] font-bold leading-snug">{c.title}</p><ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-1" /></div>
            <p className={cn("text-[12.5px]", S.muted)}>{goalLabel(c.goal)} · {c.budget ? `${formatINR(c.budget)} per creator` : "Performance pay"}{c.deadline ? ` · by ${formatDate(c.deadline)}` : ""}</p>
            <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
              <span className={pill("muted")}>{c.creators} briefed</span>
              {c.quoted > 0 && <span className={pill("warn")}>{c.quoted} quote{c.quoted > 1 ? "s" : ""} to review</span>}
              {c.hired > 0 && <span className={pill("brand")}>{c.hired} hired</span>}
              {c.done > 0 && <span className={pill("ok")}>{c.done} approved</span>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** /…/influencers/campaigns/[id] */
export async function CampaignDetail({ brand: b, id }: { brand: Brand; id: number }) {
  const s: Skin = b.surface;
  const S = skin(s);
  const c = await brandCampaign(id, b);
  if (!c) notFound();
  const settings = await getInfluencerSettings();
  const engs = c.engagements;
  const quotes = engs.filter((e) => e.quote_amount != null || e.agreed_amount != null);
  return (
    <>
      <Link href={`${b.basePath}?tab=campaigns`} className={cn("mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold", S.muted)}><ArrowLeft className="size-4" /> My campaigns</Link>
      <Header s={s} title={c.title} subtitle={`${goalLabel(c.goal)} · ${deliverablesText(c.deliverables)}`} />
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          {engs.length > 1 && quotes.length > 0 && (
            <section className={cn("overflow-hidden", S.card)}>
              <h2 className="px-5 pt-4 text-[15px] font-bold">Compare quotes</h2>
              <div className="overflow-x-auto p-2">
                <table className="w-full min-w-[520px] text-[13.5px]">
                  <thead><tr className={cn("text-left text-[11px] font-semibold uppercase tracking-wider", S.muted)}>{["Creator", "Your offer", "Their quote", "Days", "Rating", ""].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
                  <tbody>
                    {[...quotes].sort((a, z) => (a.quote_amount ?? a.agreed_amount ?? 0) - (z.quote_amount ?? z.agreed_amount ?? 0)).map((e) => (
                      <tr key={e.id} className={cn("border-t", S.line)}>
                        <td className="px-3 py-2.5 font-semibold">{e.creator_name}</td><td className="px-3 py-2.5">{formatINR(e.offer_amount)}</td>
                        <td className="px-3 py-2.5 font-bold">{formatINR(e.quote_amount ?? e.agreed_amount)}</td><td className="px-3 py-2.5">{e.quote_days ?? "—"}</td>
                        <td className="px-3 py-2.5">{e.creator_rating_count ? `${e.creator_rating.toFixed(1)} ★` : "New"}</td><td className="px-3 py-2.5"><StatusPill status={e.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {await Promise.all(engs.map((e) => <EngagementCard key={e.id} e={e} b={b} s={s} maxRevisions={settings.max_revisions} gst={settings.brand_gst_percent} />))}
        </div>
        <aside className={cn("h-fit p-5", S.card)}>
          <h2 className="mb-3 text-[15px] font-bold">The brief</h2>
          <BriefSummary b={{ ...c, brand_name: c.brand_name }} offer={c.budget} />
        </aside>
      </div>
    </>
  );
}

async function EngagementCard({ e, b, s, maxRevisions, gst }: { e: Awaited<ReturnType<typeof brandCampaign>> extends infer C ? NonNullable<C>["engagements"][number] : never; b: Brand; s: Skin; maxRevisions: number; gst: number }) {
  const S = skin(s);
  const [items, events, stats, disputes, payment, review] = await Promise.all([deliverables(e.id), timeline(e.id), engagementStats(e.id), disputesFor(e.id), engagementPayment(e.id, b), reviewFor(e.id)]);
  const st = STATUS[e.status as EngagementStatus];
  const usedRevisions = new Set(items.filter((d) => d.status === "revision_requested").map((d) => d.round_no)).size;
  const needsFunding = !!e.agreed_amount && e.agreed_amount > 0 && !e.funded;
  const perf = ["per_sale", "per_lead", "hybrid"].includes(e.pay_model) && !["invited", "quoted", "declined", "cancelled"].includes(e.status);
  return (
    <section className={cn("space-y-4 p-4 sm:p-5", S.card)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link href={`/influencers/${e.creator_slug}`} className="flex min-w-0 items-center gap-3">
          <Avatar name={e.creator_name} src={e.creator_avatar} size={48} />
          <div className="min-w-0"><p className="truncate font-display text-[17px] font-bold">{e.creator_name}</p><p className={cn("flex items-center gap-1 text-[12.5px]", S.muted)}>{e.creator_rating_count ? <><Star className="size-3.5 fill-gold text-gold" /> {e.creator_rating.toFixed(1)} ({e.creator_rating_count})</> : "New creator"}</p></div>
        </Link>
        <StatusPill status={e.status} />
      </div>
      <p className={cn("text-[13.5px]", S.muted)}>{st.brand}</p>

      {e.quote_amount != null && ["quoted", "invited"].includes(e.status) && (
        <div className={cn("rounded-xl p-3 text-[14px]", S.soft)}>
          <p><b>{formatINR(e.quote_amount)}</b> {e.quote_days ? `· ${e.quote_days} days` : ""} <span className={S.muted}>(your offer was {formatINR(e.offer_amount)})</span></p>
          {e.quote_note && <p className="mt-1 text-[13px]">&ldquo;{e.quote_note}&rdquo;</p>}
        </div>
      )}
      {e.status === "declined" && e.declined_reason && <p className={cn("text-[13px]", S.muted)}>Reason: {e.declined_reason}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {e.status === "quoted" && <QuickAction action={hireAction} id={e.id} label={`Accept quote · ${formatINR(e.quote_amount)}`} variant="primary" size="md" />}
        {needsFunding && ["accepted", "in_review", "revision", "approved"].includes(e.status) && (
          payment?.status === "offline_pending" ? (
            <span className={pill("warn")}><Clock className="size-3.5" /> Payment noted — our team will call you to collect {formatINR(payment.total)}</span>
          ) : (
            <PayButton input={{ purpose: "influencer_campaign", refId: String(e.id), amount: e.agreed_amount ?? 0, gstPercent: gst, description: `Creator campaign — ${e.title}` }} label={`Pay ${formatINR(e.agreed_amount)} into Sky's hold`} />
          )
        )}
        {e.funded === 1 && <span className={pill("ok")}><ShieldCheck className="size-3.5" /> {formatINR(e.agreed_amount)} held by Sky</span>}
        {["invited", "quoted", "accepted"].includes(e.status) && !e.funded && <QuickAction action={withdrawAction} id={e.id} label="Withdraw" variant="outline" />}
      </div>

      {items.length > 0 && <div><h3 className="mb-2 text-[14px] font-bold">Deliverables</h3><DeliverableList items={items} /></div>}
      {e.status === "in_review" && <ReviewPanel id={e.id} revisionsLeft={Math.max(0, maxRevisions - usedRevisions)} />}
      {["approved", "completed"].includes(e.status) && !e.reviewed && <RatePanel id={e.id} />}
      {review && <p className={pill("ok")}>You rated {review.rating}/5</p>}

      {perf && (
        <div className="space-y-2">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"><span className="inline-flex items-center gap-1 font-semibold"><Link2 className="size-4 text-brand" /> Tracking link</span><code className={cn("rounded px-1.5 py-0.5 text-[12px]", S.soft)}>/influencers/go/{e.track_code}</code>
            <span className={cn("inline-flex items-center gap-1", S.muted)}><MousePointerClick className="size-3.5" /> {stats.clicks} clicks · {stats.sales} sales · {stats.leads} leads</span></p>
          {e.pay_model !== "fixed" && <ConversionForm id={e.id} model={e.pay_model} />}
        </div>
      )}

      <details className="group">
        <summary className={cn("cursor-pointer list-none text-[13px] font-semibold", S.accent)}>Timeline <span className="text-muted group-open:hidden">({events.length})</span></summary>
        <div className="mt-3"><Timeline events={events} /></div>
      </details>
      {disputes.map((d) => <p key={d.id} className="rounded-xl bg-sale/8 p-3 text-[13px] ring-1 ring-sale/20"><b>Dispute {d.status}</b> · {d.reason}{d.resolution ? ` — Sky: ${d.resolution}` : ""}</p>)}
      {!["invited", "quoted", "declined", "cancelled", "completed"].includes(e.status) && !e.open_dispute && <DisputeForm id={e.id} />}
    </section>
  );
}

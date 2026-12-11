import Link from "next/link";
import { BadgeCheck, ExternalLink, MapPin, Star } from "lucide-react";
import { Avatar } from "@/components/ui/Bits";
import { formatCompact, formatDate, formatINR } from "@/lib/format";
import { requireRole } from "@/lib/session";
import { cn } from "@/lib/utils";
import { bandLabel, languageLabel, nicheLabel, deliverableLabel, payModelLabel } from "@/features/influencers/config";
import { adminCampaigns, adminCounts, adminCreators, adminDisputes, adminPaidHistory, adminPayouts, adminRequests, getInfluencerSettings } from "@/features/influencers/queries";
import { PlatformBadge } from "@/features/influencers/components/Bits";
import { DecideForm, FlagControls, PayoutRow, RequestForm, ResolveForm, SettingsForm } from "@/features/influencers/components/AdminClient";

export const metadata = { title: "Influencers" };

const TABS = [["applications", "Applications", "pending"], ["creators", "Creators", ""], ["campaigns", "Campaigns", ""], ["disputes", "Disputes", "disputes"], ["payouts", "Payouts", "payouts"], ["requests", "Manager requests", "requests"], ["settings", "Fees & settings", ""]] as const;
const card = "rounded-2xl border border-line bg-white";

export default async function AdminInfluencers({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireRole("admin", "/admin/influencers");
  const sp = await searchParams;
  const tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "applications";
  const counts = await adminCounts();
  return (
    <div className="space-y-5">
      <div><p className="eyebrow text-brand">Creators</p><h1 className="font-display text-[26px] font-bold tracking-tight">Influencer programme</h1></div>
      <nav className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {TABS.map(([k, label, c]) => {
          const n = c ? counts[c as keyof typeof counts] : 0;
          return (
            <Link key={k} href={`/admin/influencers?tab=${k}`} className={cn("relative whitespace-nowrap px-4 py-2.5 text-[14px] font-semibold", tab === k ? "text-brand" : "text-muted hover:text-ink")}>
              {label}{n > 0 && <span className="ml-1.5 rounded-full bg-sale px-1.5 py-0.5 text-[10.5px] font-bold text-white">{n}</span>}
              {tab === k && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand" />}
            </Link>
          );
        })}
      </nav>
      {tab === "applications" && <Applications />}
      {tab === "creators" && <Creators />}
      {tab === "campaigns" && <Campaigns />}
      {tab === "disputes" && <Disputes />}
      {tab === "payouts" && <Payouts />}
      {tab === "requests" && <Requests />}
      {tab === "settings" && <div className={cn(card, "p-5")}><SettingsForm s={await getInfluencerSettings()} /></div>}
    </div>
  );
}

const Empty = ({ t }: { t: string }) => <p className={cn(card, "p-10 text-center text-[14px] text-muted")}>{t}</p>;

async function Applications() {
  const rows = (await adminCreators()).filter((c) => c.status === "pending" || c.status === "rejected");
  if (!rows.length) return <Empty t="No applications waiting. Nice." />;
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {rows.map((c) => (
        <li key={c.id} className={cn(card, "space-y-3 p-5")}>
          <div className="flex items-start gap-3">
            <Avatar name={c.display_name} size={52} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[17px] font-bold">{c.display_name} <span className={cn("ml-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", c.status === "pending" ? "bg-warn/15 text-warn" : "bg-sale/10 text-sale")}>{c.status}</span></p>
              <p className="flex items-center gap-1 text-[12.5px] text-muted"><MapPin className="size-3" /> {[c.city, c.state].join(", ")} · applied {formatDate(c.applied_at)} · {c.owner_role} #{c.owner_id}</p>
              <p className="text-[12.5px] text-muted">{c.contact_email}</p>
            </div>
          </div>
          {c.headline && <p className="text-[14px] font-medium">{c.headline}</p>}
          {c.bio && <p className="line-clamp-4 text-[13.5px] text-ink/80">{c.bio}</p>}
          <div className="space-y-1.5">
            {c.channels.map((ch) => (
              <a key={ch.platform} href={ch.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center justify-between gap-2 rounded-lg bg-mist px-3 py-2 text-[13px] hover:bg-brand/10"><span className="flex items-center gap-2"><PlatformBadge platform={ch.platform} /> {ch.handle}</span><span className="flex items-center gap-1 text-muted">{formatCompact(ch.followers)} <ExternalLink className="size-3" /></span></a>
            ))}
          </div>
          <p className="text-[12.5px] text-muted">{bandLabel(c.followers_band)} · {c.niches.map(nicheLabel).join(", ")} · {c.languages.map(languageLabel).join(", ")}</p>
          <p className="text-[12.5px]">Rates: {c.rates.map((r) => `${deliverableLabel(r.deliverable)} ${formatINR(r.price)}`).join(" · ")}</p>
          <div className="flex flex-wrap gap-2">{c.samples.map((x) => <a key={x.id} href={x.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-[12px] font-semibold hover:border-ink">{x.title || x.kind} <ExternalLink className="size-3" /></a>)}</div>
          <p className="text-[12px] text-muted">Consent: {c.consent_ok ? "given" : "missing"}{c.admin_note ? ` · last note: ${c.admin_note}` : ""}</p>
          <DecideForm id={c.id} />
        </li>
      ))}
    </ul>
  );
}

async function Creators() {
  const rows = (await adminCreators()).filter((c) => c.status === "approved" || c.status === "suspended");
  if (!rows.length) return <Empty t="No approved creators yet." />;
  return (
    <ul className="space-y-3">
      {rows.map((c) => (
        <li key={c.id} className={cn(card, "flex flex-wrap items-center gap-x-6 gap-y-3 p-4")}>
          <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
            <Avatar name={c.display_name} src={c.avatar_url} size={44} />
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate font-semibold">{c.display_name} {c.is_verified && <BadgeCheck className="size-4 text-brand" />} {c.status === "suspended" && <span className="rounded-full bg-sale/10 px-2 text-[11px] text-sale">suspended</span>}</p>
              <p className="text-[12.5px] text-muted">{c.owner_role === "demo" ? "demo creator" : `${c.owner_role} #${c.owner_id}`} · {formatCompact(c.followers_total)} followers · {c.rating_count ? <span className="inline-flex items-center gap-0.5"><Star className="size-3 fill-gold text-gold" />{c.rating_avg.toFixed(1)}</span> : "no ratings"} · {c.campaigns_done} campaigns</p>
            </div>
          </div>
          <FlagControls id={c.id} verified={c.is_verified} promoted={c.is_promoted} weight={c.promo_weight} status={c.status} />
        </li>
      ))}
    </ul>
  );
}

async function Campaigns() {
  const rows = await adminCampaigns();
  if (!rows.length) return <Empty t="No campaigns yet." />;
  return (
    <div className={cn(card, "overflow-x-auto")}>
      <table className="w-full min-w-[720px] text-[13.5px]">
        <thead><tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-muted">{["Campaign", "Brand", "Pay", "Creators", "Hired", "Funded", "Approved", "Created"].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={c.id} className="border-b border-line last:border-0"><td className="px-4 py-3 font-semibold">{c.title}</td><td className="px-4 py-3">{c.brand_name} <span className="text-muted">({c.brand_role})</span></td><td className="px-4 py-3">{payModelLabel(c.pay_model)}{c.budget ? ` · ${formatINR(c.budget)}` : ""}</td><td className="px-4 py-3">{c.creators}</td><td className="px-4 py-3">{c.hired}</td><td className="px-4 py-3">{Number(c.funded)}</td><td className="px-4 py-3">{c.done}</td><td className="px-4 py-3 text-muted">{formatDate(c.created_at)}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}

async function Disputes() {
  const rows = await adminDisputes();
  if (!rows.length) return <Empty t="No disputes. Everyone is happy." />;
  return (
    <ul className="space-y-3">{rows.map((d) => (
      <li key={d.id} className={cn(card, "space-y-2 p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{d.title} <span className="font-normal text-muted">· {d.brand_name} ↔ {d.creator_name}{d.agreed_amount ? ` · ${formatINR(d.agreed_amount)}` : ""}</span></p><span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", d.status === "open" ? "bg-sale/10 text-sale" : "bg-ok/12 text-ok")}>{d.status}</span></div>
        <p className="text-[13.5px]">Raised by <b>{d.raised_by}</b>: {d.reason}</p>
        {d.status === "open" ? <ResolveForm id={d.id} /> : <p className="text-[13px] text-muted">{d.outcome?.replace("_", " ")} — {d.resolution}</p>}
      </li>
    ))}</ul>
  );
}

async function Payouts() {
  const [groups, history] = await Promise.all([adminPayouts(), adminPaidHistory()]);
  return (
    <div className="space-y-6">
      <p className="text-[13px] text-muted">Approved = the brand approved the work and the money is held by Sky (or no up-front fee was agreed). Pay the creator by UPI/bank, then enter the reference. Nothing is sent automatically.</p>
      {groups.length === 0 ? <Empty t="Nothing to pay out." /> : (
        <ul className="space-y-3">{groups.map((g) => (
          <li key={g.influencer_id} className={cn(card, "space-y-3 p-4")}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{g.display_name} <span className="font-normal text-muted">· {g.payout_hint ?? "no payout details yet"}</span></p>
              <p className="text-[13px]"><b className="font-display text-[18px]">{formatINR(g.approved)}</b> ready{g.pending > 0 && <span className="text-muted"> · {formatINR(g.pending)} pending approval/funding</span>}</p></div>
            <PayoutRow id={g.influencer_id} held={g.held > 0} approved={g.approved} />
          </li>
        ))}</ul>
      )}
      {history.length > 0 && (
        <section><h2 className="mb-2 font-display text-[16px] font-bold">Recently paid</h2>
          <ul className={cn(card, "divide-y divide-line")}>{history.map((h) => <li key={h.id} className="flex justify-between gap-3 px-4 py-2.5 text-[13.5px]"><span>{h.display_name} · {h.title ?? "—"}</span><span className="text-muted">{formatINR(h.net_amount)} · ref {h.payout_ref} · {formatDate(h.paid_at)}</span></li>)}</ul></section>
      )}
    </div>
  );
}

async function Requests() {
  const rows = await adminRequests();
  if (!rows.length) return <Empty t="No requests for the influencer manager." />;
  return (
    <ul className="space-y-3">{rows.map((r) => (
      <li key={r.id} className={cn(card, "space-y-2 p-4")}>
        <p className="font-semibold">{r.brand_name} <span className="font-normal text-muted">({r.brand_role}) · {formatDate(r.created_at)}{r.routed_ref ? ` · routed ${r.routed_ref}` : " · not routed (no staff registry)"}</span></p>
        <p className="text-[13.5px]">{r.goal ?? "—"}{r.budget ? ` · budget ${formatINR(r.budget)}` : ""} · {r.niches || "any topic"} · {r.platforms || "any platform"}{r.phone ? ` · ${r.phone}` : ""}</p>
        <p className="text-[13.5px] text-ink/80">{r.notes}</p>
        <RequestForm id={r.id} status={r.status} note={r.staff_note} />
      </li>
    ))}</ul>
  );
}

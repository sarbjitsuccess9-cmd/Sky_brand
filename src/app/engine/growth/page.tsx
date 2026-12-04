import Link from "next/link";
import { ArrowRight, Landmark, Magnet, Megaphone, Store } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel, td, th } from "@/features/engine/shared/ui";
import { listCampaigns, listFundingApps, listFundingOptions } from "@/features/engine/growth/queries";
import { listPlatforms } from "@/features/leadgen/queries";
import { loadMember } from "@/features/leadgen/member";
import { PlatformGrid } from "@/features/leadgen/components/PlatformsClient";
import { setCampaignStatusAction } from "@/features/engine/growth/actions";
import { ApplyFundingButton, NewCampaignButton } from "@/features/engine/growth/GrowthUI";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { formatCompact, formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Growth" };

const CAMP_TONE = { active: "ok", draft: "muted", paused: "warn", completed: "brand", cancelled: "sale" } as const;
const FUND_TONE = { pending: "warn", approved: "ok", disbursed: "ok", rejected: "sale" } as const;

export default async function GrowthPage() {
  const { me } = await getEngine();
  const member = (await loadMember("entrepreneur", me.id))!;
  const [markets, campaigns, options, apps] = await Promise.all([listPlatforms(member), listCampaigns(me.id), listFundingOptions(), listFundingApps(me.id)]);
  const connected = markets.filter((m) => m.status === "connected").length;
  const activeBudget = campaigns.filter((c) => c.status === "active").reduce((n, c) => n + Number(c.budget), 0);

  return (
    <>
      <PageHeader eyebrow="Grow" title="Sell more, everywhere" description="Put your catalogue on every marketplace, run ads without an agency, and get funding when you're ready to scale." />
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { icon: Store, label: "Platforms connected", v: `${connected} of ${markets.length}` },
          { icon: Megaphone, label: "Active ad budget", v: formatINR(activeBudget) },
          { icon: Landmark, label: "Funding applications", v: String(apps.length) },
        ].map((k) => (
          <div key={k.label} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
            <span className="grid size-11 place-items-center rounded-2xl bg-brand-50 text-brand">
              <k.icon className="size-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">{k.label}</p>
              <p className="font-display text-xl font-bold tabular-nums">{k.v}</p>
            </div>
          </div>
        ))}
      </div>

      <Link href="/engine/leadgen" className="group mb-5 flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-br from-brand to-[#0b4fe0] p-5 text-white">
        <span className="grid size-11 place-items-center rounded-2xl bg-white/15"><Magnet className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold">Lead generator — free for your first month</span>
          <span className="block text-[13px] text-white/80">Google, SEO, YouTube, Instagram and Facebook with our agents. Track your ad history for free.</span>
        </span>
        <ArrowRight className="size-5 transition group-hover:translate-x-1" />
      </Link>

      <Panel title="Platforms" description="Connect your store links. No store on a platform yet? A representative opens one with you." className="mb-5">
        <PlatformGrid platforms={markets} skin="engine" phone={member.phone ?? ""} />
      </Panel>

      <Panel title="Ad campaigns" description="Plan, launch and pause ads from one place." action={<NewCampaignButton />} className="mb-5" bodyClass="p-0">
        {campaigns.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={<Megaphone className="size-5" />} title="No campaigns yet" body="Start with ₹500 on Instagram reels — your advisor can help you pick the audience." />
          </div>
        ) : (
          <div className="overflow-x-auto px-5">
            <table className="w-full min-w-[720px]">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Campaign</th>
                  <th className={th}>Platform</th>
                  <th className={th}>Dates</th>
                  <th className={th}>Budget</th>
                  <th className={th}>Status</th>
                  <th className={th} />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className={cn(td, "font-semibold")}>
                      {c.name}
                      <p className="text-[12px] font-normal capitalize text-faint">{c.type}</p>
                    </td>
                    <td className={cn(td, "capitalize")}>{c.platform}</td>
                    <td className={cn(td, "text-muted")}>
                      {formatDate(c.start_date, { day: "numeric", month: "short" })} → {c.end_date ? formatDate(c.end_date, { day: "numeric", month: "short" }) : "ongoing"}
                    </td>
                    <td className={cn(td, "font-semibold tabular-nums")}>₹{formatCompact(c.budget)}</td>
                    <td className={td}><Badge tone={CAMP_TONE[c.status]}>{c.status}</Badge></td>
                    <td className={cn(td, "text-right")}>
                      {(c.status === "active" || c.status === "paused" || c.status === "draft") && (
                        <form action={setCampaignStatusAction} className="inline-flex gap-1.5">
                          <input type="hidden" name="id" value={c.id} />
                          <button name="status" value={c.status === "active" ? "paused" : "active"} className="rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-brand">
                            {c.status === "active" ? "Pause" : c.status === "paused" ? "Resume" : "Launch"}
                          </button>
                          {c.status !== "draft" && (
                            <button name="status" value="completed" className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-muted hover:bg-mist">
                              End
                            </button>
                          )}
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        <Panel title="Funding desk" description="Government schemes and bank loans for small businesses." bodyClass="p-0">
          <ul className="divide-y divide-line">
            {options.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-5 py-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-mist">
                  <Landmark className="size-5 text-ink" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold">{f.plan_name}</p>
                  <p className="truncate text-[12px] text-muted">
                    {f.bank_name} · ₹{formatCompact(f.min_amount)}–₹{formatCompact(f.max_amount)} · {Number(f.interest_rate) ? `${f.interest_rate}%` : "subsidy"} · {f.tenure_months} mo
                  </p>
                </div>
                <ApplyFundingButton f={f} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Your applications">
          {apps.length === 0 ? (
            <p className="text-[14px] text-muted">No applications yet. MUDRA Shishu is the fastest place to start — collateral-free up to ₹50,000.</p>
          ) : (
            <ul className="space-y-3">
              {apps.map((a) => (
                <li key={a.id} className="rounded-2xl border border-line p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">{a.plan_name}</p>
                    <Badge tone={FUND_TONE[a.status]}>{a.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {formatINR(a.amount)} · {a.tenure} months · applied {formatDate(a.applied_at)}
                  </p>
                  {a.notes && <p className="mt-1 text-[12.5px] text-ink/80">{a.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

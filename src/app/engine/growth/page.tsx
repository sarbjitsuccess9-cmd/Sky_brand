import { CheckCircle2, Landmark, Megaphone, Store } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel, td, th } from "@/features/engine/shared/ui";
import { listCampaigns, listFundingApps, listFundingOptions, listMarketplaces } from "@/features/engine/growth/queries";
import { disconnectMarketplaceAction, setCampaignStatusAction } from "@/features/engine/growth/actions";
import { ApplyFundingButton, ConnectButton, NewCampaignButton } from "@/features/engine/growth/GrowthUI";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { formatCompact, formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Growth" };

const MK_COLOR: Record<string, string> = {
  amazon: "from-[#232f3e] to-[#ff9900]",
  flipkart: "from-[#2874f0] to-[#ffe500]",
  meesho: "from-[#570a57] to-[#f43397]",
  ondc: "from-[#0b3d91] to-[#22d3ee]",
  shopify: "from-[#5e8e3e] to-[#95bf47]",
  woo: "from-[#7f54b3] to-[#a46497]",
  instagram: "from-[#833ab4] via-[#fd1d1d] to-[#fcb045]",
  jiomart: "from-[#0078ad] to-[#d71f26]",
};
const CAMP_TONE = { active: "ok", draft: "muted", paused: "warn", completed: "brand", cancelled: "sale" } as const;
const FUND_TONE = { pending: "warn", approved: "ok", disbursed: "ok", rejected: "sale" } as const;

export default async function GrowthPage() {
  const { me } = await getEngine();
  const [markets, campaigns, options, apps] = await Promise.all([listMarketplaces(me.id), listCampaigns(me.id), listFundingOptions(), listFundingApps(me.id)]);
  const connected = markets.filter((m) => m.connected).length;
  const activeBudget = campaigns.filter((c) => c.status === "active").reduce((n, c) => n + Number(c.budget), 0);

  return (
    <>
      <PageHeader eyebrow="Grow" title="Sell more, everywhere" description="Put your catalogue on every marketplace, run ads without an agency, and get funding when you're ready to scale." />
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { icon: Store, label: "Marketplaces connected", v: `${connected} of ${markets.length}` },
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

      <Panel title="Marketplaces" description="One catalogue, every channel. Stock and orders stay in sync." className="mb-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {markets.map((m) => (
            <div key={m.id} className={cn("group relative overflow-hidden rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:shadow-card", m.connected ? "border-ok/30 bg-ok/5" : "border-line bg-white")}>
              <div className="flex items-start justify-between gap-2">
                <span className={cn("grid size-11 place-items-center rounded-2xl bg-gradient-to-br font-display text-lg font-extrabold text-white", MK_COLOR[m.code] ?? "from-ink to-night-3")}>{m.name.slice(0, 1)}</span>
                {m.connected ? (
                  <Badge tone="ok"><CheckCircle2 className="size-3" /> Connected</Badge>
                ) : (
                  <Badge tone="muted">Not connected</Badge>
                )}
              </div>
              <p className="mt-3 font-semibold">{m.name}</p>
              <p className="truncate text-[12px] text-muted">{m.connected ? (m.store_url ?? `Since ${formatDate(m.connected_at)}`) : "Reach millions of new buyers"}</p>
              <div className="mt-3 flex items-center gap-2">
                <ConnectButton m={m} />
                {m.connected ? (
                  <form action={disconnectMarketplaceAction}>
                    <input type="hidden" name="marketplace_id" value={m.id} />
                    <button className="text-[12px] font-semibold text-muted hover:text-sale">Disconnect</button>
                  </form>
                ) : null}
              </div>
            </div>
          ))}
        </div>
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

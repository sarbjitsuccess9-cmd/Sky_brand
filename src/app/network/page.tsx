import Link from "next/link";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { ArrowRight, GitFork, MapPin, ShoppingBag, Sparkles, Wallet } from "lucide-react";
import { requireRole } from "@/lib/session";
import { env } from "@/lib/env";
import { formatDate, formatINR } from "@/lib/format";
import { getMemberSummary, recentJoins, statesCovered, waitingDirects } from "@/features/mlm/queries";
import { loadPlan } from "@/features/mlm/plan";
import { PlanCard } from "@/features/mlm/components/PlanCard";
import { stateName } from "@/features/mlm/states";
import { CopyLink } from "@/features/partners/components/CopyLink";
import { Glass, GlassStat } from "@/features/mlm/components/ui";
import { StatesMap } from "@/features/mlm/components/StatesMap";
import { BecomeInfluencerBanner } from "@/features/influencers/components/BecomeInfluencerBanner";
import { MemberMediaHero } from "@/features/mlm/media/components/MemberMediaHero";
import { MarketCard } from "@/features/market/components/MarketCard";

export default async function NetworkHome() {
  const s = await requireRole("network", "/network");
  const [m, joins, states, plan, waiting] = await Promise.all([getMemberSummary(s.uid), recentJoins(s.uid, 6), statesCovered(s.uid), loadPlan(), waitingDirects(s.uid)]);
  if (!m) return null;
  const invite = `${env.appUrl}/signup?as=network&sponsor=${encodeURIComponent(m.code)}`;
  const legMax = Math.max(1, m.legs.leftTotal, m.legs.rightTotal);
  const covered = states.filter((x) => x.state).length;

  return (
    <div className="space-y-5">
      <AdSlot slot="panel_network" />
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#0d1b46] via-[#0a1230] to-[#060a14] p-6 sm:p-8">
        <div aria-hidden className="absolute -right-24 -top-24 size-80 rounded-full bg-glow/20 blur-[90px]" />
        <div className="relative grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em]">
              <Sparkles className="size-3.5 text-glow" /> Member · {m.code} {m.sponsor && <span className="text-white/50">· sponsor {m.sponsor.code}</span>}
            </p>
            <h1 className="mt-4 font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-5xl">
              Your network grows <span className="font-serif font-normal italic text-gradient">upward.</span>
            </h1>
            <p className="mt-3 max-w-lg text-[15px] text-white/65">
              Every seat above you is a person you helped start. Left and right pair up one-to-one — whatever matches lands in your wallet, the rest waits for its partner.
            </p>
          </div>
          <div className="rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">Wallet balance</p>
            <p className="mt-1 font-display text-5xl font-extrabold tracking-tight tabular-nums">{formatINR(m.wallet.balance)}</p>
            <p className="mt-1 text-[13px] text-white/55">
              Earned {formatINR(m.wallet.earned)} · withdrawn {formatINR(m.wallet.withdrawn)}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/network/wallet" className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-bold text-ink transition hover:bg-glow">
                <Wallet className="size-4" /> Withdraw
              </Link>
              <CopyLink url={invite} label="Copy my referral link" />
            </div>
          </div>
        </div>
      </section>
      <BecomeInfluencerBanner variant="panel" />

      <MarketCard panel="network" tone="dark" />

      <MemberMediaHero memberId={s.uid} />

      {waiting.length > 0 && (
        <Link href="/network/tree" className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300/40 bg-amber-300/10 p-4 text-[14px] font-semibold transition hover:bg-amber-300/15">
          <span>{waiting.length} {waiting.length === 1 ? "person is" : "people are"} waiting for a seat — drag {waiting.length === 1 ? "them" : "each"} into your network</span>
          <ArrowRight className="size-4" />
        </Link>
      )}
      <PlanCard plan={plan} m={m} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <GlassStat accent="glow" label="Left leg" value={formatINR(m.legs.leftTotal)} hint={`${m.team.left} people · carry ${formatINR(m.legs.leftCarry)}`} />
        <GlassStat accent="violet" label="Right leg" value={formatINR(m.legs.rightTotal)} hint={`${m.team.right} people · carry ${formatINR(m.legs.rightCarry)}`} />
        <GlassStat accent="brand" label="Matched 1:1" value={formatINR(m.legs.matched)} hint="Paid to your wallet" />
        <GlassStat accent="gold" label="Joined with your ID" value={String(m.team.direct)} hint={`${covered} state${covered === 1 ? "" : "s"} covered`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <Glass>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">How your legs pair up</h2>
            <Link href="/network/tree" className="flex items-center gap-1 text-[13px] font-semibold text-glow">
              <GitFork className="size-4" /> See the tree
            </Link>
          </div>
          <div className="mt-6 space-y-5">
            {[
              { label: "Left", total: m.legs.leftTotal, carry: m.legs.leftCarry, color: "from-cyan-400 to-glow" },
              { label: "Right", total: m.legs.rightTotal, carry: m.legs.rightCarry, color: "from-violet-400 to-[#a78bfa]" },
            ].map((l) => (
              <div key={l.label}>
                <div className="mb-1.5 flex justify-between text-[13px]">
                  <span className="font-semibold">{l.label} leg</span>
                  <span className="tabular-nums text-white/60">
                    {formatINR(l.total)} · waiting {formatINR(l.carry)}
                  </span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-white/10">
                  <div className={`h-full rounded-full bg-gradient-to-r ${l.color}`} style={{ width: `${Math.max(3, (l.total / legMax) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-5 rounded-2xl bg-white/5 p-4 text-[13px] leading-relaxed text-white/65">
            Example: left brings ₹800, right brings ₹900 → you get <b className="text-white">₹800</b> now and ₹100 waits on the right. The next ₹100 on the left
            matches it — <b className="text-white">₹100 more</b>. No limit on levels.
          </p>
        </Glass>
        <Glass>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Where your team is</h2>
            <Link href="/network/team" className="text-[13px] font-semibold text-glow">
              All states
            </Link>
          </div>
          <div className="mt-4">
            <StatesMap data={states} compact />
          </div>
        </Glass>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Glass>
          <h2 className="font-display text-xl font-bold">Newest in your network</h2>
          <ul className="mt-3 divide-y divide-white/10">
            {joins.length === 0 && <li className="py-6 text-center text-[14px] text-white/55">Nobody yet — share your referral link to fill your first seats.</li>}
            {joins.map((j) => (
              <li key={j.id} className="flex items-center gap-3 py-3">
                <span className={`grid size-10 place-items-center rounded-full text-[13px] font-bold ${j.side === "L" ? "bg-glow/20 text-glow" : "bg-[#a78bfa]/20 text-[#c4b5fd]"}`}>{j.name.slice(0, 1)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{j.name}</p>
                  <p className="flex items-center gap-1 text-[12px] text-white/50">
                    <MapPin className="size-3" /> {[j.city, stateName(j.state)].filter(Boolean).join(", ")} · level {j.depth}
                  </p>
                </div>
                <span className="text-right text-[12px] text-white/50">
                  {j.side === "L" ? "Left" : "Right"}
                  <br />
                  {formatDate(j.joinedAt)}
                </span>
              </li>
            ))}
          </ul>
        </Glass>
        <Glass className="flex flex-col justify-between bg-gradient-to-br from-brand/25 to-transparent">
          <div>
            <ShoppingBag className="size-8 text-glow" />
            <h2 className="mt-3 font-display text-2xl font-bold">Kits, combos & repurchase</h2>
            <p className="mt-2 text-[14px] text-white/65">Every MLM product shows exactly what it adds to your uplines&apos; legs and any direct bonus. Order for yourself or send it to someone.</p>
          </div>
          <Link href="/network/shop" className="mt-5 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-white px-6 text-[14px] font-bold text-ink transition hover:bg-glow">
            Open the network shop <ArrowRight className="size-4" />
          </Link>
        </Glass>
      </div>
    </div>
  );
}

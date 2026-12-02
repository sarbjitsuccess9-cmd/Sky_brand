import { redirect } from "next/navigation";
import { Crown, MapPin, Users } from "lucide-react";
import { requireRole } from "@/lib/session";
import { env } from "@/lib/env";
import { formatDate, formatINR, toNumber } from "@/lib/format";
import { Badge, Card, Img } from "@/components/ui/Bits";
import { getNetworkMember } from "@/features/accounts/network";
import { directReferralCount, directReferrals } from "@/features/partners/queries";
import { Checklist, StatTile } from "@/features/partners/components/PartnerShell";
import { CopyLink } from "@/features/partners/components/CopyLink";
import { ProfileForm } from "@/features/partners/components/ProfileForm";

export default async function NetworkHome() {
  const s = await requireRole("network", "/network");
  const m = await getNetworkMember(s.uid);
  if (!m) redirect("/login?as=network");
  const [team, directCount] = await Promise.all([directReferrals(m.user_id), directReferralCount(m.user_id)]);
  const left = toNumber(m.total_left_count);
  const right = toNumber(m.total_right_count);
  const total = Math.max(toNumber(m.total_team_count), left + right);
  const leftPct = left + right ? Math.round((left / (left + right)) * 100) : 50;
  const invite = `${env.appUrl}/signup?as=network&sponsor=${encodeURIComponent(m.user_id)}`;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8">
        <Img src="/media/hero/hero-globe.jpg" alt="" className="absolute inset-0 size-full animate-pan opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-r from-night via-night/80 to-transparent" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="glass">Member ID · {m.user_id}</Badge>
              <Badge tone="gold">
                <Crown className="size-3" /> {m.rank_name || "Starter rank"}
              </Badge>
              {m.is_kyc_verified ? <Badge tone="ok">KYC verified</Badge> : <Badge tone="warn">KYC pending</Badge>}
            </div>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
              Hello, {m.name.split(" ")[0]}. <span className="font-serif font-normal italic text-gradient">Your network is growing.</span>
            </h1>
            <p className="mt-2 max-w-xl text-[14.5px] text-white/65">Share your invite link. Everyone who joins with it lands in your team, and your sponsor ID travels with them.</p>
          </div>
          <CopyLink url={invite} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile tone="brand" label="Total earnings" value={formatINR(m.total_earnings)} hint={m.achievement_date ? `Rank since ${formatDate(m.achievement_date)}` : undefined} />
        <StatTile label="Available balance" value={formatINR(m.available_balance)} hint="Ready for payout" />
        <StatTile label="Withdrawn" value={formatINR(m.withdrawn_amount)} />
        <StatTile tone="dark" label="Team size" value={String(total)} hint={`${directCount} joined with your ID`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Team balance</h2>
            <span className="text-[12px] font-semibold text-muted">Level {m.mlm_level}</span>
          </div>
          <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-mist">
            <div className="bg-gradient-to-r from-brand to-glow transition-all" style={{ width: `${leftPct}%` }} />
            <div className="flex-1 bg-night/80" />
          </div>
          <div className="mt-3 flex justify-between text-[13px]">
            <span>
              <b className="font-display text-lg">{left}</b> <span className="text-muted">on the left</span>
            </span>
            <span>
              <span className="text-muted">on the right</span> <b className="font-display text-lg">{right}</b>
            </span>
          </div>
          <h3 className="mt-7 text-[13px] font-bold uppercase tracking-[0.12em] text-muted">Joined with your ID</h3>
          {team.length ? (
            <ul className="mt-3 divide-y divide-line">
              {team.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-3">
                  <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-brand to-night-3 text-[13px] font-bold text-white">{r.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{r.name}</span>
                    <span className="flex items-center gap-1 text-[12px] text-muted">
                      {r.user_id} {r.city && (<><MapPin className="size-3" /> {r.city}</>)}
                    </span>
                  </span>
                  <span className="text-right text-[12px] text-muted">
                    {formatDate(r.registration_date)}
                    <span className="block capitalize">{r.position_id ?? ""}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 flex items-center gap-3 rounded-2xl bg-mist p-4 text-[14px] text-muted">
              <Users className="size-5 text-brand" /> No one has joined with your ID yet — your invite link is the first step.
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold">KYC & payouts</h2>
            <p className="mt-1 text-[13px] text-muted">Payouts need all four. Upload documents with the network team.</p>
            <div className="mt-4">
              <Checklist
                items={[
                  { label: "PAN card", done: Boolean(m.pan_number) },
                  { label: "Aadhaar", done: Boolean(m.aadhaar_number) },
                  { label: "Bank account or UPI", done: Boolean(m.bank_account_number || m.upi_id) },
                  { label: "KYC verified by Sky", done: Boolean(m.is_kyc_verified), hint: m.is_kyc_verified ? undefined : "Usually within 2 working days of upload" },
                ]}
              />
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold">Your details</h2>
            <p className="mb-4 mt-1 text-[13px] text-muted">
              Sponsor: {m.sponsor_id || "—"} · Joined {formatDate(m.registration_date)}
            </p>
            <ProfileForm
              kind="network"
              fields={[
                { name: "mobile", label: "Mobile", value: m.mobile, type: "tel" },
                { name: "upi_id", label: "UPI for payouts", value: m.upi_id, placeholder: "name@bank" },
                { name: "city", label: "City", value: m.city },
                { name: "state", label: "State", value: m.state },
                { name: "pincode", label: "Pincode", value: m.pincode },
              ]}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { stateName } from "@/features/mlm/states";
import { getMemberProfile, listMyRequests, referralLink } from "@/features/mlm/profile/queries";
import { listDevices } from "@/features/mlm/profile/sessions";
import { ProfileHub, KycPill } from "@/features/mlm/profile/components/ProfileHub";

export const metadata = { title: "Profile, ID card & security" };

// Docs: docs/modules/mlm-member.md
export default async function NetworkProfile({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const s = await requireRole("network", "/network/profile");
  const [p, devices, requests, sp] = await Promise.all([getMemberProfile(s.uid), listDevices(s.uid), listMyRequests(s.uid), searchParams]);
  if (!p) redirect("/login?as=network");
  const card = {
    name: p.displayName,
    memberId: p.code,
    rank: p.rank,
    joined: formatDate(p.joinedAt),
    sponsor: p.sponsor ? `${p.sponsor.name} (${p.sponsor.code})` : "",
    state: p.address.state ? stateName(p.address.state) : "",
    referralUrl: referralLink(p.code),
    site: env.appUrl.replace(/^https?:\/\//, ""),
    avatarUrl: p.avatar,
    bannerUrl: p.banner,
    signatureUrl: p.signature,
    joinedIso: p.joinedAt.slice(0, 10),
    dob: p.dob,
    phone: p.mobile,
    email: p.email ?? "",
  };
  return (
    <>
      <section className="relative mb-5 overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#0d1b46] via-[#0a1230] to-[#060a14]">
        <div className="h-32 w-full sm:h-44">
          {p.banner ? <img src={p.banner} alt="" className="size-full object-cover" /> : <div className="size-full bg-gradient-to-r from-brand/60 via-glow/30 to-violet/40" />}
          <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-transparent to-[#060a14]/70 sm:h-44" />
        </div>
        <div className="relative flex flex-wrap items-end gap-4 px-5 pb-5 sm:px-8">
          <span className="-mt-12 grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-[#0a1230] bg-gradient-to-br from-brand to-glow font-display text-4xl font-extrabold sm:-mt-14 sm:size-28">
            {p.avatar ? <img src={p.avatar} alt="" className="size-full object-cover" /> : p.displayName.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 pt-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-glow">Member {p.code}</p>
            <h1 className="truncate font-display text-2xl font-extrabold tracking-[-0.03em] sm:text-4xl">{p.displayName}</h1>
            <p className="truncate text-[14px] text-white/60">{p.headline || `${p.rank} · joined ${formatDate(p.joinedAt)}${p.sponsor ? ` · sponsor ${p.sponsor.code}` : ""}`}</p>
          </div>
          <KycPill verified={p.kyc.verified} />
        </div>
      </section>
      <ProfileHub p={p} devices={devices} card={card} requests={requests} initialTab={sp.tab ?? "profile"} />
    </>
  );
}

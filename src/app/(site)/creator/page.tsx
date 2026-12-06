import Link from "next/link";
import { ArrowRight, IndianRupee, Inbox, Sparkles, Wallet } from "lucide-react";
import { Avatar, EmptyState } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { requireRole } from "@/lib/session";
import { CREATOR_ROLES, STATUS, type EngagementStatus } from "@/features/influencers/config";
import { creatorEngagements, creatorLedger, myCreator } from "@/features/influencers/queries";
import { StatusPill } from "@/features/influencers/components/Bits";
import { deliverablesText } from "@/features/influencers/components/Detail";

export default async function CreatorHome() {
  const s = await requireRole(CREATOR_ROLES, "/creator");
  const c = (await myCreator(s.role, s.uid))!;
  const [list, ledger] = await Promise.all([creatorEngagements(c.id), creatorLedger(c.id)]);
  const groups: [string, string[]][] = [
    ["Needs your reply", ["invited", "revision"]],
    ["Waiting on the brand", ["quoted", "in_review"]],
    ["In progress", ["accepted", "approved"]],
    ["Done", ["completed", "declined", "cancelled"]],
  ];
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [Wallet, "Waiting for approval", ledger.pending, "text-warn"],
          [IndianRupee, "Ready to be paid", ledger.approved, "text-brand"],
          [Sparkles, "Paid so far", ledger.paid, "text-ok"],
        ].map(([Icon, label, v, tone]) => {
          const I = Icon as typeof Wallet;
          return (
            <div key={label as string} className="rounded-2xl border border-line bg-white p-4">
              <I className={`size-5 ${tone}`} />
              <p className="mt-2 font-display text-[24px] font-extrabold tabular-nums">{formatINR(v)}</p>
              <p className="text-[12.5px] text-muted">{label as string}</p>
            </div>
          );
        })}
        <Link href="/creator/earnings" className="flex items-center justify-between rounded-2xl bg-ink p-4 text-white transition hover:bg-night-3"><span className="text-[14px] font-semibold">Earnings & payouts</span><ArrowRight className="size-5" /></Link>
      </div>

      {c.status !== "approved" ? (
        <EmptyState icon={<Inbox className="size-6" />} title="Briefs will land here" body="Once you're approved, brands can send you campaigns. Quote your price, upload your video and get paid." />
      ) : list.length === 0 ? (
        <EmptyState icon={<Inbox className="size-6" />} title="No briefs yet" body="Make sure your rate card and sample links are polished — brands find you in the directory." action={<Link href="/creator/profile" className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white">Polish my profile</Link>} />
      ) : (
        groups.map(([title, sts]) => {
          const rows = list.filter((e) => sts.includes(e.status));
          if (!rows.length) return null;
          return (
            <section key={title}>
              <h2 className="mb-3 font-display text-[18px] font-bold">{title} <span className="text-muted">({rows.length})</span></h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {rows.map((e) => (
                  <li key={e.id}>
                    <Link href={`/creator/campaigns/${e.id}`} className="group flex h-full flex-col gap-2 rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3"><Avatar name={e.brand_name} size={40} /><div className="min-w-0"><p className="truncate font-display text-[16px] font-bold">{e.title}</p><p className="text-[12.5px] text-muted">{e.brand_name}</p></div></div>
                        <StatusPill status={e.status} />
                      </div>
                      <p className="text-[13px] text-ink/80">{deliverablesText(e.deliverables)}</p>
                      <p className="mt-auto flex items-center justify-between text-[12.5px] text-muted">
                        <span>{e.agreed_amount != null ? formatINR(e.agreed_amount) : e.offer_amount ? `Offer ${formatINR(e.offer_amount)}` : "Performance pay"}{e.deadline ? ` · by ${formatDate(e.deadline)}` : ""}</span>
                        <span className="font-semibold text-brand">{STATUS[e.status as EngagementStatus].creator.split(" — ")[0]}</span>
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, Clock, ExternalLink, XCircle } from "lucide-react";
import { getSession } from "@/lib/session";
import { CREATOR_ROLES } from "@/features/influencers/config";
import { creatorEngagements, myCreator } from "@/features/influencers/queries";
import { CreatorNav } from "@/features/influencers/components/CreatorNav";

export const metadata: Metadata = { title: "Creator dashboard", robots: { index: false } };

// Creator area. Works for any account type except staff; sends people without a profile to the application.
export default async function CreatorLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect("/login?next=/creator");
  if (!CREATOR_ROLES.includes(s.role as never)) redirect("/admin/influencers");
  const c = await myCreator(s.role, s.uid);
  if (!c) redirect("/influencers/apply");
  const inbox = c.status === "approved" ? (await creatorEngagements(c.id)).filter((e) => e.status === "invited" || e.status === "revision").length : 0;
  return (
    <div className="wrap pb-24 pt-6 sm:pt-10">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-brand">Creator dashboard</p>
          <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">Hi {c.display_name.split(" ")[0]}</h1>
        </div>
        {c.status === "approved" && <Link href={`/influencers/${c.slug}`} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink">View my public profile <ExternalLink className="size-3.5" /></Link>}
      </header>
      {c.status !== "approved" && (
        <div className={`mb-6 flex gap-3 rounded-2xl p-4 text-[14px] ${c.status === "pending" ? "bg-warn/10 text-ink" : "bg-sale/8 text-ink ring-1 ring-sale/20"}`}>
          {c.status === "pending" ? <Clock className="mt-0.5 size-5 shrink-0 text-warn" /> : <XCircle className="mt-0.5 size-5 shrink-0 text-sale" />}
          <div>
            <p className="font-display text-[16px] font-bold">{c.status === "pending" ? "Your application is being reviewed" : c.status === "rejected" ? "Your application wasn't approved this time" : "Your creator profile is paused"}</p>
            <p className="mt-0.5 text-muted">{c.status === "pending" ? "We usually reply within two working days. You can polish your profile and rate card while you wait." : "You can update your profile below and write to us from Support."}</p>
            {c.admin_note && <p className="mt-2 rounded-xl bg-white/70 px-3 py-2"><b>Note from Sky:</b> {c.admin_note}</p>}
          </div>
        </div>
      )}
      {c.status === "approved" && c.is_verified && <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-[12px] font-semibold text-brand"><BadgeCheck className="size-4" /> Verified by Sky</p>}
      <CreatorNav badge={inbox} />
      {children}
    </div>
  );
}

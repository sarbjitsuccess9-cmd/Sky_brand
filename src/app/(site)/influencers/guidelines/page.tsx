import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, BadgeCheck, Ban, FileCheck2, Music, Scale } from "lucide-react";
import { DISCLOSURE } from "@/features/influencers/config";

export const metadata: Metadata = { title: "Creator content guidelines", description: "How paid creator content must look on Sky Brand: disclosure, honest claims, music and revisions." };

const RULES = [
  { icon: BadgeCheck, t: "Always disclose", d: DISCLOSURE + " On Instagram use the Paid partnership label as well." },
  { icon: Scale, t: "Honest claims only", d: "No made-up reviews, 'guaranteed' results, or health, income and investment claims the brand hasn't approved. Finance creators: education only, no stock tips, no returns promised." },
  { icon: Music, t: "Licensed music and footage", d: "Use only music, fonts and clips you have the rights to. Commercial use of trending audio is often not allowed on brand posts — use the platform's commercial library." },
  { icon: FileCheck2, t: "Follow the brief", d: "Hit the deliverables, the date and the usage rights agreed in the brief. Brands may ask for up to two rounds of changes; after that, approve or raise a dispute." },
  { icon: Ban, t: "What gets a creator removed", d: "Fake followers or engagement, undisclosed paid posts, content about minors without guardian consent, hate speech, or taking a brand off-platform to dodge Sky's fee." },
  { icon: AlertTriangle, t: "Payouts and disputes", d: "The brand pays into Sky's hold first. After the brand approves your video, Sky's team releases the payout to your UPI or bank. If you disagree, either side can raise a dispute and the influencer manager decides." },
];

export default function Guidelines() {
  return (
    <div className="wrap max-w-4xl pb-24 pt-10">
      <p className="eyebrow text-brand">Creators</p>
      <h1 className="mt-2 font-display text-[36px] font-extrabold leading-tight tracking-tight sm:text-5xl">Content guidelines</h1>
      <p className="mt-3 max-w-2xl text-[16px] text-muted">Short, plain rules that keep creators, brands and viewers safe. They follow the ASCI influencer-advertising guidelines and consumer-protection rules in India.</p>
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {RULES.map(({ icon: Icon, t, d }) => (
          <section key={t} className="rounded-2xl border border-line bg-white p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5" /></span>
            <h2 className="mt-3 font-display text-[17px] font-bold">{t}</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-muted">{d}</p>
          </section>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/influencers/apply" className="inline-flex h-12 items-center rounded-full bg-brand px-6 text-[15px] font-semibold text-white">Apply as a creator</Link>
        <Link href="/influencers" className="inline-flex h-12 items-center rounded-full border border-line px-6 text-[15px] font-semibold">Back to creators</Link>
      </div>
    </div>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;

import type { Metadata } from "next";
import { TrackLinkForm } from "@/features/opportunities/components/TrackLinkForm";

export const metadata: Metadata = { title: "Follow your application", robots: { index: false } };

export default function TrackPage() {
  return (
    <div className="wrap max-w-xl py-14 pb-24">
      <p className="eyebrow text-brand">Opportunities</p>
      <h1 className="mt-1 font-display text-[32px] font-extrabold tracking-[-0.035em]">Follow your application</h1>
      <p className="mt-2 text-[14.5px] text-muted">Applied without an account? Enter the e-mail you used and we will send you a fresh private link. Signed-in members can open <a href="/opportunities/mine" className="font-semibold text-brand">My applications</a>.</p>
      <TrackLinkForm />
    </div>
  );
}

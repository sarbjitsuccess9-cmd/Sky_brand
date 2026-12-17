import type { Metadata } from "next";
import Link from "next/link";
import { CandidateView } from "@/features/opportunities/components/CandidateView";
import { sha256 } from "@/features/opportunities/core";
import { applicationsForGuest, markCandidateRead } from "@/features/opportunities/queries";

export const metadata: Metadata = { title: "Your applications", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic"; // private link

export default async function GuestTrack({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  const apps = /^[A-Za-z0-9_-]{20,64}$/.test(token) ? await applicationsForGuest(sha256(token)) : [];
  if (!apps.length) {
    return (
      <div className="wrap max-w-xl py-16 text-center">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">This link is no longer valid</h1>
        <p className="mt-2 text-muted">It may have been replaced by a newer one. Enter your e-mail and we will send a fresh private link.</p>
        <Link href="/opportunities/track" className="mt-5 inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white">Get a new link</Link>
      </div>
    );
  }
  await markCandidateRead(apps.filter((a) => a.unread).map((a) => a.id));
  return (
    <div className="wrap max-w-3xl py-10 pb-24">
      <p className="eyebrow text-brand">Opportunities</p>
      <h1 className="mt-1 font-display text-[32px] font-extrabold tracking-[-0.035em] sm:text-4xl">Your applications</h1>
      <p className="mt-2 text-[14.5px] text-muted">This page is private to you. Do not share the link. <Link href="/login?next=%2Fopportunities%2Fmine" className="font-semibold text-brand">Sign in</Link> to keep everything under your account.</p>
      <div className="mt-7"><CandidateView apps={apps} token={token} /></div>
    </div>
  );
}

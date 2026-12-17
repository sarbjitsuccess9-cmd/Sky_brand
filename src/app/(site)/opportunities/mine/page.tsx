import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { CandidateView } from "@/features/opportunities/components/CandidateView";
import { applicationsForMember, markCandidateRead } from "@/features/opportunities/queries";

export const metadata: Metadata = { title: "My applications", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic"; // personal page

export default async function MyApplications() {
  const s = await getSession();
  if (!s) redirect("/login?next=%2Fopportunities%2Fmine");
  if (s.role === "admin") redirect("/admin/hiring");
  const apps = await applicationsForMember(s.role, s.uid);
  await markCandidateRead(apps.filter((a) => a.unread).map((a) => a.id));
  return (
    <div className="wrap max-w-3xl py-10 pb-24">
      <p className="eyebrow text-brand">Opportunities</p>
      <h1 className="mt-1 font-display text-[32px] font-extrabold tracking-[-0.035em] sm:text-4xl">My applications</h1>
      <p className="mt-2 text-[14.5px] text-muted">Every role you applied for, where it stands and what is next. <Link href="/opportunities" className="font-semibold text-brand">Browse more roles</Link></p>
      <div className="mt-7"><CandidateView apps={apps} /></div>
    </div>
  );
}

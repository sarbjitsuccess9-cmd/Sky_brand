import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { CREATOR_ROLES } from "@/features/influencers/config";
import { myCreator } from "@/features/influencers/queries";
import { ApplyForm } from "@/features/influencers/components/ApplyForm";

export const metadata: Metadata = { title: "Become an influencer", description: "Apply to join Sky's creator network. Share your channels, set your prices and start getting briefs from brands." };

export default async function ApplyPage() {
  const s = await getSession();
  if (s && !CREATOR_ROLES.includes(s.role as never)) {
    return <div className="wrap py-20 text-center"><h1 className="font-display text-3xl font-bold">Staff accounts can&apos;t apply</h1><p className="mt-2 text-muted">Sign in with your personal account to join the creator network.</p></div>;
  }
  if (s && (await myCreator(s.role, s.uid))) redirect("/creator");
  return (
    <div className="wrap max-w-3xl pb-10 pt-8 sm:pt-12">
      <p className="eyebrow text-brand">Sky creators</p>
      <h1 className="mt-2 font-display text-[34px] font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Become an <span className="font-serif font-normal italic text-brand">influencer</span></h1>
      <p className="mb-8 mt-3 max-w-xl text-[15.5px] text-muted">Tell us who you are and what you charge. Once approved, brands can send you campaigns and you get paid for every approved video.</p>
      <ApplyForm account={s ? { name: s.name, email: s.email } : null} />
    </div>
  );
}

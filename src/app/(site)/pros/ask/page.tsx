import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { flag } from "@/features/admin/flags";
import { getSession } from "@/lib/session";
import { query } from "@/lib/db";
import { AskForm } from "@/features/pros/components/PublicForms";

export const metadata: Metadata = { title: "Ask Sky to find a professional" };

export default async function AskAnyPro() {
  if (!(await flag("pro_network", true))) notFound();
  const [s, cats] = await Promise.all([getSession(), query<{ cat_key: string; label: string }>("SELECT cat_key, label FROM sky_enquiry_categories WHERE is_active = 1 ORDER BY sort_order")]);
  return (
    <div className="wrap max-w-2xl py-8 sm:py-12">
      <p className="eyebrow text-brand">Sky partner network</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em]">Tell us what you need</h1>
      <p className="mt-2 text-[15px] text-muted">We offer it to verified professionals who fit. The first to pick it up opens a recorded chat with you.</p>
      <div className="mt-6 rounded-3xl border border-line bg-white p-5 sm:p-7"><AskForm cats={cats} signedIn={Boolean(s && s.role !== "admin" && s.role !== "pro")} /></div>
    </div>
  );
}

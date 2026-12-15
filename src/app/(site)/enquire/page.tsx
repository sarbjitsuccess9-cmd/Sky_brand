import type { Metadata } from "next";
import { flag } from "@/features/admin/flags";
import { activeCategories } from "@/features/enquiries/queries";
import { EnquiryForm } from "@/features/enquiries/components/EnquiryForm";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Find a professional", description: "Tell us what you need — a CA, lawyer or documentation expert near you picks it up and messages you. Your phone and e-mail stay private.", robots: { index: false } };

export default async function EnquirePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [cats, on, s] = await Promise.all([activeCategories(), flag("enquiry_engine", true), getSession()]);
  const ref = sp.ref && /^[a-z]+:[a-z0-9_-]+$/i.test(sp.ref) ? sp.ref : undefined;
  return (
    <div className="wrap py-10 sm:py-14">
      <div className="mx-auto max-w-2xl">
        <p className="eyebrow text-brand">Find a professional</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Tell us what you need. Someone good will pick it up.</h1>
        <p className="mt-2 text-[15px] text-muted">Write it once. Verified CAs, lawyers and documentation experts see only your first name and the request, and the one who picks it up talks to you in a recorded chat — no calls from strangers.</p>
        <div className="mt-8 rounded-3xl border border-line bg-white p-5 sm:p-7">
          {on ? <EnquiryForm categories={cats} category={sp.category} refKey={ref} name={s && s.role !== "admin" ? s.name : undefined} email={s && s.role !== "admin" ? s.email : undefined} /> : <p className="text-[14px] text-muted">Requests are paused for a moment. Please come back soon, or talk to our team from the Help centre.</p>}
        </div>
      </div>
    </div>
  );
}

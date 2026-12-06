import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Award } from "lucide-react";
import { Mark } from "@/components/layout/Logo";
import { one } from "@/lib/db";
import { PrintButton } from "@/features/webinars/components/DetailBits";
import { dateLong } from "@/features/webinars/time";
import { utc } from "@/features/webinars/types";

export const metadata: Metadata = { title: "Certificate of attendance", robots: { index: false } };

export default async function CertificatePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ slug }, { t }] = await Promise.all([params, searchParams]);
  if (!t || !/^[a-f0-9]{32}$/.test(t)) notFound();
  const r = await one<{ name: string; title: string; host_name: string; starts_at: string; certificate_no: string | null }>(
    `SELECT r.name, w.title, w.host_name, w.starts_at, r.certificate_no FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id
     WHERE r.token = ? AND w.slug = ? AND r.attended = 1 AND w.certificate = 1`,
    [t, slug],
  );
  if (!r) notFound();
  return (
    <div className="wrap py-8">
      <div className="mx-auto max-w-3xl rounded-3xl border-[6px] border-double border-brand/40 bg-white p-8 text-center shadow-card sm:p-14">
        <Mark className="mx-auto size-12" />
        <p className="eyebrow mt-4 text-brand">Sky Brand · certificate of attendance</p>
        <Award className="mx-auto mt-6 size-10 text-gold" />
        <p className="mt-4 text-[14px] text-muted">This certifies that</p>
        <p className="mt-2 font-serif text-4xl italic text-ink sm:text-5xl">{r.name}</p>
        <p className="mt-5 text-[14px] text-muted">attended</p>
        <h1 className="mx-auto mt-2 max-w-xl font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{r.title}</h1>
        <p className="mt-3 text-[14px] text-muted">hosted by {r.host_name} on {dateLong(utc(r.starts_at))}</p>
        {r.certificate_no && <p className="mt-8 font-mono text-[11px] uppercase tracking-widest text-faint">No. {r.certificate_no}</p>}
      </div>
      <div className="mt-6 text-center"><PrintButton /></div>
    </div>
  );
}

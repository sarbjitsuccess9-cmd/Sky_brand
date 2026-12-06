import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Award, BadgeCheck, ShieldCheck } from "lucide-react";
import { formatDate } from "@/lib/format";
import { getCertificate } from "@/features/learn/queries";
import { PrintButton } from "@/features/learn/components/PrintButton";

type Props = { params: Promise<{ code: string }> };

export const metadata: Metadata = { title: "Certificate · Sky Academy", robots: { index: false } };

/** Public certificate + verification page. Anyone with the code can check it is real; the owner can print it. */
export default async function VerifyPage({ params }: Props) {
  const code = (await params).code.toUpperCase();
  const cert = await getCertificate(code);
  if (!cert) notFound();
  return (
    <div className="wrap pb-16 pt-6">
      <style>{`@media print { header, footer, nav, [data-site-chrome] { display: none !important; } body { background: #fff !important; } .cert { box-shadow: none !important; } }`}</style>
      <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-ok/10 px-4 py-2 text-[14px] font-semibold text-ok print:hidden" data-testid="verified">
        <ShieldCheck className="size-4" /> Verified — this certificate was issued by Sky Brand Academy.
      </p>
      <div className="cert relative mx-auto max-w-4xl overflow-hidden rounded-3xl border-[10px] border-double border-brand/30 bg-white p-8 text-center shadow-lift sm:p-14">
        <div className="absolute -left-20 -top-20 size-64 rounded-full bg-brand/10 blur-3xl" />
        <div className="absolute -bottom-24 -right-16 size-72 rounded-full bg-glow/15 blur-3xl" />
        <div className="relative">
          <Award className="mx-auto size-12 text-gold" />
          <p className="eyebrow mt-3 text-brand">Sky Brand · Degrees &amp; Courses</p>
          <h1 className="mt-4 font-display text-[34px] font-extrabold tracking-[-0.03em] sm:text-5xl">Certificate of {cert.kind === "degree" ? "Degree" : "Completion"}</h1>
          <p className="mt-6 text-[15px] text-muted">This is to certify that</p>
          <p className="mt-2 font-serif text-[40px] italic leading-tight text-ink sm:text-6xl" data-testid="holder">{cert.holder_name}</p>
          <p className="mt-6 text-[15px] text-muted">has successfully completed</p>
          <p className="mx-auto mt-2 max-w-2xl font-display text-2xl font-bold leading-snug sm:text-3xl">{cert.title}</p>
          <p className="mt-2 text-[14px] text-muted">{cert.hours} {cert.hours === 1 ? "hour" : "hours"} of guided learning{cert.instructor ? ` · taught by ${cert.instructor}` : ""}</p>
          <div className="mx-auto mt-10 flex max-w-xl flex-wrap items-end justify-between gap-6 border-t border-line pt-6 text-left text-[13px]">
            <div><p className="text-faint">Issued on</p><p className="font-semibold">{formatDate(cert.issued_at)}</p></div>
            <div><p className="text-faint">Certificate ID</p><p className="font-mono font-semibold tracking-wider" data-testid="code">{cert.code}</p></div>
            <div className="flex items-center gap-1.5 font-semibold text-brand"><BadgeCheck className="size-5" /> skybrand.in/learn/verify/{cert.code}</div>
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 print:hidden">
        <PrintButton />
        <Link href={`/learn/${cert.slug}`} className="inline-flex h-11 items-center rounded-full border border-line px-5 text-sm font-semibold hover:border-ink">See the course</Link>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { getSession } from "@/lib/session";
import { proposeWebinarAction } from "@/features/webinars/actions";
import { hostProfile, myProposals } from "@/features/webinars/queries";
import { WebinarForm } from "@/features/webinars/components/WebinarForm";
import { dateLong } from "@/features/webinars/time";
import { utc } from "@/features/webinars/types";

export const metadata: Metadata = { title: "Host a webinar", description: "Experts, entrepreneurs and partners can propose a webinar, workshop or meetup. We review it, list it and handle registrations and reminders." };
export const dynamic = "force-dynamic";
const TONE = { pending: "warn", published: "ok", rejected: "sale", cancelled: "muted", draft: "muted" } as const;

export default async function HostPage() {
  const s = await getSession();
  const member = s && s.role !== "admin" ? s : null;
  const [mine, host] = member ? await Promise.all([myProposals(member), hostProfile(member)]) : [[], null];
  return (
    <div className="wrap max-w-3xl space-y-6 py-8 pb-24">
      <div>
        <p className="eyebrow text-brand">Webinars</p>
        <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">Host a webinar</h1>
        <p className="mt-2 text-[15px] text-muted">Tell us what you'd teach and when. Our team reviews every proposal (usually within 2 working days) and lists approved events for members in every state and country.</p>
      </div>
      {!member ? (
        <div className="rounded-3xl bg-brand-50 p-6">
          <p className="font-semibold">Log in with your member account to propose a webinar.</p>
          <div className="mt-4 flex gap-3"><ButtonLink href="/login?next=/webinars/host">Log in</ButtonLink><ButtonLink href="/signup" variant="outline">Create account</ButtonLink></div>
        </div>
      ) : (
        <>
          {host && <p className="rounded-2xl bg-mist p-4 text-[14px]">You'll be listed as host: <strong>{host.name}</strong>{host.title ? `, ${host.title}` : ""} ({host.type === "expert" ? "Sky expert" : host.type === "entrepreneur" ? "entrepreneur" : "partner"}).</p>}
          {mine.length > 0 && (
            <div className="rounded-2xl border border-line bg-white p-4">
              <p className="mb-2 text-[13px] font-semibold">Your proposals</p>
              <ul className="divide-y divide-line text-[14px]">
                {mine.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">{p.status === "published" ? <Link href={`/webinars/${p.slug}`} className="font-semibold hover:text-brand">{p.title}</Link> : <span className="font-semibold">{p.title}</span>}<p className="text-[12px] text-muted">{dateLong(utc(p.starts_at))}{p.review_note ? ` · ${p.review_note}` : ""}</p></div>
                    <Badge tone={TONE[p.status as keyof typeof TONE] ?? "muted"}>{p.status === "pending" ? "In review" : p.status}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <WebinarForm action={proposeWebinarAction} submitLabel="Send for review" onDoneHref="/webinars/host" />
        </>
      )}
    </div>
  );
}

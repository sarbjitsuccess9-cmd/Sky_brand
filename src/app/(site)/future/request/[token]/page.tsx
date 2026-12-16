import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { formatINR } from "@/lib/format";
import { buildMetadata } from "@/features/seo/metadata";
import { getPlanPrices, getRequestByToken } from "@/features/ventures/queries";
import { HonestNote } from "@/features/ventures/components/Cards";

export const metadata = buildMetadata({ title: "Your request", description: "Status of your request for details and pricing.", path: "/future", noindex: true });

export default async function RequestStatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await getRequestByToken(token);
  if (!r) notFound();
  const priced = r.status === "approved" ? await Promise.all(r.ventures.map(async (v) => ({ v, plans: await getPlanPrices(v.id) }))) : [];
  const Icon = r.status === "approved" ? CheckCircle2 : r.status === "declined" ? XCircle : Clock;
  return (
    <div className="wrap py-10 sm:py-14">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <p className="eyebrow text-brand">Request {r.code}</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">{r.status === "approved" ? "Approved - here are your plan prices." : r.status === "declined" ? "We could not take this one forward." : "Our team is looking at your request."}</h1>
        </div>
        <div className="flex items-start gap-3 rounded-3xl border border-line bg-white p-5">
          <Icon className={`mt-0.5 size-6 shrink-0 ${r.status === "approved" ? "text-ok" : r.status === "declined" ? "text-sale" : "text-warn"}`} />
          <div className="text-[14.5px]">
            <p className="font-semibold">{r.ventures.map((v) => v.name).join(", ")}</p>
            <p className="mt-1 text-muted">{r.status === "pending" ? "A specialist reviews every request. Keep this page bookmarked - prices appear here as soon as the team approves." : r.status === "declined" ? r.decline_reason || "Please get in touch if you would like to talk it through." : "These are indicative planning bands. The final cost depends on a site and needs study, which your specialist will do with you."}</p>
          </div>
        </div>
        {priced.map(({ v, plans }) => (
          <section key={v.id} className="rounded-3xl border border-line bg-white p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold tracking-tight"><Link href={`/future/${v.slug}`} className="hover:text-brand">{v.name}</Link></h2>
            <ul className="mt-3 divide-y divide-line">
              {plans.map((p) => (
                <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <span><b>{p.name}</b><span className="block text-[13px] text-muted">{p.best_for}</span></span>
                  <span className="font-display text-lg font-bold">{formatINR(p.price_min)} – {formatINR(p.price_max)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <HonestNote />
        <p className="text-[13px] text-muted">Prices also show on each idea&apos;s page in this browser (or when you are signed in). <Link href="/future" className="font-semibold text-brand">Back to future ventures</Link></p>
      </div>
    </div>
  );
}

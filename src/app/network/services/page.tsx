import { Briefcase } from "lucide-react";
import { requireRole } from "@/lib/session";
import { one } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { listServices, myRequests } from "@/features/mlm/catalogQueries";
import { PayRequest, ServiceRequest } from "@/features/mlm/components/CatalogForms";
import { Glass, PageTitle } from "@/features/mlm/components/ui";
import { CallbackButton } from "@/features/support/components/SupportActions";

export const metadata = { title: "Services" };

export default async function NetworkServices() {
  const s = await requireRole("network", "/network/services");
  const [services, mine, m] = await Promise.all([listServices(), myRequests(s.uid, "service"), one<{ mobile: string }>("SELECT mobile FROM m_vendor_list WHERE id = ?", [s.uid])]);
  return (
    <>
      <PageTitle eyebrow="Services" title="Work with our team —" accent="we do it for you.">
        <CallbackButton topic="mlm" label="Talk to us" variant="outline" className="text-ink" />
      </PageTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {services.map((sv) => (
          <article key={sv.id} className="flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] transition hover:-translate-y-1 hover:border-glow/40">
            <div className="relative aspect-[16/9] bg-white/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sv.image} alt="" loading="lazy" className="size-full object-cover" />
              <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold backdrop-blur">{sv.category}</span>
            </div>
            <div className="flex flex-1 flex-col p-4">
              <h3 className="font-display text-lg font-bold">{sv.name}</h3>
              <p className="mt-1 text-[13px] text-white/60">{sv.tagline}</p>
              <p className="mt-3 font-display text-xl font-bold">{sv.price ? formatINR(sv.price) : "On request"} <span className="text-[12px] font-normal text-white/45">{sv.unit}</span></p>
              <div className="mt-auto pt-4"><ServiceRequest id={sv.id} name={sv.name} price={sv.price} phone={m?.mobile ?? ""} /></div>
            </div>
          </article>
        ))}
      </div>
      <Glass className="mt-6">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Briefcase className="size-5 text-glow" /> My service requests</h2>
        <ul className="mt-3 divide-y divide-white/10">
          {mine.length === 0 && <li className="py-6 text-center text-[14px] text-white/50">Nothing yet.</li>}
          {mine.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">{r.title}</p>
                <p className="text-[12.5px] text-white/50">{formatDate(r.created_at)} · {r.status.replace("_", " ")}{r.note ? ` · ${r.note}` : ""}</p>
              </div>
              <div className="flex items-center gap-3">
                {r.amount > 0 && <b className="tabular-nums">{formatINR(r.amount)}</b>}
                {r.payment_status === "pending" ? <PayRequest refId={r.ref} amount={r.amount} title={r.title} /> : r.payment_status === "paid" ? <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">Paid</span> : null}
              </div>
            </li>
          ))}
        </ul>
      </Glass>
    </>
  );
}

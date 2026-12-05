import { Check, Store } from "lucide-react";
import { requireRole } from "@/lib/session";
import { one } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { listFranchiseModels, listInventoryPacks, myRequests } from "@/features/mlm/catalogQueries";
import { FranchiseOrder, PayRequest } from "@/features/mlm/components/CatalogForms";
import { Glass, PageTitle } from "@/features/mlm/components/ui";
import { CallbackButton } from "@/features/support/components/SupportActions";

export const metadata = { title: "Franchise & inventory" };

export default async function NetworkFranchise() {
  const s = await requireRole("network", "/network/franchise");
  const [models, packs, mine, m] = await Promise.all([
    listFranchiseModels(), listInventoryPacks(), myRequests(s.uid, "franchise"),
    one<{ mobile: string; address_line1: string | null; city: string | null; state: string | null }>("SELECT mobile, address_line1, city, state FROM m_vendor_list WHERE id = ?", [s.uid]),
  ]);
  const me = { phone: m?.mobile ?? "", address: m?.address_line1 ?? "", city: m?.city ?? "", state: m?.state ?? "" };
  return (
    <>
      <PageTitle eyebrow="Franchise & inventory" title="Open a Sky store, or" accent="stock up.">
        <CallbackButton topic="mlm" label="Talk to a franchise advisor" variant="outline" className="text-ink" />
      </PageTitle>
      <h2 className="mb-3 font-display text-xl font-bold">Franchise models</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        {models.map((f) => (
          <article key={f.id} className="flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04]">
            <div className="relative aspect-[16/9] bg-white/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.image} alt="" loading="lazy" className="size-full object-cover" />
              <span className="absolute left-3 top-3 rounded-full bg-gradient-to-r from-brand to-glow px-3 py-1 text-[11px] font-bold">{f.tier}</span>
            </div>
            <div className="flex flex-1 flex-col p-4">
              <h3 className="font-display text-xl font-bold">{f.name}</h3>
              <p className="text-[13px] text-white/60">{f.tagline}</p>
              <p className="mt-3 font-display text-2xl font-bold">{formatINR(f.investment)}</p>
              <p className="text-[12px] text-white/50">incl. stock worth {formatINR(f.inventory_value)} · {f.territory} · margin {f.margin}</p>
              <ul className="mt-3 space-y-1.5 text-[13px]">{f.includes.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-glow" /> {i}</li>)}</ul>
              <div className="mt-auto pt-4"><FranchiseOrder kind="model" id={f.id} name={f.name} price={f.investment} me={me} /></div>
            </div>
          </article>
        ))}
      </div>
      <h2 className="mb-3 mt-8 font-display text-xl font-bold">Inventory packs — buy stock for your own outlet</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {packs.map((p) => (
          <article key={p.id} className="flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04]">
            <div className="aspect-[16/9] bg-white/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image} alt="" loading="lazy" className="size-full object-cover" />
            </div>
            <div className="flex flex-1 flex-col p-4">
              <h3 className="font-display text-lg font-bold">{p.name}</h3>
              <p className="text-[13px] text-white/60">{p.description}</p>
              <p className="mt-2 flex items-baseline gap-2"><span className="font-display text-xl font-bold">{formatINR(p.price)}</span>{p.mrp > p.price && <span className="text-[12px] text-white/40 line-through">{formatINR(p.mrp)}</span>}</p>
              <p className="mt-1 text-[12.5px] text-white/55">{p.contents.join(" · ")}</p>
              <div className="mt-auto pt-4"><FranchiseOrder kind="inventory" id={p.id} name={p.name} price={p.price} me={me} /></div>
            </div>
          </article>
        ))}
      </div>
      <Glass className="mt-8">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Store className="size-5 text-glow" /> My franchise & inventory orders</h2>
        <ul className="mt-3 divide-y divide-white/10">
          {mine.length === 0 && <li className="py-6 text-center text-[14px] text-white/50">Nothing yet.</li>}
          {mine.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-semibold">{r.title}</p><p className="text-[12.5px] text-white/50">{formatDate(r.created_at)} · {r.status}{r.note ? ` · ${r.note}` : ""}</p></div>
              <div className="flex items-center gap-3"><b className="tabular-nums">{formatINR(r.amount)}</b>
                {r.payment_status === "pending" ? <PayRequest refId={r.ref} amount={r.amount} title={r.title} /> : <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">Paid</span>}
              </div>
            </li>
          ))}
        </ul>
      </Glass>
    </>
  );
}

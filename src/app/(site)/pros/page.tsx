import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { flag } from "@/features/admin/flags";
import { listProTypeOptions, listPublicPros } from "@/features/pros/queries";
import { Stars } from "@/features/pros/components/ui";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Find a CA, lawyer or documentation expert", description: "Verified professionals for GST, income tax, trademarks, agreements and licences. Contact opens through Sky's recorded chat." };

export default async function ProsDirectory({ searchParams }: { searchParams: Promise<{ type?: string; city?: string; q?: string; page?: string }> }) {
  if (!(await flag("pro_network", true))) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [types, { rows, total }] = await Promise.all([listProTypeOptions(), listPublicPros({ type: sp.type, city: sp.city, q: sp.q, page, pageSize: 12 })]);
  const qs = (o: Record<string, string | undefined>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ ...sp, ...o })) if (v) p.set(k, v); const s = p.toString(); return s ? `/pros?${s}` : "/pros"; };
  return (
    <div className="wrap py-8 sm:py-12">
      <p className="eyebrow text-brand">Sky partner network</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">The right professional, without the phone tag</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted">Every professional here is verified by Sky. You never share your number up front: tell us what you need and, once one of them picks it up, you talk in a recorded chat that keeps both of you safe.</p>
      <form className="mt-6 flex flex-wrap gap-2">
        {sp.type && <input type="hidden" name="type" value={sp.type} />}
        <input name="q" defaultValue={sp.q} placeholder="Name, firm or service" className="h-11 w-full rounded-full border border-line bg-white px-4 text-[14.5px] sm:w-72" />
        <input name="city" defaultValue={sp.city} placeholder="City or state" className="h-11 w-full rounded-full border border-line bg-white px-4 text-[14.5px] sm:w-56" />
        <button className="h-11 rounded-full bg-ink px-6 text-[14px] font-semibold text-white">Search</button>
      </form>
      <div className="no-scrollbar -mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Link href={qs({ type: undefined, page: undefined })} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold", !sp.type ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line")}>All</Link>
        {types.map((t) => <Link key={t.key} href={qs({ type: t.key, page: undefined })} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold", sp.type === t.key ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line")}>{t.label}</Link>)}
      </div>
      {rows.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line px-5 py-12 text-center"><p className="font-display text-xl font-bold">No one matches yet</p><p className="mx-auto mt-1 max-w-md text-[14px] text-muted">Tell us what you need and Sky will find someone.</p><Link href="/pros/ask" className="mt-4 inline-flex h-11 items-center rounded-full bg-brand px-6 text-[14px] font-semibold text-white">Ask Sky to find one</Link></div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((p) => (
            <li key={p.public_code}>
              <Link href={`/pros/${p.public_code}`} className="flex h-full flex-col rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:border-ink/20 hover:shadow-card">
                <div className="flex items-center gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-50 font-display text-lg font-bold text-brand">{p.name.slice(0, 1)}</span>
                  <span className="min-w-0"><span className="block truncate font-display text-[17px] font-bold">{p.business_name || p.name}</span><span className="block truncate text-[13px] text-muted">{p.type_label}{p.city ? ` · ${p.city}` : ""}</span></span>
                </div>
                <div className="mt-3 flex items-center gap-2 text-[13px]">{p.rating_count ? <><Stars value={p.rating} /><span className="text-faint">{p.rating.toFixed(1)} ({p.rating_count})</span></> : <span className="text-faint">New on Sky</span>}{p.featured ? <span className="ml-auto rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-bold text-gold">Featured</span> : null}</div>
                {p.bio && <p className="mt-3 line-clamp-3 text-[14px] text-muted">{p.bio}</p>}
                <p className="mt-auto pt-3 text-[12.5px] text-faint">{p.experience_years ? `${p.experience_years} yrs` : "Verified"}{p.languages ? ` · ${p.languages}` : ""}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {total > 12 && <div className="mt-6 flex justify-center gap-2 text-[13px]">{page > 1 && <Link className="rounded-full border border-line px-4 py-2" href={qs({ page: String(page - 1) })}>Previous</Link>}{page * 12 < total && <Link className="rounded-full border border-line px-4 py-2" href={qs({ page: String(page + 1) })}>Next</Link>}</div>}
      <p className="mt-8 text-[13px] text-faint">Are you a CA, lawyer, documenter or accountant? <Link href="/signup?as=pro" className="font-semibold text-brand">Join as a partner</Link></p>
    </div>
  );
}

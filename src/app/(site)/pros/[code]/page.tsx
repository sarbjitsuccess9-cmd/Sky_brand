import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { flag } from "@/features/admin/flags";
import { getSession } from "@/lib/session";
import { query } from "@/lib/db";
import { getPublicPro, publicAvailability, publicReviews, publicServices } from "@/features/pros/queries";
import { AskForm, ComplaintForm, ReviewForm } from "@/features/pros/components/PublicForms";
import { Card, Stars, inr, when } from "@/features/pros/components/ui";
import { WEEKDAYS } from "@/features/pros/types";

type P = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await getPublicPro((await params).code);
  return p ? { title: `${p.business_name || p.name} · ${p.type_label}${p.city ? ` in ${p.city}` : ""}`, description: p.bio?.slice(0, 155) ?? undefined } : { title: "Professional" };
}

// Public profile card. Never shows a phone number or e-mail — contact only opens through the recorded chat after the professional picks an enquiry.
export default async function ProCardPage({ params }: P) {
  if (!(await flag("pro_network", true))) notFound();
  const { code } = await params;
  const p = await getPublicPro(code);
  if (!p) notFound();
  const s = await getSession();
  const [services, reviews, avail, cats, mine] = await Promise.all([
    publicServices(p.id), publicReviews(p.id), publicAvailability(p.id),
    query<{ cat_key: string; label: string; partner_types: string }>("SELECT cat_key, label, partner_types FROM sky_enquiry_categories WHERE is_active = 1 ORDER BY sort_order"),
    s && s.role !== "pro" && s.role !== "admin"
      ? query<{ id: number; status: string; code: string; reviewed: number }>(
          `SELECT c.id, c.status, c.code, (SELECT COUNT(*) FROM sky_pro_reviews r WHERE r.case_id = c.id) AS reviewed FROM sky_pro_cases c WHERE c.pro_id = ? AND c.client_role = ? AND c.client_id = ? ORDER BY c.id DESC LIMIT 5`, [p.id, s.role, s.uid])
      : Promise.resolve([]),
  ]);
  const relevant = cats.filter((c) => !c.partner_types || c.partner_types.split(",").includes(p.type_key));
  const onDays = avail.filter((a) => a.is_on);
  return (
    <div className="wrap py-8 sm:py-12">
      <Link href="/pros" className="text-[13px] font-semibold text-brand">← All professionals</Link>
      <div className="mt-4 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <div className="rounded-3xl border border-line bg-white p-5 sm:p-7">
            <div className="flex items-center gap-4">
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-brand-50 font-display text-2xl font-bold text-brand">{p.name.slice(0, 1)}</span>
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-extrabold tracking-[-0.02em] sm:text-3xl">{p.business_name || p.name}</h1>
                <p className="text-[14.5px] text-muted">{p.type_label}{p.city ? ` · ${p.city}` : ""}{p.state ? `, ${p.state}` : ""}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">{p.rating_count ? <><Stars value={p.rating} /><span className="text-faint">{p.rating.toFixed(1)} from {p.rating_count}</span></> : <span className="text-faint">New on Sky</span>}{p.registration_ok ? <span className="rounded-full bg-ok/10 px-2 py-0.5 text-[11.5px] font-semibold text-ok">Registration verified by Sky</span> : null}</p>
              </div>
            </div>
            {p.bio && <p className="mt-4 whitespace-pre-line text-[15px] text-muted">{p.bio}</p>}
            <p className="mt-4 text-[13px] text-faint">{p.experience_years ? `${p.experience_years} years of experience` : ""}{p.languages ? ` · speaks ${p.languages}` : ""}</p>
          </div>
          {services.length > 0 && <Card title="What they help with"><ul className="divide-y divide-line">{services.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 py-2.5 text-[14.5px]"><span className="min-w-0"><span className="block font-semibold">{x.title}</span>{x.description && <span className="text-[13px] text-muted">{x.description}</span>}</span><span className="shrink-0 text-[13.5px] font-semibold text-ink">{inr(x.price_from)} – {inr(x.price_to)}</span></li>)}</ul><p className="mt-2 text-[12px] text-faint">Price bands are a guide. The final fee is agreed in the chat.</p></Card>}
          {onDays.length > 0 && <Card title="Usually available"><p className="text-[14px] text-muted">{onDays.map((a) => `${WEEKDAYS[a.weekday]!.slice(0, 3)} ${a.start_time.slice(0, 5)}–${a.end_time.slice(0, 5)}`).join(" · ")}</p></Card>}
          <Card title="Reviews">{reviews.length === 0 ? <p className="text-[14px] text-muted">No reviews yet.</p> : <ul className="divide-y divide-line">{reviews.map((r) => <li key={r.id} className="py-3"><div className="flex items-center justify-between"><span className="text-[14px] font-semibold">{r.reviewer_name || "A client"}</span><Stars value={r.rating} /></div><p className="text-[12px] text-faint">{when(r.created_at)}</p>{r.body && <p className="mt-1 text-[14px] text-muted">{r.body}</p>}{r.reply && <p className="mt-2 rounded-xl bg-mist px-3 py-2 text-[13px] text-muted"><b className="text-ink">Reply:</b> {r.reply}</p>}</li>)}</ul>}</Card>
          {mine.map((c) => (
            <Card key={c.id} title={`Your case ${c.code}`}>
              {["won", "closed"].includes(c.status) && !c.reviewed && <ReviewForm caseId={c.id} />}
              <details className="mt-3"><summary className="cursor-pointer text-[13px] font-semibold text-muted">Something went wrong?</summary><div className="mt-3"><ComplaintForm caseId={c.id} /></div></details>
            </Card>
          ))}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-3xl border border-line bg-white p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold">Ask {p.business_name || p.name.split(" ")[0]}</h2>
            <p className="mb-4 mt-1 text-[13.5px] text-muted">You&apos;ll chat here on Sky once they pick it up. No phone numbers are shared by either side.</p>
            {p.accepting ? <AskForm code={p.public_code} cats={relevant} signedIn={Boolean(s && s.role !== "admin" && s.role !== "pro")} defaultCity={p.city ?? ""} defaultState={p.state ?? ""} /> : <p className="rounded-xl bg-mist px-3 py-3 text-[14px] text-muted">They aren&apos;t taking new enquiries right now. <Link href="/pros/ask" className="font-semibold text-brand">Ask Sky to find someone else</Link>.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}

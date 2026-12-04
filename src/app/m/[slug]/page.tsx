import { redirect } from "next/navigation";
import { JoinForm } from "@/features/mlmbiz/components/MemberForms";
import { describePlan } from "@/features/mlmbiz/engine/describe";
import { structureOf } from "@/features/mlmbiz/engine/evaluate";
import { getProgramBySlug, listProgramProducts, planOf } from "@/features/mlmbiz/queries";
import { getMember } from "@/features/mlmbiz/member/session";
import { formatINR } from "@/lib/format";

export default async function JoinPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ref?: string }> }) {
  const { slug } = await params;
  const { ref = "" } = await searchParams;
  const program = (await getProgramBySlug(slug))!;
  if (await getMember(program.id)) redirect(`/m/${slug}/panel`);
  const plan = planOf(program)!;
  const products = await listProgramProducts(program.id, true);
  const st = structureOf(plan);
  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      <section>
        <p className="eyebrow text-brand">Join the network</p>
        <h1 className="mt-1 font-display text-4xl font-bold leading-tight tracking-tight">Earn by sharing products you believe in.</h1>
        <p className="mt-3 max-w-xl text-[15px] text-muted">{program.tagline || `${program.name} rewards genuine product use and sharing. Here is exactly how you get paid:`}</p>
        <div className="mt-5 rounded-2xl border border-line bg-white p-5"><p className="eyebrow mb-2 text-muted">How you earn</p><p className="text-[14.5px] leading-relaxed">{describePlan(plan)}</p></div>
        {products.length > 0 && (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {products.slice(0, 6).map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image_path ? <img src={p.image_path} alt="" className="size-14 rounded-xl object-cover" /> : <span className="size-14 rounded-xl bg-mist" />}
                <span className="min-w-0"><b className="block truncate text-[14px]">{p.name}</b><span className="text-[13px] text-muted">{formatINR(p.sell_price)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="h-max rounded-3xl border border-line bg-white p-6 shadow-card">
        <h2 className="mb-4 font-display text-xl font-bold">Create your free account</h2>
        {program.status === "paused" ? <p className="text-[14px] text-muted">New sign-ups are paused for now.</p> : <JoinForm slug={slug} refCode={ref.slice(0, 16)} sides={st === "binary" ? ["L", "R"] : st === "trinary" ? ["L", "M", "R"] : []} brand={program.name} />}
        <p className="mt-4 text-center text-[13px] text-muted">Already a member? <a className="font-semibold text-brand" href={`/m/${slug}/login`}>Sign in</a></p>
      </section>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2, Gauge, Scale, Timer, TrendingUp, Users } from "lucide-react";
import { exec } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { getSession } from "@/lib/session";
import { formatINR } from "@/lib/format";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, faqLd } from "@/features/seo/jsonld";
import { Badge } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { approvedVentureIds, getPlanPrices, getVenture, listPublished, myPickSlugs, myRequestFor, related } from "@/features/ventures/queries";
import { HonestNote, StatusBadge, VentureCard } from "@/features/ventures/components/Cards";
import { InfraDiagram, VentureArt, WorkflowDiagram } from "@/features/ventures/components/art";
import { LockedPrice, PickButton, RequestForm } from "@/features/ventures/components/Public";
import { AUTO_LABEL, INFRA_LABEL, STATUS_NOTE } from "@/features/ventures/lib";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P) {
  const { slug } = await params;
  const v = await getVenture(slug);
  if (!v) return { title: "Future venture", robots: { index: false } };
  return buildMetadata({ title: v.seo_title || `${v.name}: how it works`, description: v.seo_description || v.tagline || v.name, path: `/future/${v.slug}`, image: v.hero_image, keywords: v.tags, kicker: "Future ventures" });
}

function Section({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24" aria-labelledby={`${id}-h`}>
      <p className="eyebrow text-brand">{eyebrow}</p>
      <h2 id={`${id}-h`} className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default async function VenturePage({ params }: P) {
  if (!(await flag("ventures_public", true))) notFound();
  const { slug } = await params;
  const session = await getSession();
  const staff = session?.role === "admin";
  const v = await getVenture(slug, { includeDraft: staff });
  if (!v) notFound();
  if (v.is_published) exec("UPDATE sky_ventures SET view_count = view_count + 1 WHERE id = ?", [v.id]).catch(() => undefined);
  const [approved, picks, req, rel, requestsOn] = await Promise.all([approvedVentureIds(), myPickSlugs(), myRequestFor(v.id), related(v), flag("ventures_requests", true)]);
  const unlocked = staff || approved.has(v.id);
  const prices = unlocked ? await getPlanPrices(v.id) : [];
  const priceOf = (id: number) => prices.find((p) => p.id === id);
  const picked = picks.includes(v.slug);
  const others = picks.filter((s) => s !== v.slug);
  const pickedOthers = await listPublished({ slugs: others });
  const gallery = v.media.filter((m) => m.kind !== "diagram");
  return (
    <div className="pb-20">
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Future ventures", path: "/future" }, { name: v.name, path: `/future/${v.slug}` }]), faqLd(v.faqs)].filter(Boolean) as Record<string, unknown>[]} />
      <header className="relative isolate overflow-hidden bg-night text-white">
        <VentureArt motif={v.motif} label="" className="absolute inset-0 -z-10 size-full opacity-60" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/20" />
        <div className="wrap py-10 sm:py-16">
          <nav className="text-[12.5px] text-white/60" aria-label="Breadcrumb"><Link href="/future" className="hover:text-white">Future ventures</Link> / {v.category_name}</nav>
          <div className="mt-3 flex flex-wrap items-center gap-2"><StatusBadge status={v.status} className="bg-white" />{!v.is_published && <Badge tone="warn">Draft - staff preview</Badge>}</div>
          <h1 className="mt-3 max-w-3xl font-display text-[34px] font-extrabold leading-[1.03] tracking-[-0.03em] sm:text-5xl">{v.name}</h1>
          <p className="mt-3 max-w-2xl text-[16px] text-white/80 sm:text-lg">{v.tagline}</p>
          {v.replaces_label && <p className="mt-3 text-[13px] text-white/60">Modernises: {v.replaces_label}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {requestsOn && <ButtonLink href="#request" variant="light" size="lg" arrow>Request details &amp; pricing</ButtonLink>}
            <PickButton slug={v.slug} picked={picked} label />
            {picks.length > 0 && <Link href="/future/mine" className="text-[13.5px] font-semibold text-white/80 underline-offset-4 hover:underline">My futures ({picks.length})</Link>}
          </div>
        </div>
      </header>

      <div className="wrap mt-8 space-y-14 sm:mt-10 sm:space-y-16">
        <div className="space-y-3">
          <p className="flex items-start gap-2 rounded-2xl border border-line bg-white p-4 text-[14px]"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" /><span><b>{v.status === "available" ? "Available to plan." : v.status === "roadmap" ? "On our roadmap." : "A concept."}</b> {STATUS_NOTE[v.status]}</span></p>
          <HonestNote />
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {v.story && <div><h2 className="font-display text-2xl font-bold tracking-tight">The story</h2><p className="mt-2 text-[15.5px] leading-relaxed text-ink/85">{v.story}</p></div>}
            <div className="grid gap-4 sm:grid-cols-2">
              {v.problem && <div className="rounded-2xl bg-mist p-5"><h3 className="text-[13px] font-semibold uppercase tracking-wider text-faint">The problem</h3><p className="mt-2 text-[14.5px]">{v.problem}</p></div>}
              {v.solution && <div className="rounded-2xl bg-brand-50 p-5"><h3 className="text-[13px] font-semibold uppercase tracking-wider text-brand-700">How it works</h3><p className="mt-2 text-[14.5px]">{v.solution}</p></div>}
            </div>
          </div>
          <aside className="space-y-3 rounded-3xl border border-line bg-white p-5">
            {v.timeline_text && <p className="flex gap-2.5 text-[14px]"><Timer className="mt-0.5 size-4 shrink-0 text-brand" /><span><b>Timeline.</b> {v.timeline_text}</span></p>}
            <p className="flex gap-2.5 text-[14px]"><Gauge className="mt-0.5 size-4 shrink-0 text-brand" /><span><b>Stages.</b> {v.stages.length} steps, from {v.stages[0]?.title.toLowerCase()} to {v.stages.at(-1)?.title.toLowerCase()}.</span></p>
            <p className="flex gap-2.5 text-[14px]"><Users className="mt-0.5 size-4 shrink-0 text-brand" /><span><b>People.</b> {v.team.map((t) => t.role).join(", ")}.</span></p>
            <p className="flex gap-2.5 text-[14px]"><Scale className="mt-0.5 size-4 shrink-0 text-brand" /><span><b>Plan bands.</b> {v.plans.length} plans. {unlocked ? "Prices shown below." : "Price on request."}</span></p>
          </aside>
        </div>

        <Section id="workflow" eyebrow="Step by step" title="The workflow">
          <div className="rounded-3xl border border-line bg-white p-4 sm:p-6"><WorkflowDiagram stages={v.stages} /></div>
          <ol className="mt-6 space-y-3">
            {v.stages.map((s) => (
              <li key={s.id} className="flex gap-4 rounded-2xl border border-line bg-white p-4 sm:p-5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-night font-display text-sm font-bold text-white">{s.step_no}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="font-display text-[17px] font-bold tracking-tight">{s.title}</h3><Badge tone={s.automation === "manual" ? "muted" : "brand"}>{AUTO_LABEL[s.automation]}</Badge>{s.duration && <span className="text-[12.5px] text-faint">{s.duration}</span>}</div>
                  <p className="mt-1 text-[14.5px] text-muted">{s.body}</p>
                  {(s.role || s.tool) && <p className="mt-2 text-[12.5px] text-faint">{s.role && <>Who: <b className="text-ink/70">{s.role}</b></>}{s.role && s.tool && " · "}{s.tool && <>With: <b className="text-ink/70">{s.tool}</b></>}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="infrastructure" eyebrow="What you need" title="Infrastructure and equipment">
          <div className="rounded-3xl border border-line bg-white p-4 sm:p-6"><InfraDiagram infra={v.infra} /></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {Object.keys(INFRA_LABEL).filter((k) => v.infra.some((i) => i.kind === k)).map((k) => (
              <div key={k} className="rounded-2xl bg-mist p-4">
                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-faint">{INFRA_LABEL[k]}</h3>
                <ul className="mt-2 space-y-1.5 text-[14px]">{v.infra.filter((i) => i.kind === k).map((i) => <li key={i.id}><b>{i.name}</b>{i.qty && <span className="text-faint"> · {i.qty}</span>}{i.detail && <span className="block text-[13px] text-muted">{i.detail}</span>}</li>)}</ul>
              </div>
            ))}
          </div>
        </Section>

        {v.capabilities.length > 0 && (
          <Section id="capability" eyebrow="What to expect" title="Capability bands">
            <div className="grid gap-3 sm:grid-cols-2">{v.capabilities.map((c) => <div key={c.label} className="rounded-2xl border border-line bg-white p-4"><p className="text-[12px] font-semibold uppercase tracking-wider text-faint">{c.label}</p><p className="mt-1 text-[14.5px]">{c.band}</p></div>)}</div>
            <p className="mt-3 text-[12.5px] text-muted">These are planning ranges used to scope a project. They are not performance guarantees and not earnings promises.</p>
          </Section>
        )}

        {v.team.length > 0 && (
          <Section id="team" eyebrow="Who runs it" title="Team and skills">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{v.team.map((t) => <div key={t.role} className="rounded-2xl border border-line bg-white p-4"><p className="font-semibold">{t.role}</p><p className="mt-1 text-[13.5px] text-muted">{t.skills}</p></div>)}</div>
          </Section>
        )}

        {v.roi.length > 0 && (
          <Section id="roi" eyebrow="Does it make sense?" title="How to think about the return">
            <div className="grid gap-4 sm:grid-cols-2">
              {v.roi.map((r) => <div key={r.title} className="rounded-2xl bg-brand-50 p-5"><p className="flex items-center gap-2 font-semibold"><TrendingUp className="size-4 text-brand" />{r.title}</p><p className="mt-1.5 text-[14.5px] text-ink/80">{r.body}</p></div>)}
            </div>
            <p className="mt-3 text-[12.5px] text-muted">No figures here on purpose. A real return depends on your volume, location and costs - a specialist builds that model with your numbers.</p>
          </Section>
        )}

        <Section id="plans" eyebrow="Ways to start" title="Plans">
          <div className="grid gap-4 md:grid-cols-3">
            {v.plans.map((p, i) => {
              const priced = priceOf(p.id);
              return (
                <div key={p.id} className="flex flex-col rounded-3xl border border-line bg-white p-5">
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-faint">Plan {i + 1}</p>
                  <h3 className="mt-1 font-display text-xl font-bold tracking-tight">{p.name}</h3>
                  {p.best_for && <p className="text-[13px] text-muted">Best for: {p.best_for}</p>}
                  {p.summary && <p className="mt-2 text-[14px]">{p.summary}</p>}
                  <ul className="mt-3 flex-1 space-y-1.5 text-[13.5px]">{p.includes.map((x) => <li key={x} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" />{x}</li>)}</ul>
                  <div className="mt-4">
                    {priced && priced.price_min ? (
                      <div className="rounded-xl bg-ok/10 p-3"><p className="text-[12px] font-semibold uppercase tracking-wider text-ok">Indicative planning band</p><p className="font-display text-xl font-bold">{formatINR(priced.price_min)} – {formatINR(priced.price_max)}</p><p className="text-[12px] text-muted">Final cost depends on a site and needs study.</p></div>
                    ) : <LockedPrice pending={req?.status === "pending"} />}
                  </div>
                </div>
              );
            })}
          </div>
        </Section>

        {gallery.length > 0 && (
          <Section id="gallery" eyebrow="See it" title="Pictures and clips">
            <div className="grid gap-4 sm:grid-cols-2">
              {gallery.map((m) => (
                <figure key={m.id} className="overflow-hidden rounded-3xl border border-line bg-white">
                  {m.kind === "video" ? <video className="aspect-video w-full bg-night object-cover" src={m.src} poster={m.poster ?? undefined} controls muted playsInline preload="none" /> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={m.src} alt={m.caption ?? v.name} loading="lazy" className="aspect-video w-full object-cover" />}
                  {m.caption && <figcaption className="px-4 py-3 text-[13px] text-muted">{m.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </Section>
        )}

        {v.compliance.length > 0 && (
          <Section id="rules" eyebrow="Before you start" title="Licences and rules - verify locally">
            <ul className="space-y-2 rounded-3xl border border-line bg-white p-5 text-[14.5px]">{v.compliance.map((c) => <li key={c} className="flex gap-2.5"><AlertTriangle className="mt-1 size-4 shrink-0 text-warn" />{c}</li>)}</ul>
            <p className="mt-3 text-[12.5px] text-muted">This is a starting list, not legal advice. Rules differ by state and change over time.</p>
          </Section>
        )}

        {v.faqs.length > 0 && (
          <Section id="faq" eyebrow="Good questions" title="FAQ">
            <div className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">{v.faqs.map((f) => <details key={f.q} className="group p-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">{f.q}<ArrowRight className="size-4 shrink-0 transition-transform group-open:rotate-90" /></summary><p className="mt-2 text-[14.5px] text-muted">{f.a}</p></details>)}</div>
          </Section>
        )}

        {requestsOn && (
          <section id="request" className="scroll-mt-24 rounded-3xl bg-mist p-5 sm:p-8">
            <p className="eyebrow text-brand">Next step</p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Build this with Sky</h2>
            {req ? (
              <div className="mt-4 rounded-2xl bg-white p-5">
                <p className="font-semibold">You already asked for details - request {req.code} is {req.status === "approved" ? "approved" : req.status === "declined" ? "closed" : "with our team"}.</p>
                <Link href={`/future/request/${req.access_token}`} className="mt-2 inline-flex items-center gap-1 text-[14px] font-semibold text-brand">Open your status page <ArrowRight className="size-4" /></Link>
              </div>
            ) : (
              <>
                <p className="mb-5 mt-1.5 max-w-2xl text-[14.5px] text-muted">Tell us who you are. A specialist reviews it, and once our team approves your request the plan prices appear on this page for you.</p>
                <div className="rounded-3xl border border-line bg-white p-5 sm:p-7">
                  <RequestForm items={[{ slug: v.slug, name: v.name }, ...pickedOthers.map((o) => ({ slug: o.slug, name: o.name }))]} name={session && session.role !== "admin" ? session.name : undefined} email={session && session.role !== "admin" ? session.email : undefined} />
                </div>
              </>
            )}
          </section>
        )}

        {rel.length > 0 && (
          <section>
            <h2 className="font-display text-2xl font-bold tracking-tight">Related ideas</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{rel.map((r) => <VentureCard key={r.id} v={r} picked={picks.includes(r.slug)} />)}</div>
          </section>
        )}
      </div>
    </div>
  );
}

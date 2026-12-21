import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, FileText, Mail, MapPin, Phone } from "lucide-react";
import { portfolioBySlug } from "@/features/portfolio/server";
import { MessageForm } from "@/features/portfolio/components/PublicBits";
import { themeVars, waLink } from "@/features/portfolio/view";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { buildMetadata } from "@/features/seo/metadata";
import { absUrl, truncate } from "@/features/seo/site";
import { getSession } from "@/lib/session";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await portfolioBySlug((await params).slug);
  if (!p || !p.is_published) return { title: "Portfolio", robots: { index: false, follow: false } };
  const d = p.data;
  return buildMetadata({
    title: `${d.name}${d.headline ? `: ${d.headline}` : ""}`, absoluteTitle: true,
    description: d.about ? truncate(d.about.replace(/\s+/g, " "), 158) : `${d.name}'s portfolio${d.city ? ` in ${d.city}` : ""}: work, skills and resume.`,
    path: `/p/${p.slug}`, image: d.photo || undefined, keywords: [d.name, ...d.skills.slice(0, 8), d.city, "portfolio", "resume"].filter(Boolean).join(", "),
  });
}

export default async function PortfolioPage({ params }: Params) {
  const { slug } = await params;
  const p = await portfolioBySlug(slug);
  if (!p) notFound();
  const session = await getSession();
  const isOwner = session?.role === "entrepreneur" && session.uid === p.eb_vendor_id;
  if (!p.is_published && !isOwner) notFound();
  const d = p.data;
  const wa = d.show_contact ? waLink(d.phone) : null;
  const ld = {
    "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: {
      "@type": p.kind === "company" ? "Organization" : "Person", name: d.name, description: d.about.slice(0, 300) || undefined, jobTitle: p.kind === "person" ? d.headline || undefined : undefined, image: d.photo ? absUrl(d.photo) : undefined,
      url: absUrl(`/p/${p.slug}`), sameAs: d.links.map((l) => l.url), knowsAbout: d.skills, address: d.city ? { "@type": "PostalAddress", addressLocality: d.city } : undefined,
      knowsLanguage: d.languages.length ? d.languages : undefined, email: d.show_contact && d.email ? d.email : undefined,
    },
  };
  return (
    <main style={themeVars(d)} className="min-h-dvh bg-[var(--pf-bg)] text-[var(--pf-ink)]">
      <JsonLd data={[ld, breadcrumbLd([{ name: "Home", path: "/" }, { name: d.name, path: `/p/${p.slug}` }])]} />
      {!p.is_published && <p className="bg-amber-100 px-4 py-2 text-center text-[13px] text-amber-900">Draft preview. Only you can see this. Tick “Publish” in Engine → Portfolio to go live.</p>}
      <div className="mx-auto max-w-5xl px-5 py-12 sm:py-20">
        <header className="grid items-center gap-8 sm:grid-cols-[auto_1fr]">
          {d.photo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={d.photo} alt={d.name} className="size-36 rounded-3xl object-cover sm:size-44" />}
          <div>
            {d.open_to && <p className="mb-3 inline-block rounded-full border border-[var(--pf-accent)] px-3 py-1 text-[12px] font-semibold text-[var(--pf-accent)]">{d.open_to}</p>}
            <h1 className="text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl">{d.name}</h1>
            {d.headline && <p className="mt-3 text-xl text-[var(--pf-muted)]">{d.headline}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-3 text-[14px]">
              {d.city && <span className="inline-flex items-center gap-1.5 text-[var(--pf-muted)]"><MapPin className="size-4" />{d.city}</span>}
              {p.kind === "person" && <Link href={`/p/${p.slug}/resume`} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--pf-accent)] px-4 py-2 font-semibold text-white"><FileText className="size-4" />Resume</Link>}
              {d.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-semibold underline-offset-4 hover:underline">{l.label || new URL(l.url).hostname}<ArrowUpRight className="size-3.5" /></a>)}
            </div>
          </div>
        </header>

        {d.about && <section className="mt-14"><h2 className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-[var(--pf-accent)]">About</h2><p className="max-w-3xl whitespace-pre-line text-[17px] leading-relaxed">{d.about}</p></section>}
        {(d.skills.length > 0 || d.services.length > 0) && (
          <section className="mt-12 grid gap-8 sm:grid-cols-2">
            {d.skills.length > 0 && <div><h2 className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-[var(--pf-accent)]">Skills</h2><ul className="flex flex-wrap gap-2">{d.skills.map((s) => <li key={s} className="rounded-full border border-[var(--pf-line)] bg-[var(--pf-soft)] px-3 py-1 text-[13.5px]">{s}</li>)}</ul></div>}
            {d.services.length > 0 && <div><h2 className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-[var(--pf-accent)]">What I offer</h2><ul className="space-y-1.5 text-[15px]">{d.services.map((s) => <li key={s}>· {s}</li>)}</ul></div>}
          </section>
        )}
        {d.projects.length > 0 && (
          <section className="mt-14"><h2 className="mb-5 text-sm font-bold uppercase tracking-[0.18em] text-[var(--pf-accent)]">Selected work</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              {d.projects.map((pr, i) => {
                const inner = (<>
                  {pr.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={pr.image} alt={pr.title} loading={i < 2 ? "eager" : "lazy"} className="aspect-[16/10] w-full rounded-2xl object-cover" /> : null}
                  <h3 className={`flex items-center gap-1.5 text-lg font-bold ${pr.image ? "mt-3" : "rounded-2xl border border-[var(--pf-line)] bg-[var(--pf-soft)] px-4 pt-4"}`}>{pr.title}{pr.url && <ArrowUpRight className="size-4 text-[var(--pf-accent)]" />}</h3>
                  {pr.summary && <p className="mt-1 text-[14.5px] text-[var(--pf-muted)]">{pr.summary}</p>}
                </>);
                return pr.url ? <a key={i} href={pr.url} target="_blank" rel="noopener noreferrer nofollow" className="block">{inner}</a> : <div key={i}>{inner}</div>;
              })}
            </div>
          </section>
        )}
        {p.kind === "person" && d.experience.length > 0 && (
          <section className="mt-14"><h2 className="mb-5 text-sm font-bold uppercase tracking-[0.18em] text-[var(--pf-accent)]">Experience</h2>
            <ol className="space-y-6 border-l border-[var(--pf-line)] pl-6">
              {d.experience.map((e, i) => <li key={i} className="relative"><span className="absolute -left-[30px] top-2 size-2.5 rounded-full bg-[var(--pf-accent)]" /><p className="text-[17px] font-bold">{e.role}{e.org ? <span className="font-normal text-[var(--pf-muted)]"> · {e.org}</span> : null}</p><p className="text-[13px] text-[var(--pf-muted)]">{[e.from, e.to].filter(Boolean).join(" to ")}</p>{e.summary && <p className="mt-1 whitespace-pre-line text-[15px]">{e.summary}</p>}</li>)}
            </ol>
          </section>
        )}
        {p.kind === "person" && d.education.length > 0 && (
          <section className="mt-12"><h2 className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-[var(--pf-accent)]">Education</h2>
            <ul className="space-y-2">{d.education.map((e, i) => <li key={i}><b>{e.degree}</b>{e.school ? ` · ${e.school}` : ""}{e.year ? <span className="text-[var(--pf-muted)]"> · {e.year}</span> : null}</li>)}</ul></section>
        )}
        <section id="contact" className="mt-16 rounded-3xl border border-[var(--pf-line)] bg-[var(--pf-soft)] p-6 sm:p-10">
          <h2 className="text-3xl font-extrabold tracking-tight">Let&apos;s talk</h2>
          {d.show_contact && (d.email || d.phone) && (
            <div className="mt-4 flex flex-wrap gap-3 text-[15px] font-semibold">
              {d.email && <a href={`mailto:${d.email}`} className="inline-flex items-center gap-2"><Mail className="size-4" />{d.email}</a>}
              {d.phone && <a href={`tel:${d.phone}`} className="inline-flex items-center gap-2"><Phone className="size-4" />{d.phone}</a>}
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="text-[var(--pf-accent)]">WhatsApp</a>}
            </div>
          )}
          <div className="mt-5 max-w-2xl"><MessageForm slug={p.slug} /></div>
        </section>
        <footer className="mt-12 text-center text-[12px] text-[var(--pf-muted)]">Made with <Link href="/you" className="font-semibold underline-offset-4 hover:underline">Sky Brand</Link></footer>
      </div>
    </main>
  );
}

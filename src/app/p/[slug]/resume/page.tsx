import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { portfolioBySlug } from "@/features/portfolio/server";
import { PrintButton } from "@/features/portfolio/components/PublicBits";
import { absUrl } from "@/features/seo/site";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { buildMetadata } from "@/features/seo/metadata";
import { getSession } from "@/lib/session";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await portfolioBySlug((await params).slug);
  if (!p || !p.is_published || p.kind !== "person") return { title: "Resume", robots: { index: false, follow: false } };
  return buildMetadata({ title: `${p.data.name} resume${p.data.headline ? `: ${p.data.headline}` : ""}`, absoluteTitle: true, description: `Resume of ${p.data.name}: ${p.data.skills.slice(0, 6).join(", ") || "experience, education and skills"}.`, path: `/p/${p.slug}/resume`, image: p.data.photo || undefined });
}

/** A4, black on white, one column: easy to print, save as PDF and read by recruiting software. */
export default async function ResumePage({ params }: Params) {
  const { slug } = await params;
  const p = await portfolioBySlug(slug);
  if (!p || p.kind !== "person") notFound();
  const session = await getSession();
  if (!p.is_published && !(session?.role === "entrepreneur" && session.uid === p.eb_vendor_id)) notFound();
  const d = p.data;
  const contact = [d.city, absUrl(`/p/${p.slug}`).replace(/^https?:\/\//, ""), d.show_contact ? d.email : "", d.show_contact ? d.phone : ""].filter(Boolean);
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-2 mt-6 border-b border-neutral-300 pb-1 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: d.accent }}>{children}</h2>;
  return (
    <div className="min-h-dvh bg-neutral-100 py-6 print:bg-white print:py-0">
      <JsonLd data={[{ "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: { "@type": "Person", name: d.name, jobTitle: d.headline || undefined, knowsAbout: d.skills, url: absUrl(`/p/${p.slug}`) } }, breadcrumbLd([{ name: "Home", path: "/" }, { name: d.name, path: `/p/${p.slug}` }, { name: "Resume", path: `/p/${p.slug}/resume` }])]} />
      <style>{"@page{size:A4;margin:14mm}@media print{body{background:#fff!important}}"}</style>
      <div className="mx-auto mb-4 flex max-w-[794px] items-center justify-between px-4 print:hidden">
        <Link href={`/p/${p.slug}`} className="text-[13px] font-semibold text-neutral-600">← {d.name}&apos;s portfolio</Link><PrintButton />
      </div>
      <article className="mx-auto max-w-[794px] bg-white p-8 text-[13.5px] leading-relaxed text-neutral-900 shadow-sm sm:p-12 print:max-w-none print:p-0 print:shadow-none">
        <header>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{d.name}</h1>
          {d.headline && <p className="text-[15px] text-neutral-700">{d.headline}</p>}
          <p className="mt-1 text-[12.5px] text-neutral-600">{contact.join("  ·  ")}{d.links.length ? `${contact.length ? "  ·  " : ""}${d.links.map((l) => `${l.label || "Link"}: ${l.url.replace(/^https?:\/\//, "")}`).join("  ·  ")}` : ""}</p>
        </header>
        {d.about && <><H>Profile</H><p className="whitespace-pre-line">{d.about}</p></>}
        {d.skills.length > 0 && <><H>Skills</H><p>{d.skills.join(" · ")}</p></>}
        {d.experience.length > 0 && <><H>Experience</H>{d.experience.map((e, i) => <div key={i} className="mb-3 break-inside-avoid"><p className="flex justify-between gap-4 font-bold"><span>{e.role}{e.org ? `, ${e.org}` : ""}</span><span className="shrink-0 font-normal text-neutral-600">{[e.from, e.to].filter(Boolean).join(" to ")}</span></p>{e.summary && <p className="whitespace-pre-line text-neutral-800">{e.summary}</p>}</div>)}</>}
        {d.projects.length > 0 && <><H>Projects</H>{d.projects.map((pr, i) => <div key={i} className="mb-2 break-inside-avoid"><p className="font-bold">{pr.title}{pr.url ? <span className="font-normal text-neutral-600"> · {pr.url.replace(/^https?:\/\//, "")}</span> : null}</p>{pr.summary && <p className="text-neutral-800">{pr.summary}</p>}</div>)}</>}
        {d.education.length > 0 && <><H>Education</H>{d.education.map((e, i) => <p key={i} className="flex justify-between gap-4"><span><b>{e.degree}</b>{e.school ? `, ${e.school}` : ""}</span><span className="text-neutral-600">{e.year}</span></p>)}</>}
        {d.languages.length > 0 && <><H>Languages</H><p>{d.languages.join(" · ")}</p></>}
        {!d.show_contact && <p className="mt-6 text-[12px] text-neutral-500 print:hidden">To contact {d.name}, use the form on the portfolio page.</p>}
      </article>
    </div>
  );
}

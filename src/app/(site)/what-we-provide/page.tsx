import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { fillTokens, getPage } from "@/features/seo/queries";
import { pageTokens } from "@/features/seo/pageTokens";
import { Md } from "@/features/seo/markdown";
import { JsonLd, breadcrumbLd, itemListLd } from "@/features/seo/jsonld";
import { PageHero } from "@/features/seo/components/Parts";

export async function generateMetadata() {
  const p = await getPage("what-we-provide");
  return buildMetadata({ title: p?.title ?? "What Sky Brand provides", description: p?.description ?? "Every service on Sky Brand in plain language.", path: "/what-we-provide", kicker: "What we provide" });
}

export default async function WhatWeProvide() {
  const page = await getPage("what-we-provide");
  if (!page) notFound();
  const tk = await pageTokens(page.effective_date);
  const intro = page.sections.find((s) => s.id === "intro");
  const items = page.sections.filter((s) => s.id !== "intro");
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "What we provide", path: "/what-we-provide" }]), itemListLd("Services provided by Sky Brand", items.map((s) => ({ name: s.heading, path: s.href || "/what-we-provide" })))]} />
      <PageHero eyebrow="What we provide" title="One platform." accent="every service you need to start and grow." intro={page.description ?? undefined} crumbs={[{ name: "Home", href: "/" }, { name: "What we provide" }]} />
      <div className="wrap py-10">
        {intro && <Md source={fillTokens(intro.body, tk)} className="max-w-3xl" />}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((s) => (
            <Link key={s.id} href={s.href || "/"} className="group flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-xl font-bold tracking-tight text-ink group-hover:text-brand">{s.heading}</h2>
                <ArrowUpRight className="size-5 shrink-0 text-faint transition group-hover:text-brand" />
              </div>
              {s.tag && <p className="eyebrow mt-1 text-brand">{s.tag}</p>}
              <div className="mt-2 text-[14.5px] leading-relaxed text-muted [&_p]:mt-0">
                <Md source={fillTokens(s.body, tk)} />
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-8 max-w-3xl text-[13px] text-muted">Some features depend on your plan or your business type, and availability can change. See <Link href="/you#plans" className="text-brand underline">plans</Link>, our <Link href="/legal" className="text-brand underline">policies</Link> and the <Link href="/faq" className="text-brand underline">FAQ</Link> for the details.</p>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;

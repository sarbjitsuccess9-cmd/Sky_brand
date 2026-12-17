import Link from "next/link";
import { FileText } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { listPages } from "@/features/seo/queries";
import { PageHero } from "@/features/seo/components/Parts";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { formatDate } from "@/lib/format";

export const metadata = buildMetadata({ title: "Terms, policies and disclosures", description: "Terms of use, privacy, refunds, shipping, seller terms, network (MLM) disclosure, acceptable use, cookies and how to ask us to delete your data.", path: "/legal", kicker: "Legal" });

export default async function LegalHub() {
  const pages = await listPages("legal");
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Terms & policies", path: "/legal" }])} />
      <PageHero eyebrow="Legal" title="Plain-language" accent="terms and policies." intro="What you can expect from us and what we expect from you — written to be read, not skipped." crumbs={[{ name: "Home", href: "/" }, { name: "Terms & policies" }]} />
      <div className="wrap grid gap-4 py-10 sm:grid-cols-2 lg:grid-cols-3">
        {pages.map((p) => (
          <Link key={p.slug} href={`/legal/${p.slug.replace(/^legal-/, "")}`} className="rounded-2xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
            <FileText className="size-6 text-brand" />
            <h2 className="mt-3 font-display text-lg font-bold">{p.title}</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-muted">{p.description}</p>
            <p className="mt-3 text-[12px] text-faint">Version {p.version} · updated {formatDate(p.updated_at)}</p>
          </Link>
        ))}
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;

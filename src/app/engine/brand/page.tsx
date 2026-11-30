import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, FileCheck2 } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, ProgressBar } from "@/features/engine/shared/ui";
import { getBrandProfile, LEGAL_TYPES } from "@/features/engine/brand/queries";
import { BrandForm } from "@/features/engine/brand/BrandForm";
import { listBusinessModules } from "@/features/catalog/queries";
import { Badge } from "@/components/ui/Bits";

export const metadata = { title: "Brand" };

export default async function BrandPage() {
  const { me } = await getEngine();
  const [p, modules] = await Promise.all([getBrandProfile(me.id), listBusinessModules()]);
  if (!p) notFound();
  return (
    <>
      <PageHeader
        eyebrow="Build · Brand"
        title="Your brand"
        description="The details that make your business real — they flow into your storefront, invoices and marketplace listings."
        actions={
          p.is_verified ? (
            <Badge tone="ok">
              <BadgeCheck className="size-3.5" /> Verified business
            </Badge>
          ) : (
            <Badge tone="warn">Verification pending</Badge>
          )
        }
      />
      <div className="mb-5 grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="rounded-2xl border border-line bg-white p-5">
          <div className="mb-2 flex items-center justify-between text-[13px]">
            <span className="font-semibold">Profile {p.profile_completion_percentage}% complete</span>
            <span className="text-muted">Complete profiles get verified faster and rank higher in the marketplace.</span>
          </div>
          <ProgressBar value={p.profile_completion_percentage} tone={p.profile_completion_percentage >= 80 ? "ok" : "brand"} />
        </div>
        <Link href="/engine/documents" className="group flex items-center gap-3 rounded-2xl border border-line bg-white px-5 py-4 transition hover:shadow-card">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand group-hover:bg-brand group-hover:text-white">
            <FileCheck2 className="size-5" />
          </span>
          <span>
            <span className="block text-[14px] font-semibold">GST, PAN & registrations</span>
            <span className="text-[12px] text-muted">Manage in Documents →</span>
          </span>
        </Link>
      </div>
      <BrandForm p={p} modules={modules} legalTypes={LEGAL_TYPES} />
    </>
  );
}

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/features/admin/access";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { audienceFacets, lastAudience, listAudiences } from "@/features/leadgen/admin/audience";
import { BatchComposer } from "@/features/leadgen/admin/components/BatchComposer";

export const metadata = { title: "New lead batch" };

export default async function NewBatchPage() {
  await requirePermission("leads", "edit");
  const [facets, last, saved] = await Promise.all([audienceFacets(), lastAudience(), listAudiences("saved", 50)]);
  const opt = (a: { id: number; name: string; member_count: number; created_at: string; batch_title: string | null }) => ({ id: a.id, name: a.name, member_count: a.member_count, created_at: a.created_at, batch_title: a.batch_title });
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/leadgen" className="mb-2 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> Lead batches</Link>
      <PageHeader title="New lead batch" description="Leads → audience → how they are handed out → send. Nothing reaches a member until you press Send now (or the schedule time arrives)." />
      <BatchComposer facets={facets} categories={facets.categories.map((c) => c.key)} lastSet={last ? opt(last) : null} saved={saved.map(opt)} />
    </div>
  );
}

import Link from "next/link";
import { FileText, Paperclip } from "lucide-react";
import { documentCounts, listDocuments } from "@/features/admin/queries";
import { LinkTabs, PageHeader } from "@/features/admin/components/AdminUI";
import { DocumentReview } from "@/features/admin/components/DocumentReview";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { DOC_STATUSES, DOC_TONE } from "@/features/admin/types";
import { formatDate, formatINR, timeAgo } from "@/lib/format";

export const metadata = { title: "Documents" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = DOC_STATUSES.includes(sp.status as (typeof DOC_STATUSES)[number]) ? sp.status : undefined;
  const [docs, counts] = await Promise.all([listDocuments(status), documentCounts()]);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div>
      <PageHeader title="Documents & registrations" description="GST, Udyam, trademark, IEC, FSSAI and incorporation filings submitted from the Engine. Every decision is messaged to the entrepreneur." />
      <LinkTabs
        active={status ?? "all"}
        items={[
          { key: "all", label: "All", href: "/admin/documents", count: all },
          ...DOC_STATUSES.map((s) => ({ key: s, label: s[0]!.toUpperCase() + s.slice(1), href: `/admin/documents?status=${s}`, count: counts[s] ?? 0 })),
        ]}
      />
      {docs.length === 0 ? (
        <EmptyState icon={<FileText className="size-5" />} title="Nothing here" body="No filings with this status right now." />
      ) : (
        <ul className="space-y-2.5">
          {docs.map((d) => (
            <li key={d.id} className={`rounded-2xl border bg-white p-4 ${d.status === "pending" ? "border-warn/40" : "border-line"}`}>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 font-mono text-[11px] font-bold text-brand">{d.code}</span>
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {d.type_name}{" "}
                      <span className="font-normal text-muted">
                        for{" "}
                        <Link href={`/admin/entrepreneurs/${d.user_id}`} className="font-medium text-ink hover:text-brand">
                          {d.business_name ?? d.name}
                        </Link>
                      </span>
                    </p>
                    <p className="text-[12px] text-muted">
                      {d.name} · {d.email} · submitted {timeAgo(d.submitted_at)}
                      {d.approved_at ? ` · decided ${formatDate(d.approved_at)}` : ""}
                      {d.price > 0 ? ` · service fee ${formatINR(d.price)}` : ""}
                    </p>
                    {d.document_path && (
                      <a href={d.document_path} target="_blank" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                        <Paperclip className="size-3.5" /> View uploaded file
                      </a>
                    )}
                  </div>
                </div>
                <Badge tone={DOC_TONE[d.status] ?? "muted"} className="capitalize">
                  {d.status}
                </Badge>
              </div>
              <DocumentReview id={d.id} status={d.status} number={d.registration_number} notes={d.notes} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

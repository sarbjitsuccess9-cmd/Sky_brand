import type { Metadata } from "next";
import Link from "next/link";
import { listPages } from "@/features/seo/queries";
import { Box } from "@/features/seo/components/AdminBits";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Pages & legal" };

export default async function PagesAdmin() {
  const pages = await listPages(undefined, true);
  return (
    <Box title="About, What we provide and legal pages (versioned)">
      <ul className="divide-y divide-line">{pages.map((p) => (
        <li key={p.slug} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[14px]"><span><Link href={`/admin/seo/pages/${p.slug}`} className="font-semibold text-brand">{p.title}</Link> <span className="text-[12px] text-muted">· {p.kind} · v{p.version} · {p.status} · updated {formatDate(p.updated_at)}</span></span>{p.admin_notes && <span className="max-w-md truncate rounded-full bg-warn/10 px-2.5 py-0.5 text-[11px] text-warn" title={p.admin_notes}>{p.admin_notes}</span>}</li>))}</ul>
    </Box>
  );
}

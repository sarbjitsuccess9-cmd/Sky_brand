import { Mail } from "lucide-react";
import { listSubscribers, pageOf, PAGE_SIZE } from "@/features/admin/queries";
import { PageHeader, Pager, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { SubscriberToggle } from "@/features/admin/components/MiscForms";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Newsletter" };

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const { rows, total, active } = await listSubscribers(page);
  return (
    <div>
      <PageHeader title="Newsletter" description="People who subscribed from the site footer (newsletter_subscribers)." />
      <div className="mb-4 grid max-w-xl grid-cols-2 gap-3">
        <StatCard label="Subscribers" value={total} icon={<Mail className="size-4" />} />
        <StatCard label="Active" value={active} tone="ok" hint={total ? `${Math.round((active / total) * 100)}% still subscribed` : undefined} />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={<Mail className="size-5" />} title="No subscribers yet" body="The footer form on every page adds people here." />
      ) : (
        <Table
          head={
            <>
              <th className={th}>Email</th>
              <th className={th}>Subscribed</th>
              <th className={th}>Status</th>
              <th className={th} />
            </>
          }
        >
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-mist/50">
              <td className={`${td} font-medium`}>{r.email}</td>
              <td className={`${td} text-muted`}>{formatDate(r.subscribed_at)}</td>
              <td className={td}>{r.status ? <Badge tone="ok">Subscribed</Badge> : <Badge tone="muted">Unsubscribed</Badge>}</td>
              <td className={`${td} text-right`}>
                <SubscriberToggle id={r.id} active={r.status === 1} />
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} pageSize={PAGE_SIZE} basePath="/admin/newsletter" params={sp} />
    </div>
  );
}

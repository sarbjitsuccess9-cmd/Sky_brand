import { Mail, Phone, Search, Users } from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";
import { getSeller } from "@/features/seller/identity";
import { listCustomers, repeatCustomers } from "@/features/seller/queries";
import { Badge, Card, EmptyState, PageHeader, Stat, Table } from "@/features/seller/ui/kit";

export const metadata = { title: "Customers" };

export default async function SellerCustomers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const seller = await getSeller();
  const [rows, rep] = await Promise.all([listCustomers(seller, q.slice(0, 80)), repeatCustomers(seller)]);
  const spent = rows.reduce((s, r) => s + Number(r.spent), 0);
  return (
    <>
      <PageHeader eyebrow="People" title="Customers" subtitle="Everyone who has bought from you — your best customers first." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Customers" value={rep.customers} icon={<Users className="size-5" />} />
        <Stat label="Came back" value={`${rep.customers ? Math.round((rep.repeat / rep.customers) * 100) : 0}%`} hint={`${rep.repeat} repeat buyers`} tone="success" />
        <Stat label="Lifetime revenue" value={formatINR(spent)} tone="info" />
      </div>
      <Card>
        <form className="relative mb-3 w-full sm:w-80">
          <Search className="ph-faint pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" />
          <input name="q" defaultValue={q} className="ph-input !pl-9" placeholder="Name, email or phone" aria-label="Search customers" />
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={<Users className="size-6" />} title="No customers yet" body="Your buyers will appear here after their first order." />
        ) : (
          <Table>
            <thead><tr><th>Customer</th><th className="hidden md:table-cell">Contact</th><th>Orders</th><th className="text-right">Spent</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.email}>
                  <td>
                    <span className="ph-strong block font-bold">{c.name ?? "Guest"} {Number(c.orders) > 1 && <Badge tone="success">Repeat</Badge>}</span>
                    <span className="ph-muted block max-w-[18rem] truncate text-[12px]">{c.last_address} · last {formatDate(c.last_order)}</span>
                  </td>
                  <td className="hidden md:table-cell">
                    <span className="ph-muted flex flex-col gap-0.5 text-[12px]">
                      {!c.email.startsWith("order:") && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:underline"><Mail className="size-3.5" />{c.email}</a>}
                      {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:underline"><Phone className="size-3.5" />{c.phone}</a>}
                    </span>
                  </td>
                  <td className="tabular-nums">{Number(c.orders)}</td>
                  <td className="ph-strong text-right font-extrabold tabular-nums">{formatINR(c.spent)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

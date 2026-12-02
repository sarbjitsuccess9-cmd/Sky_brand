import Link from "next/link";
import { formatDate, formatINR } from "@/lib/format";
import { statusLabel, statusTone } from "@/features/orders/status";
import { Badge, Table, Thumb, type Tone } from "../ui/kit";
import type { SellerOrder } from "../queries";

const TONE: Record<string, Tone> = { warn: "warning", brand: "primary", ok: "success", sale: "danger", muted: "secondary" };

export function StatusBadge({ status }: { status: number }) {
  return <Badge tone={TONE[statusTone(status)] ?? "secondary"}>{statusLabel(status)}</Badge>;
}

export function PaymentBadge({ method, status }: { method: string | null; status: string | null }) {
  const paid = status === "paid";
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px]">
      <span className="ph-strong font-semibold">{method === "cod" ? "COD" : (method ?? "—").toUpperCase()}</span>
      <Badge tone={paid ? "success" : status === "refunded" ? "info" : "warning"}>{status ?? "pending"}</Badge>
    </span>
  );
}

export function OrdersTable({ orders }: { orders: SellerOrder[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Order</th>
          <th>Customer</th>
          <th className="hidden md:table-cell">Payment</th>
          <th>Status</th>
          <th className="text-right">Your share</th>
        </tr>
      </thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id}>
            <td>
              <Link href={`/seller/orders/${encodeURIComponent(o.code)}`} className="flex items-center gap-3">
                <Thumb src={o.image} size={40} />
                <span className="min-w-0">
                  <span className="ph-strong block font-extrabold">{o.code}</span>
                  <span className="ph-muted block max-w-[14rem] truncate text-[12px]">
                    {o.first_item}
                    {Number(o.my_items) > 1 ? ` + ${Number(o.my_items) - 1} more` : ""}
                  </span>
                </span>
              </Link>
            </td>
            <td>
              <span className="ph-strong block max-w-[11rem] truncate font-semibold">{o.customer_name ?? "Guest"}</span>
              <span className="ph-faint block text-[11.5px]">{formatDate(o.date_created)}</span>
            </td>
            <td className="hidden md:table-cell">
              <PaymentBadge method={o.payment_method} status={o.payment_status} />
            </td>
            <td>
              <StatusBadge status={o.status} />
            </td>
            <td className="ph-strong text-right font-extrabold tabular-nums">{formatINR(o.my_total)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

import { adminListPayments } from "@/features/payments/server";
import { adminMarkPaidAction } from "@/features/payments/actions";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { LinkTabs, PageHeader, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";

export const metadata = { title: "Payments" };

const TONE = { paid: "ok", offline_pending: "warn", created: "muted", failed: "sale", refunded: "muted" } as const;
const LABEL = { paid: "Paid", offline_pending: "Collect by call", created: "Not completed", failed: "Failed", refunded: "Refunded" } as const;

export default async function PaymentsAdminPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const rows = await adminListPayments(status);
  return (
    <div>
      <PageHeader eyebrow="Money" title="Payments" description="Every paid thing (sky_payments): plans, expert sessions, courses, agent set-ups, lead packs, automation, warehousing, MLM orders. Offline ones are collected by phone — mark them paid to activate." />
      <LinkTabs
        active={status ?? "all"}
        items={[
          { key: "all", href: "/admin/support/payments", label: "All" },
          { key: "offline_pending", href: "/admin/support/payments?status=offline_pending", label: "Collect by call" },
          { key: "paid", href: "/admin/support/payments?status=paid", label: "Paid" },
          { key: "failed", href: "/admin/support/payments?status=failed", label: "Failed" },
        ]}
      />
      <Table
        head={
          <>
            <th className={th}>#</th>
            <th className={th}>What</th>
            <th className={th}>Payer</th>
            <th className={th}>Total</th>
            <th className={th}>Status</th>
            <th className={`${th} text-right`}>Action</th>
          </>
        }
      >
        {rows.length === 0 && (
          <tr>
            <td colSpan={6} className={`${td} py-10 text-center text-muted`}>No payments yet.</td>
          </tr>
        )}
        {rows.map((p) => (
          <tr key={p.id}>
            <td className={`${td} font-mono text-[12px]`}>{p.id}</td>
            <td className={td}>
              <p className="font-medium">{p.description}</p>
              <p className="text-[12px] text-muted">{p.purpose} · ref {p.ref_id} · {formatDate(p.created_at)}</p>
              {p.staff_note && <p className="text-[12px] text-faint">{p.staff_note}</p>}
            </td>
            <td className={`${td} text-[12px]`}>{p.payer_role} #{p.payer_id}</td>
            <td className={`${td} tabular-nums`}>
              {formatINR(p.total)}
              {Number(p.gst_percent) > 0 && <span className="block text-[11px] text-faint">incl. {Number(p.gst_percent)}% GST</span>}
            </td>
            <td className={td}>
              <Badge tone={TONE[p.status]}>{LABEL[p.status]}</Badge>
              {p.status === "paid" && !p.fulfilled_at && <p className="mt-1 text-[11px] font-semibold text-sale">Not activated yet</p>}
            </td>
            <td className={`${td} text-right`}>
              {(p.status === "offline_pending" || (p.status === "paid" && !p.fulfilled_at)) && (
                <ActionForm action={adminMarkPaidAction} className="flex justify-end gap-1.5">
                  <input type="hidden" name="id" value={p.id} />
                  {p.status === "offline_pending" && <input name="note" placeholder="UPI ref / note" className="h-8 w-32 rounded-lg border border-line px-2 text-[12px]" />}
                  <SubmitButton size="xs" variant="ok">{p.status === "paid" ? "Activate again" : "Mark paid"}</SubmitButton>
                </ActionForm>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

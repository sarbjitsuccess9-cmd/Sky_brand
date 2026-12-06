import Link from "next/link";
import { Phone } from "lucide-react";
import { enrollmentCounts, listEnrollments } from "@/features/admin/academy/queries";
import { setEnrollmentStatus } from "@/features/admin/academy/actions";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { LinkTabs, PageHeader, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";

export const metadata = { title: "Academy enrolments" };

const TONE = { pending_payment: "warn", enrolled: "brand", completed: "ok", cancelled: "muted" } as const;
const LABEL = { pending_payment: "Call back to pay", enrolled: "Learning", completed: "Completed", cancelled: "Cancelled" } as const;

export default async function AcademyPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const [rows, counts] = await Promise.all([listEnrollments(status), enrollmentCounts()]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <div>
      <PageHeader
        title="Academy enrolments"
        description="Who joined which course. Paid courses without online payment wait in “Call back to pay” — call, collect payment, then confirm."
      />
      <LinkTabs
        active={status ?? "all"}
        items={[
          { key: "courses", href: "/admin/academy/courses", label: "← Courses & degrees" },
          { key: "all", href: "/admin/academy", label: "All", count: total },
          { key: "pending_payment", href: "/admin/academy?status=pending_payment", label: "Call back to pay", count: counts.pending_payment ?? 0 },
          { key: "enrolled", href: "/admin/academy?status=enrolled", label: "Learning", count: counts.enrolled ?? 0 },
          { key: "completed", href: "/admin/academy?status=completed", label: "Completed", count: counts.completed ?? 0 },
          { key: "cancelled", href: "/admin/academy?status=cancelled", label: "Cancelled", count: counts.cancelled ?? 0 },
        ]}
      />
      <Table
        head={
          <>
            <th className={th}>Member</th>
            <th className={th}>Course</th>
            <th className={th}>Price</th>
            <th className={th}>Progress</th>
            <th className={th}>Status</th>
            <th className={`${th} text-right`}>Action</th>
          </>
        }
      >
        {rows.length === 0 && (
          <tr>
            <td colSpan={6} className={`${td} py-10 text-center text-muted`}>No enrolments here yet.</td>
          </tr>
        )}
        {rows.map((r) => (
          <tr key={r.id}>
            <td className={td}>
              <p className="font-semibold">{r.member_name || `${r.user_role} #${r.user_id}`}</p>
              <p className="text-[12px] text-muted">
                <span className="capitalize">{r.user_role}</span> · {r.member_email ?? "—"}
              </p>
              {r.phone && (
                <a href={`tel:${r.phone}`} className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                  <Phone className="size-3" /> {r.phone}
                </a>
              )}
            </td>
            <td className={td}>
              <Link href={`/learn/${r.slug}`} className="font-medium hover:text-brand">{r.title}</Link>
              <p className="text-[12px] text-faint">Joined {formatDate(r.created_at)}</p>
            </td>
            <td className={`${td} tabular-nums`}>{Number(r.price) ? formatINR(r.price) : "Free"}</td>
            <td className={`${td} tabular-nums`}>
              {r.done_lessons}/{r.lessons}
            </td>
            <td className={td}>
              <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
              {r.razorpay_payment_id && <p className="mt-1 font-mono text-[10px] text-faint">{r.razorpay_payment_id}</p>}
            </td>
            <td className={`${td} text-right`}>
              <div className="flex justify-end gap-1.5">
                {r.status === "pending_payment" && (
                  <ActionForm action={setEnrollmentStatus}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="status" value="enrolled" />
                    <SubmitButton size="xs" variant="ok">Paid — confirm</SubmitButton>
                  </ActionForm>
                )}
                {r.status !== "cancelled" && r.status !== "completed" && (
                  <ActionForm action={setEnrollmentStatus}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="status" value="cancelled" />
                    <SubmitButton size="xs" variant="ghost">Cancel</SubmitButton>
                  </ActionForm>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

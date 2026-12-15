import Link from "next/link";
import { requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { CouponForm } from "@/features/coupons/admin/Forms";
import { salePlans } from "@/features/coupons/admin/queries";

export const metadata = { title: "New coupon" };

export default async function NewCouponPage() {
  await requirePermission("coupons", "edit");
  const plans = await salePlans();
  return (
    <div>
      <PageHeader title="New coupon" description="One code, or a whole batch (one-time codes for agents, events or influencers)." actions={<Link href="/admin/coupons" className="text-[13px] font-semibold text-muted hover:text-ink">← All coupons</Link>} />
      <div className="space-y-5">
        <Panel title="One coupon"><CouponForm plans={plans} /></Panel>
        <Panel title="Bulk generator — many one-time codes">
          <p className="mb-3 text-[13px] text-muted">Uses the same settings as above. Set "Total uses" to 1 for one-time codes. Download the codes as CSV from the batch list afterwards.</p>
          <CouponForm plans={plans} bulk />
        </Panel>
      </div>
    </div>
  );
}

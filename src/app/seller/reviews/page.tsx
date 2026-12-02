import Link from "next/link";
import { BadgeCheck, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { getSeller } from "@/features/seller/identity";
import { ratingSummary } from "@/features/seller/queries";
import { listReviews, ratingBreakdown } from "@/features/seller/reviews/queries";
import { ReplyForm } from "@/features/seller/reviews/components/ReplyForm";
import { Card, EmptyState, Meter, PageHeader, Thumb } from "@/features/seller/ui/kit";

export const metadata = { title: "Reviews" };

export default async function SellerReviews({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter = "all" } = await searchParams;
  const seller = await getSeller();
  const [rows, sum, br] = await Promise.all([listReviews(seller, filter), ratingSummary(seller), ratingBreakdown(seller)]);
  const total = br.stars.reduce((s, x) => s + x.n, 0);
  return (
    <>
      <PageHeader eyebrow="Feedback" title="Reviews & feedback" subtitle="Reply to every review — buyers trust sellers who answer." />
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card title="Your rating" className="lg:sticky lg:top-32 lg:self-start">
          <p className="ph-strong text-[44px] font-extrabold leading-none">{sum.count ? sum.avg.toFixed(1) : "—"}<span className="ph-faint text-[18px]"> / 5</span></p>
          <p className="ph-muted mt-1 text-[13px]">{sum.count} reviews · {total ? Math.round((br.replied / total) * 100) : 0}% answered</p>
          <ul className="mt-4 space-y-2">
            {br.stars.map((s) => (
              <li key={s.star} className="flex items-center gap-2 text-[12px]">
                <span className="ph-strong w-6 font-bold">{s.star}★</span>
                <Meter value={s.n} max={Math.max(1, total)} tone={s.star >= 4 ? "success" : s.star === 3 ? "warning" : "danger"} />
                <span className="ph-muted w-6 text-right tabular-nums">{s.n}</span>
              </li>
            ))}
          </ul>
        </Card>
        <div>
          <nav className="mb-3 flex gap-1.5">
            {[["all", "All"], ["unreplied", "Needs a reply"], ["low", "3★ and below"]].map(([k, l]) => (
              <Link key={k} href={`/seller/reviews?filter=${k}`} className={cn("ph-btn ph-btn-sm", filter === k ? "ph-btn-primary" : "ph-btn-phoenix")}>{l}</Link>
            ))}
          </nav>
          {rows.length === 0 ? (
            <Card><EmptyState icon={<Star className="size-6" />} title="Nothing here" body="New reviews land here the moment buyers post them." /></Card>
          ) : (
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.id}>
                  <Card>
                    <div className="flex gap-3">
                      <Thumb src={r.image_path} size={48} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="ph-strong truncate text-[13px] font-bold">{r.product_name}</p>
                          <span className="text-[13px] font-extrabold" style={{ color: Number(r.rating) >= 4 ? "var(--phoenix-success)" : Number(r.rating) >= 3 ? "var(--phoenix-warning)" : "var(--phoenix-danger)" }}>
                            {"★".repeat(Math.round(Number(r.rating)))}<span className="ph-faint">{"★".repeat(5 - Math.round(Number(r.rating)))}</span>
                          </span>
                        </div>
                        {r.title && <p className="ph-strong mt-1 font-extrabold">{r.title}</p>}
                        {r.review && <p className="text-[13.5px]">{r.review}</p>}
                        <p className="ph-faint mt-1 flex items-center gap-1 text-[12px]">
                          {r.name} · {formatDate(r.created_at)} {Number(r.verified_purchase) === 1 && <><BadgeCheck className="size-3.5" style={{ color: "var(--phoenix-success)" }} /> Verified buyer</>}
                        </p>
                        <ReplyForm reviewId={r.id} reply={r.reply} />
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

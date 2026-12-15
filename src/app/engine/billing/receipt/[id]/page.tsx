import { notFound } from "next/navigation";
import Link from "next/link";
import { getEngine } from "@/features/engine/shared/context";
import { getPayment } from "@/features/payments/server";
import { readMeta } from "@/features/coupons/core";
import { PrintButton } from "@/features/coupons/components/PrintButton";
import { Wordmark } from "@/components/layout/Logo";
import { formatDate, formatINR } from "@/lib/format";

export const metadata = { title: "Receipt" };

// Receipt for one paid plan payment (purchase or renewal). Only the account that paid can open it.
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { me } = await getEngine();
  const p = await getPayment(Number(id));
  if (!p || p.payer_role !== "entrepreneur" || p.payer_id !== me.id || p.status !== "paid") notFound();
  const m = readMeta(p.meta);
  const no = `SKY-R-${String(p.id).padStart(6, "0")}`;
  const gstAmt = Math.round((Number(p.total) - Number(p.amount)) * 100) / 100;
  const base = m ? Number(m.base) : Number(p.amount);
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/engine/billing" className="text-[13px] font-semibold text-muted hover:text-ink">← Plan & billing</Link>
        <PrintButton />
      </div>
      <article className="rounded-3xl border border-line bg-white p-6 sm:p-9 print:border-0 print:p-0" data-receipt>
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div>
            <Wordmark className="h-7 w-auto" />
            <p className="mt-2 text-[12.5px] text-muted">Sky Brand · Business Engine</p>
          </div>
          <div className="text-right">
            <p className="eyebrow text-brand">Payment receipt</p>
            <p className="font-display text-xl font-bold">{no}</p>
            <p className="text-[12.5px] text-muted">{formatDate(p.paid_at ?? p.created_at)}</p>
          </div>
        </header>
        <section className="grid gap-4 py-5 text-[13.5px] sm:grid-cols-2">
          <div>
            <p className="text-[11.5px] font-semibold uppercase tracking-wider text-faint">Billed to</p>
            <p className="mt-1 font-semibold">{me.business_name || me.name}</p>
            <p className="text-muted">{me.name}</p>
            <p className="text-muted">{me.email}</p>
          </div>
          <div>
            <p className="text-[11.5px] font-semibold uppercase tracking-wider text-faint">Payment</p>
            <p className="mt-1">#{p.id} · {p.mode === "razorpay" ? "Online (Razorpay)" : "Collected by our team"}</p>
            {p.razorpay_payment_id && <p className="break-all text-[12px] text-muted">{p.razorpay_payment_id}</p>}
          </div>
        </section>
        <table className="w-full text-[13.5px]">
          <tbody>
            <tr className="border-t border-line"><td className="py-2.5 pr-3">{p.description.split(" · coupon")[0]}</td><td className="py-2.5 text-right tabular-nums">{formatINR(base)}</td></tr>
            {m?.coupons.map((c) => (
              <tr key={c.redemptionId} className="text-ok"><td className="py-2 pr-3">Coupon {c.code}{c.extraDays ? ` · +${c.extraDays} free days` : ""}{c.upgradePlan ? ` · upgraded to ${c.upgradePlan}` : ""}</td><td className="py-2 text-right tabular-nums">{c.discount > 0 ? `− ${formatINR(c.discount)}` : "—"}</td></tr>
            ))}
            <tr className="border-t border-line"><td className="py-2.5 pr-3 text-muted">Taxable amount</td><td className="py-2.5 text-right tabular-nums">{formatINR(p.amount)}</td></tr>
            <tr><td className="py-2.5 pr-3 text-muted">GST {Number(p.gst_percent)}%</td><td className="py-2.5 text-right tabular-nums">{formatINR(gstAmt)}</td></tr>
            <tr className="border-t-2 border-ink"><td className="py-3 pr-3 font-semibold">Total paid</td><td className="py-3 text-right font-display text-xl font-bold tabular-nums">{formatINR(p.total)}</td></tr>
          </tbody>
        </table>
        <p className="mt-6 text-[11.5px] text-faint">This is a payment receipt for your Sky Brand plan. Keep it for your records. Questions? Open Plan & billing and chat with our billing team.</p>
      </article>
    </div>
  );
}

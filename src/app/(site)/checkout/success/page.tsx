import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { CheckCircle2, MapPin, Package, Rocket } from "lucide-react";
import { getSession } from "@/lib/session";
import { getOrderByCode, getOrderItems, getStatusLog } from "@/features/orders/queries";
import { StatusTimeline } from "@/features/orders/components/StatusTimeline";
import { Celebrate } from "@/features/shop/components/Celebrate";
import { ButtonLink } from "@/components/ui/Button";
import { Img } from "@/components/ui/Bits";
import { formatINR } from "@/lib/format";
import { media } from "@/lib/media";

export const metadata: Metadata = { title: "Order placed" };

export default async function SuccessPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const code = ((await searchParams).code ?? "").toUpperCase();
  const [session, jar] = await Promise.all([getSession(), cookies()]);
  const order = code ? await getOrderByCode(code) : null;
  // Only show details to the person who placed it (same browser) or the signed-in owner.
  const canSee = Boolean(order && (jar.get("sky_last_order")?.value === order.code || (session?.role === "customer" && order.client_id === session.uid)));
  const [items, log] = order && canSee ? await Promise.all([getOrderItems(order.id), getStatusLog(order.id)]) : [[], []];
  const first = (order?.customer_name ?? "").split(" ")[0];

  return (
    <section className="wrap py-8 sm:py-14">
      <Celebrate />
      <div className="mx-auto max-w-3xl">
        <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-10">
          <div className="absolute -right-24 -top-24 size-72 rounded-full bg-brand/40 blur-[90px]" />
          <div className="absolute -bottom-24 -left-10 size-72 rounded-full bg-glow/20 blur-[90px]" />
          <div className="relative">
            <span className="grid size-14 place-items-center rounded-2xl bg-ok text-white shadow-[0_0_0_8px_rgb(18_183_106/0.2)]">
              <CheckCircle2 className="size-7" />
            </span>
            <p className="eyebrow mt-6 text-glow">Step 3 of 3 · Confirmed</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold leading-tight tracking-[-0.03em] sm:text-5xl">
              Thank you{first ? `, ${first}` : ""}! <span className="font-serif font-normal italic text-gradient">It&apos;s on its way.</span>
            </h1>
            <p className="mt-3 text-[15px] text-white/70">
              Order <b className="font-mono text-white">{code || "—"}</b> is placed.
              {canSee && order ? ` We've sent the details to ${order.customer_email}.` : " Keep this number to track your delivery."}
            </p>
            {canSee && order && (
              <div className="mt-8 rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
                <StatusTimeline status={order.status} placedAt={order.date_created} log={log} dark />
              </div>
            )}
          </div>
        </div>

        {canSee && order && (
          <div className="mt-6 grid gap-6 sm:grid-cols-[1.3fr_1fr]">
            <div className="rounded-3xl border border-line p-5">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Package className="size-5 text-brand" /> What you ordered</h2>
              <ul className="mt-4 space-y-3">
                {items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3">
                    <span className="size-14 shrink-0 overflow-hidden rounded-xl bg-mist">
                      <Img src={i.image_path ?? ""} alt="" className="size-full" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 text-sm font-semibold">{i.product_name}</span>
                      <span className="text-[12px] text-muted">Qty {i.quantity} · {i.seller_name}</span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums">{formatINR(i.total)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex justify-between border-t border-dashed border-line pt-4">
                <span className="font-semibold">Total {order.payment_method === "cod" ? "to pay on delivery" : "paid"}</span>
                <span className="font-display text-xl font-extrabold">{formatINR(order.total_amount)}</span>
              </div>
            </div>
            <div className="space-y-4">
              <div className="rounded-3xl border border-line p-5">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold"><MapPin className="size-5 text-brand" /> Delivering to</h2>
                <p className="mt-2 text-sm font-semibold">{order.recipient_name}</p>
                <p className="text-[13px] leading-relaxed text-muted">{order.delivery_address}</p>
                <p className="mt-1 text-[13px] text-muted">{order.recipient_phone}</p>
                {order.notes && <p className="mt-3 rounded-xl bg-mist px-3 py-2 text-[12px] text-muted">{order.notes}</p>}
              </div>
              <div className="flex flex-col gap-2">
                <ButtonLink href={session?.role === "customer" ? `/account/orders/${order.code}` : "/track"} variant="dark" arrow>Track this order</ButtonLink>
                <ButtonLink href="/shop" variant="outline">Continue shopping</ButtonLink>
              </div>
            </div>
          </div>
        )}

        {!canSee && (
          <div className="mt-6 flex flex-wrap gap-2">
            <ButtonLink href="/track" variant="dark" arrow>Track an order</ButtonLink>
            <ButtonLink href="/shop" variant="outline">Continue shopping</ButtonLink>
          </div>
        )}

        <Link href="/start" className="group relative mt-8 flex items-center gap-5 overflow-hidden rounded-3xl bg-gradient-to-r from-brand to-brand-700 p-5 text-white sm:p-6">
          <Img src={media.banner.entrepreneur} alt="" className="absolute inset-y-0 right-0 hidden h-full w-1/2 opacity-30 transition duration-700 group-hover:scale-105 sm:block" />
          <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15"><Rocket className="size-6" /></span>
          <span className="relative">
            <span className="block font-display text-lg font-bold">Love shopping here? Sell here too.</span>
            <span className="text-[13px] text-white/80">Turn your idea into a storefront tonight — 2 months free.</span>
          </span>
        </Link>
      </div>
    </section>
  );
}

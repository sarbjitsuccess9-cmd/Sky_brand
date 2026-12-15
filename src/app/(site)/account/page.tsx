import type { Metadata } from "next";
import { AdSlot } from "@/features/ads/components/AdSlot";
import Link from "next/link";
import { ChevronRight, Package, ShoppingBag, Truck, Wallet } from "lucide-react";
import { requireRole } from "@/lib/session";
import { customerOrderStats, listCustomerOrders } from "@/features/orders/queries";
import { statusLabel, statusTone } from "@/features/orders/status";
import { Badge, EmptyState, Img } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { formatDate, formatINR } from "@/lib/format";
import { media } from "@/lib/media";
import { MarketCard } from "@/features/market/components/MarketCard";

export const metadata: Metadata = { title: "My orders" };

export default async function AccountPage() {
  const session = await requireRole("customer", "/account");
  const [orders, stats] = await Promise.all([listCustomerOrders(session.uid), customerOrderStats(session.uid)]);
  const first = session.name.split(" ")[0];

  return (
    <div className="space-y-8">
      <AdSlot slot="panel_account" />
      <section className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8">
        <Img src={media.hero.shopping} alt="" className="absolute inset-0 size-full opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-transparent" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="eyebrow text-glow">Your account</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
              Hello, {first}. <span className="font-serif font-normal italic text-gradient">Good to see you.</span>
            </h1>
            <p className="mt-1 text-[14px] text-white/60">{session.email}</p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[
              [Package, "Orders", String(stats?.orders ?? 0)],
              [Truck, "On the way", String(stats?.active ?? 0)],
              [Wallet, "Spent", formatINR(stats?.spent ?? 0)],
            ].map(([Icon, label, value]) => {
              const I = Icon as typeof Package;
              return (
                <div key={label as string} className="glass rounded-2xl px-4 py-3">
                  <I className="size-4 text-glow" />
                  <p className="mt-2 font-display text-xl font-bold tabular-nums sm:text-2xl">{value as string}</p>
                  <p className="text-[11px] text-white/60">{label as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <MarketCard panel="customer" />

      <section>
        <h2 className="mb-4 font-display text-2xl font-bold tracking-tight">Your orders</h2>
        {orders.length ? (
          <ul className="space-y-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.code}`} className="group flex items-center gap-4 rounded-3xl border border-line bg-white p-3.5 transition hover:border-ink/20 hover:shadow-card sm:p-4">
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-mist sm:size-20">
                    <Img src={o.first_image ?? ""} alt="" className="size-full" />
                    {o.item_count > 1 && <span className="absolute bottom-1 right-1 rounded-md bg-ink/80 px-1.5 text-[10px] font-bold text-white">+{o.item_count - 1}</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-semibold">{o.code}</span>
                      <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                    </span>
                    <span className="mt-1 line-clamp-1 block text-sm font-medium">{o.first_name}{o.item_count > 1 ? ` and ${o.item_count - 1} more` : ""}</span>
                    <span className="text-[12px] text-muted">{formatDate(o.date_created)} · {o.payment_method === "cod" ? "Cash on Delivery" : "Paid online"}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-lg font-bold tabular-nums">{formatINR(o.total_amount)}</span>
                    <ChevronRight className="ml-auto size-5 text-faint transition group-hover:translate-x-1 group-hover:text-ink" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<ShoppingBag className="size-6" />}
            title="No orders yet"
            body="When you place an order it'll show up here with live tracking."
            action={<ButtonLink href="/shop/deals" arrow>Find today&apos;s deals</ButtonLink>}
          />
        )}
      </section>
    </div>
  );
}

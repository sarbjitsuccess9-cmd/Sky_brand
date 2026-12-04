import { BadgePercent, CalendarDays } from "lucide-react";
import { Badge as EngineBadge } from "@/components/ui/Bits";
import { Badge as SellerBadge, Card as SellerCard, EmptyState } from "@/features/seller/ui/kit";
import { Panel } from "@/features/engine/shared/ui";
import { formatDate, toNumber } from "@/lib/format";
import { resolveImage } from "@/lib/media";
import { categoryNames, eligibleProducts, listOpenSales, ownerEntries } from "../queries";
import { parseCategoryIds, saleIsLive, type Sale, type SaleOwner } from "../types";
import { JoinRow, WithdrawButton } from "./SaleClient";

const STATUS = { pending: "Waiting for approval", approved: "In the sale", rejected: "Not accepted" } as const;
const SELLER_TONE = { pending: "warning", approved: "success", rejected: "danger" } as const;
const ENGINE_TONE = { pending: "gold", approved: "ok", rejected: "sale" } as const;

/** The opt-in board for one owner. Used by /engine/sales (variant "engine") and /seller/sales (variant "seller"). */
export async function SalesBoard({ owner, variant }: { owner: SaleOwner; variant: "engine" | "seller" }) {
  const [sales, entries] = await Promise.all([listOpenSales(), ownerEntries(owner)]);
  if (!sales.length) {
    const empty = <p className="py-10 text-center text-[14px] opacity-70">No sales are open for entries right now — we&apos;ll announce the next one here.</p>;
    return variant === "seller" ? <SellerCard><EmptyState icon={<BadgePercent className="size-6" />} title="No upcoming sales yet" body="When Sky Brand plans the next sale, it will show up here with its rules." /></SellerCard> : <Panel>{empty}</Panel>;
  }
  return (
    <div className="space-y-5">
      {await Promise.all(sales.map((s) => <SaleBlock key={s.id} sale={s} owner={owner} variant={variant} entries={entries.filter((e) => e.sale_id === s.id)} />))}
    </div>
  );
}

async function SaleBlock({ sale, owner, variant, entries }: { sale: Sale; owner: SaleOwner; variant: "engine" | "seller"; entries: Awaited<ReturnType<typeof ownerEntries>> }) {
  const [products, cats] = await Promise.all([eligibleProducts(owner, sale), categoryNames(parseCategoryIds(sale.category_ids))]);
  const live = saleIsLive(sale);
  const when = `${formatDate(sale.starts_at, { day: "numeric", month: "short" })} – ${formatDate(sale.ends_at, { day: "numeric", month: "short", year: "numeric" })}`;
  const body = (
    <div className="space-y-4">
      {sale.banner_image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={resolveImage(sale.banner_image)} alt="" className="h-36 w-full rounded-2xl object-cover" />
      )}
      {sale.description && <p className="text-[13.5px] opacity-80">{sale.description}</p>}
      <ul className="flex flex-wrap gap-2 text-[12.5px]">
        <li className="rounded-full bg-black/5 px-3 py-1 dark:bg-white/10">At least {sale.min_discount}% off</li>
        <li className="rounded-full bg-black/5 px-3 py-1 dark:bg-white/10">{cats.length ? cats.join(", ") : "Every category"}</li>
        <li className="rounded-full bg-black/5 px-3 py-1 dark:bg-white/10">{sale.auto_approve ? "Approved instantly" : "Approved by our team"}</li>
      </ul>

      {entries.length > 0 && (
        <div>
          <h3 className="mb-1 text-[13px] font-bold">Your products in this sale</h3>
          <ul className="divide-y divide-black/5 dark:divide-white/10">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={resolveImage(e.image_path)} alt="" className="size-11 rounded-xl bg-black/5 object-cover" loading="lazy" />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-[13.5px] font-semibold">{e.product_name}</p>
                  <p className="text-[12px] opacity-70">₹{toNumber(e.price)} → <b>₹{toNumber(e.sale_price)}</b>{e.note ? ` · ${e.note}` : ""}</p>
                </div>
                {variant === "seller" ? <SellerBadge tone={SELLER_TONE[e.status]}>{STATUS[e.status]}</SellerBadge> : <EngineBadge tone={ENGINE_TONE[e.status]}>{STATUS[e.status]}</EngineBadge>}
                <WithdrawButton entryId={e.id} variant={variant} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <details className="rounded-2xl border border-black/10 px-4 py-2 dark:border-white/10" open={entries.length === 0}>
        <summary className="cursor-pointer py-1.5 text-[13.5px] font-bold">Add products to this sale · {products.length} eligible</summary>
        {products.length === 0 ? (
          <p className="py-3 text-[13px] opacity-70">Nothing left to add — products must be live and in the sale&apos;s categories.</p>
        ) : (
          <div className="divide-y divide-black/5 dark:divide-white/10">
            {products.map((p) => (
              <JoinRow key={p.id} saleId={sale.id} variant={variant} suggested={Math.floor(toNumber(p.price) * (1 - sale.min_discount / 100))} product={{ id: p.id, name: p.name, price: String(toNumber(p.price)), image: resolveImage(p.image_path) }} />
            ))}
          </div>
        )}
      </details>
    </div>
  );
  const title = (
    <span className="flex flex-wrap items-center gap-2">
      {sale.name}
      {variant === "seller" ? <SellerBadge tone={live ? "success" : "info"}>{live ? "Live now" : "Upcoming"}</SellerBadge> : <EngineBadge tone={live ? "ok" : "brand"}>{live ? "Live now" : "Upcoming"}</EngineBadge>}
    </span>
  );
  const sub = (<span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" /> {when}{sale.tagline ? ` · ${sale.tagline}` : ""}</span>);
  return variant === "seller" ? (
    <SellerCard title={title} subtitle={sub}>{body}</SellerCard>
  ) : (
    <Panel title={undefined} bodyClass="space-y-0">
      <div className="mb-4">
        <h2 className="font-display text-[18px] font-bold tracking-tight">{title}</h2>
        <p className="mt-0.5 text-[13px] text-muted">{sub}</p>
      </div>
      {body}
    </Panel>
  );
}

import "server-only";
import { env } from "@/lib/env";
import { discountPercent, idSlug, toNumber } from "@/lib/format";
import { resolveImage } from "@/lib/media";
import type { ProductCardData, ProductDetail, Banner, Category } from "@/features/catalog/queries";
import type { OrderRow, OrderItemRow, OrderListRow } from "@/features/orders/queries";
import { ORDER_STATUS, statusLabel, statusTone, type OrderStatus } from "@/features/orders/status";

// Wire shapes of /api/v1. Stable on purpose: native apps in the wild cannot be hot-fixed, so only ADD fields, never rename or remove.
/** Relative media paths → absolute URLs (the native app may not be served from the same origin). */
export const abs = (p: string | null | undefined): string => {
  const v = resolveImage(p);
  return /^https?:|^data:/i.test(v) ? v : `${env.appUrl}${v}`;
};

export const productCard = (p: ProductCardData) => {
  const price = toNumber(p.price);
  const mrp = toNumber(p.reg_price) || price;
  const slug = idSlug(p.id, p.name);
  return {
    id: p.id,
    slug,
    path: `/shop/p/${slug}`,
    name: p.name,
    headline: p.headline ?? "",
    price,
    mrp: mrp > price ? mrp : price,
    discount_percent: discountPercent(price, mrp),
    image: abs(p.image_path),
    rating: toNumber(p.rating),
    reviews: Number(p.review_count) || 0,
    stock: toNumber(p.stock),
    category: p.category_id ? { id: p.category_id, name: p.category_name ?? "" } : null,
    seller: { name: p.seller_name, slug: p.seller_slug },
    free_delivery: Boolean(Number(p.delivery_free)),
    channel: p.channel ?? "retail",
    tags: p.tags ? String(p.tags).split(",").map((t) => t.trim()).filter(Boolean) : [],
  };
};

export const productDetail = (p: ProductDetail) => ({
  ...productCard(p),
  description: p.description ?? "",
  sku: p.sku ?? "",
  pack_info: p.pack_info ?? "",
  warranty: p.warranty ?? "",
  images: p.images.map(abs),
  seller_city: p.seller_city,
});

export const bannerDto = (b: Banner) => ({ id: b.id, zone: b.zone, image: abs(b.image_path), eyebrow: b.eyebrow, title: b.title, subtitle: b.subtitle, link: b.link });
export const categoryDto = (c: Category) => ({ id: c.id, name: c.name, description: c.description, image: abs(c.image), product_count: Number(c.product_count) || 0 });

export const orderStatusDto = (s: number) => ({ code: s, label: statusLabel(s), tone: statusTone(s) });

export const orderListDto = (o: OrderListRow) => ({
  code: o.code,
  status: orderStatusDto(o.status),
  total: toNumber(o.total_amount),
  items: Number(o.item_count) || 0,
  first_item: o.first_name,
  image: abs(o.first_image),
  placed_at: o.date_created,
  payment: { method: o.payment_method, status: o.payment_status },
  path: `/account/orders/${o.code}`,
});

export const orderItemDto = (i: OrderItemRow) => ({
  product_id: i.product_id,
  name: i.product_name,
  quantity: i.quantity,
  price: toNumber(i.price),
  total: toNumber(i.total),
  image: abs(i.image_path),
  seller: i.seller_name,
});

export const orderDetailDto = (o: OrderRow) => ({
  code: o.code,
  status: orderStatusDto(o.status),
  total: toNumber(o.total_amount),
  placed_at: o.date_created,
  updated_at: o.date_updated,
  payment: { method: o.payment_method, status: o.payment_status },
  tracking_id: o.tracking_id,
  address: { name: o.recipient_name, phone: o.recipient_phone, text: o.delivery_address },
  notes: o.notes,
  path: `/account/orders/${o.code}`,
});

/** The happy path shown as a progress bar in the app (cancelled/returned are branches, not steps). */
export const ORDER_STEPS = [0, 1, 2, 3, 4].map((s) => ({ code: s, label: ORDER_STATUS[s as OrderStatus].label }));

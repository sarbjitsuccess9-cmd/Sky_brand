import { getOrderByCode, getOrderItems, listOrderShipping } from "@/features/orders/queries";
import { orderDetailDto, orderItemDto } from "@/features/appsupport/dto";
import { OPTIONS, notFound, route } from "../../_lib/http";

export { OPTIONS };
// GET /api/v1/orders/SKY123 — own orders only (another shopper's code answers 404, never 403).
export const GET = route<{ code: string }>({ auth: ["customer"] }, async ({ session, params }) => {
  const o = await getOrderByCode(params.code);
  if (!o || o.client_id !== session!.uid) throw notFound("That order");
  const [items, parcels] = await Promise.all([getOrderItems(o.id), listOrderShipping(o.id).catch(() => [])]);
  return { data: { ...orderDetailDto(o), items: items.map(orderItemDto), parcels: parcels.map((p) => ({ seller: p.seller_name, items_total: p.items_total, charge: p.charge, eta_days: p.eta_days })) } };
});

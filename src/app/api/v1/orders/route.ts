import { customerOrderStats, listCustomerOrders } from "@/features/orders/queries";
import { orderListDto } from "@/features/appsupport/dto";
import { OPTIONS, pageMeta, paging, route } from "../_lib/http";

export { OPTIONS };
// GET /api/v1/orders?page=&limit= — the signed-in shopper's orders, newest first.
export const GET = route({ auth: ["customer"] }, async ({ session, url }) => {
  const pg = paging(url, 20, 50);
  const [all, stats] = await Promise.all([listCustomerOrders(session!.uid), customerOrderStats(session!.uid)]);
  return { data: all.slice(pg.offset, pg.offset + pg.limit).map(orderListDto), meta: { ...pageMeta(pg, all.length), active: Number(stats?.active ?? 0) } };
});

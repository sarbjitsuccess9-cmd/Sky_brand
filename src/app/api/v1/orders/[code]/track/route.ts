import { getOrderByCode, getStatusLog } from "@/features/orders/queries";
import { ORDER_STEPS, orderStatusDto } from "@/features/appsupport/dto";
import { OPTIONS, notFound, route } from "../../../_lib/http";

export { OPTIONS };
// GET /api/v1/orders/SKY123/track — progress steps + the status log, for the tracking screen.
export const GET = route<{ code: string }>({ auth: ["customer"] }, async ({ session, params }) => {
  const o = await getOrderByCode(params.code);
  if (!o || o.client_id !== session!.uid) throw notFound("That order");
  const log = await getStatusLog(o.id);
  return {
    data: {
      code: o.code,
      status: orderStatusDto(o.status),
      tracking_id: o.tracking_id,
      steps: ORDER_STEPS.map((s) => ({ ...s, done: o.status < 5 ? o.status >= s.code : false })),
      history: log.map((l) => ({ status: l.status, note: l.notes, at: l.date_created })),
    },
  };
});

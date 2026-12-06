import { getProduct, getReviews } from "@/features/catalog/queries";
import { productDetail } from "@/features/appsupport/dto";
import { OPTIONS, intParam, notFound, route } from "../../_lib/http";

export { OPTIONS };
// GET /api/v1/products/12 (a slug like 12-blue-shirt works too) — detail + latest reviews.
export const GET = route<{ id: string }>({ cache: "public", maxAge: 30 }, async ({ params }) => {
  const p = await getProduct(intParam(params.id.split("-")[0], "product id"));
  if (!p) throw notFound("That product");
  const reviews = await getReviews(p.id, 10).catch(() => []);
  return { data: { ...productDetail(p), reviews: reviews.map((r) => ({ id: r.id, name: r.name, rating: r.rating, title: r.title, text: r.review, verified: Boolean(r.verified_purchase), created_at: r.created_at })) } };
});

import { countProducts, listProducts, type ProductFilters } from "@/features/catalog/queries";
import { productCard } from "@/features/appsupport/dto";
import { OPTIONS, pageMeta, paging, route } from "../_lib/http";

export { OPTIONS };
const SORTS = ["popular", "new", "price_asc", "price_desc", "discount", "rating"] as const;
const FLAGS = ["trending", "featured", "spotlight", "deals"] as const;
const num = (v: string | null) => (v && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : undefined);

// GET /api/v1/products?q=&category=&sort=&flag=&min_price=&max_price=&page=&limit=
export const GET = route({ cache: "public", maxAge: 30 }, async ({ url }) => {
  const q = url.searchParams;
  const pg = paging(url);
  const sort = q.get("sort");
  const flag = q.get("flag");
  const f: ProductFilters = {
    search: q.get("q")?.trim().slice(0, 80) || undefined,
    categoryId: num(q.get("category")) || undefined,
    sort: (SORTS as readonly string[]).includes(sort ?? "") ? (sort as ProductFilters["sort"]) : undefined,
    flag: (FLAGS as readonly string[]).includes(flag ?? "") ? (flag as ProductFilters["flag"]) : undefined,
    minPrice: num(q.get("min_price")),
    maxPrice: num(q.get("max_price")),
  };
  const [items, total] = await Promise.all([listProducts({ ...f, limit: pg.limit, offset: pg.offset }), countProducts(f)]);
  return { data: items.map(productCard), meta: pageMeta(pg, total) };
});

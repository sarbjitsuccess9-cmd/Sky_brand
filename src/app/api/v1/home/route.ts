import { getBanners, listCategories, listProducts } from "@/features/catalog/queries";
import { getAppConfig } from "@/features/appConfig/queries";
import { bannerDto, categoryDto, productCard } from "@/features/appsupport/dto";
import { OPTIONS, route } from "../_lib/http";

export { OPTIONS };
const safe = <T,>(p: Promise<T>, d: T) => p.catch(() => d);

// GET /api/v1/home — one call for the app's home screen.
export const GET = route({ cache: "public", maxAge: 60 }, async () => {
  const [cfg, hero, spotlight, cats, trending, deals, featured] = await Promise.all([
    getAppConfig(),
    safe(getBanners("hero"), []),
    safe(getBanners("spotlight"), []),
    safe(listCategories(), []),
    safe(listProducts({ flag: "trending", limit: 10 }), []),
    safe(listProducts({ flag: "deals", limit: 10 }), []),
    safe(listProducts({ flag: "featured", limit: 10 }), []),
  ]);
  return {
    data: {
      announcement: cfg.announcement.on ? cfg.announcement : null,
      hero: hero.map(bannerDto),
      spotlight: spotlight.map(bannerDto),
      categories: cats.slice(0, 16).map(categoryDto),
      trending: trending.map(productCard),
      deals: deals.map(productCard),
      featured: featured.map(productCard),
    },
  };
});

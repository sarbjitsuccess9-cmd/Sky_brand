import { listCourses } from "@/features/learn/queries";
import { abs } from "@/features/appsupport/dto";
import { OPTIONS, route } from "../_lib/http";

export { OPTIONS };
// GET /api/v1/courses?track= — Sky Academy listing. Webinars have no module yet, so there is no /webinars endpoint.
export const GET = route({ cache: "public", maxAge: 120 }, async ({ url }) => {
  const track = url.searchParams.get("track")?.slice(0, 60) || undefined;
  const rows = await listCourses({ track, limit: 60 });
  return {
    data: rows.map((c) => ({ slug: c.slug, title: c.title, summary: c.summary, image: abs(c.thumbnail), price: c.price, compare_price: c.compare_price, free: c.price === 0, lessons: c.lessons, minutes: c.minutes, learners: c.learners, track: c.track, path: `/learn/${c.slug}` })),
    meta: { total: rows.length },
  };
});

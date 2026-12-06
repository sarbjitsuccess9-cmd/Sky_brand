import { getCourse, getLessons } from "@/features/learn/queries";
import { abs } from "@/features/appsupport/dto";
import { OPTIONS, notFound, route } from "../../_lib/http";

export { OPTIONS };
// GET /api/v1/courses/<slug> — public course summary + lesson titles (lesson content stays behind enrolment on the site).
export const GET = route<{ slug: string }>({ cache: "public", maxAge: 120 }, async ({ params }) => {
  const c = await getCourse(params.slug);
  if (!c) throw notFound("That course");
  const lessons = await getLessons(c).catch(() => []);
  return {
    data: {
      slug: c.slug, title: c.title, image: abs(c.thumbnail), summary: c.summary, price: c.price, compare_price: c.compare_price, free: c.price === 0,
      outcomes: c.outcomes, path: `/learn/${c.slug}`,
      lessons: lessons.map((l) => ({ title: (l as { title?: string }).title ?? "", minutes: (l as { minutes?: number }).minutes ?? null })),
    },
  };
});

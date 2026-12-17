import { OPTIONS, route, notFound } from "../_lib/http";
import { getRushWindows, getSettings, getSlice, itemFor, upcoming } from "@/features/occasions/queries";
import { activeOn } from "@/features/occasions/calendar";

export { OPTIONS };

// GET /api/v1/occasions — what the app needs to dress itself for the day. Nothing personal, so it is publicly cacheable.
//   data.today        the date in IST (or the configured offset)
//   data.settings     which parts are switched on (logo, banner, splash, icons, rush)
//   data.active       occasions inside their window today, each with `icon` (PNG for the day's app badge) and `logo` flag
//   data.upcoming     the next observances (name, slug, dates, motif, tone) for a calendar card
//   data.rush         enabled rush-hour windows (minutes from midnight in the configured offset; evaluate with the device clock)
// GET /api/v1/occasions?slug=diwali — one occasion (current or next observance), used by the "?occasion=" preview.
export const GET = route({ cache: "public", maxAge: 60 }, async ({ url }) => {
  const slug = url.searchParams.get("slug");
  if (slug) {
    const item = await itemFor(slug.replace(/[^a-z0-9-]/gi, "").slice(0, 60));
    if (!item) throw notFound("That occasion");
    return { data: { item } };
  }
  const [slice, st, next, rush] = await Promise.all([getSlice(), getSettings(), upcoming({ limit: 8 }), getRushWindows(true)]);
  const active = activeOn(slice.items, slice.today).map((i) => ({ ...i, icon: i.app && st.icons ? `/api/occasions/icon/${i.motif}?size=192` : null }));
  return {
    data: {
      today: slice.today,
      settings: st,
      active,
      upcoming: next.map((e) => ({ slug: e.occ.slug, name: e.occ.name, motif: e.occ.motif, tone: e.occ.tone, start: e.start, end: e.end, in_days: e.days })),
      rush: st.rush ? rush.map(({ enabled: _e, ...w }) => w) : [],
    },
  };
});

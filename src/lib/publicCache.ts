import "server-only";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { one } from "./db";
import { idSlug } from "./format";

/**
 * Public pages (home, /you, product pages, blog, FAQ, compare, legal, business types…) are generated once and shared (ISR). They refresh on a
 * timer (the `revalidate` export of each page) AND right away when something they show is edited: call one of these from the admin /
 * engine / seller action that wrote the data, after the write succeeded. Each call only marks cached pages stale; the next visitor
 * triggers the rebuild (stale pages keep being served while it runs), so calling them often is cheap.
 *
 *   publicChanged("site")      header / footer / categories / app settings → every public page
 *   publicChanged("home")      banners, featured, trending, home blocks
 *   publicChanged("business")  business-type directory (/business, /business/[slug], sectors)
 *   publicChanged("content")   FAQ, legal, about, compare, local (/in) — editable pages
 *   revalidateProduct(id)      that product's page (lists and the home page catch up on their timers)
 */
export type PublicArea = "site" | "home" | "business" | "content";

export function publicChanged(area: PublicArea) {
  try {
    if (area === "site") revalidatePath("/", "layout");
    else if (area === "home") revalidatePath("/");
    else if (area === "business") {
      revalidatePath("/business/[slug]", "page");
      revalidatePath("/business/sector/[slug]", "page");
    } else {
      for (const p of ["/about", "/what-we-provide", "/faq", "/compare", "/legal", "/pricing", "/why-sky-brand", "/insights", "/services"]) revalidatePath(p);
      for (const p of ["/faq/[category]", "/compare/[competitor]", "/legal/[slug]", "/in/[[...slug]]", "/insights/[topic]", "/services/[slug]"]) revalidatePath(p, "page");
    }
  } catch {
    /* called outside a request (scripts): nothing cached to refresh */
  }
}

/** A product changed (price, stock, text, images, hidden, deleted). `name` saves a lookup when the caller has it. */
export async function revalidateProduct(id: number, name?: string | null) {
  try {
    let n = name;
    if (!n) n = (await one<{ name: string }>("SELECT name FROM product_list WHERE id = ?", [id]))?.name ?? null;
    if (n) revalidatePath(`/shop/p/${idSlug(id, n)}`);
  } catch {
    /* outside a request, or product gone */
  }
}

/**
 * Call at the top of the public layout. While `next build` prerenders the cached pages it needs the database; when none is reachable
 * (e.g. a Docker build stage) this turns those pages into render-on-request pages instead of failing the build. With a database present
 * at build time (or at runtime, where this does nothing) nothing changes: pages are prerendered / cached as usual.
 */
export async function dynamicIfNoDb() {
  if (process.env.NEXT_PHASE !== "phase-production-build") return;
  try {
    await one("SELECT 1 AS ok");
  } catch {
    await connection();
  }
}

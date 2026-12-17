import type { IntentId } from "./types";

/**
 * Home sections carry `data-sec="<key>"`; the home column is a flex column, so a CSS `order` is all it takes to move a section up.
 * For each intent, the sections listed here are pulled right under the hero + "For you" band, in this order. Everything else keeps its
 * normal position. Pure CSS keyed off `html[data-intent]` — the server HTML is identical for every visitor (ISR-safe).
 */
export const SECTION_ORDER: Record<IntentId, string[]> = {
  // keys: home → hero foryou deals categories tiers trending b2b entrepreneur creator purpose duo businesses stats help stories education
  //       /you → steps stage personas build duo plans live school
  buyer: ["deals", "categories", "tiers", "trending", "live"],
  b2b: ["b2b", "categories", "tiers", "stats", "plans", "live"],
  seller: ["entrepreneur", "b2b", "stats", "help", "plans", "live"],
  start: ["businesses", "entrepreneur", "purpose", "help", "stories", "build", "plans", "steps"],
  learn: ["education", "purpose", "help", "stories", "school", "build"],
  services: ["help", "entrepreneur", "stats", "stories", "duo", "plans"],
  ideas: ["businesses", "purpose", "duo", "entrepreneur", "stories", "build", "plans"],
  creator: ["creator", "stats", "entrepreneur", "stories", "live"],
};

/** Header nav links (data-nav) lifted for each intent. */
export const NAV_EMPHASIS: Record<IntentId, string[]> = {
  buyer: ["deals", "products"],
  b2b: ["b2b", "products"],
  seller: ["plans", "b2b"],
  start: ["business", "plans", "ideas"],
  learn: ["learn", "webinars"],
  services: ["services", "experts"],
  ideas: ["ideas", "business"],
  creator: ["stores"],
};

const HERO = -100;
const FORYOU = -90;

/** CSS emitted once in the site layout (same string for everyone). */
export function orderCss(): string {
  let css = `[data-sec="hero"]{order:${HERO}}[data-sec="foryou"]{order:${FORYOU}}`;
  for (const [id, keys] of Object.entries(SECTION_ORDER)) {
    keys.forEach((k, i) => {
      css += `html[data-intent="${id}"] [data-sec="${k}"]{order:${-50 + i}}`;
    });
  }
  for (const [id, keys] of Object.entries(NAV_EMPHASIS)) {
    css += keys.map((k) => `html[data-intent="${id}"] [data-nav="${k}"]:not([data-testid])`).join(",") + `{color:var(--color-brand);background:var(--color-brand-50);}`;
  }
  // "For you" panels: only the one for the current intent is visible; the neutral chooser shows when no intent is set.
  css += `[data-for]{display:none}html:not([data-intent]) [data-for="none"]{display:block}`;
  for (const id of Object.keys(SECTION_ORDER)) css += `html[data-intent="${id}"] [data-for="${id}"]{display:block}`;
  css += `html[data-intent] [data-for-hide]{display:none}`;
  return css;
}

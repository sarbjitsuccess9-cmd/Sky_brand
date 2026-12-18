# Progressive loading — first screen first, the rest in priority order

Goal: on slow phones the visitor sees (and can use) the first screen immediately; everything below is prepared in the background, nearest section first.

| Layer | What happens | Where |
|---|---|---|
| Server HTML | Public pages are ISR: the whole page is already in the first response, so search engines and agents see everything. | `export const revalidate`, docs/perf/FRONTEND.md |
| Paint work | Sections below the first screen use `content-visibility: auto` — the browser skips layout and paint for them until they are near the viewport. Home excludes `hero`, `foryou`, `trust`. Add `class="cv"` to any long block that starts below the fold on other pages. | `globals.css` (`.ix-col > …`, `.cv`) |
| Scroll animation | `Reveal` is pure CSS (`animation-timeline: view()`), rendered in the server HTML and visible without JavaScript. It no longer pulls the motion library into pages. | `components/motion/Reveal.tsx` |
| Main thread | Smooth scrolling (Lenis) loads its code on demand when the browser is idle, and is skipped on touch screens, ≤4 GB / ≤4 cores, data-saver and reduced-motion. | `components/motion/Motion.tsx` `SmoothScroll` |
| Third parties | Google Analytics / Tag Manager inject themselves after the `load` event and an idle callback; the `dataLayer` stub is instant so no event is lost. Razorpay loads only on the pay button. | `features/seo/jsonld.tsx` `SeoHead` |
| Images and video | First hero image `fetchpriority=high`; every other `Img` is `loading=lazy decoding=async`; `LazyVideo` downloads 400 px before it is visible. | `Bits.tsx`, `LazyVideo.tsx` |
| Panels | Engine, Seller, Admin, Account, Network, Franchise and Pro have `loading.tsx` → the sidebar/header render first and the page content streams in behind a skeleton. Public ISR pages deliberately have **no** `loading.tsx` (a streamed shell would turn a 404 into a 200). | `components/ui/PanelSkeleton.tsx`, `*/loading.tsx` |

Measured (Chromium, 4× CPU throttle, home): first contentful paint ≈ 430 ms on a 390 px phone; no console errors; sections render correctly while scrolling.

Rule of thumb for new pages: server-render the content, keep client islands small and below the fold, add `cv` to long lists, never put a `loading.tsx` on a public indexable route.

## "Still loading" screen (20 s)
`src/components/ui/SlowLoader.tsx` (rendered first in the root layout): if the first page load, or a panel skeleton (`PanelSkeleton` → `SlowLoadHook`), keeps someone waiting more than 20 seconds, a full-screen card shows the Sky Brand animation (`public/media/brand/loading.mp4`, ~650 KB, 540×716, no audio, poster `loading-poster.webp`) with the word "Loading…" and a "Hide this" link. On phones (under 640px) the clip fills the whole screen (cover) with the text over a fade at the bottom; from 640px up it is a centred card. Nothing is downloaded before that moment (`preload="none"`, the `src` is added when the screen opens). `window.skySlow.start()/stop()` are counted; the first load stops on the window `load` event. Reduced-motion visitors get the poster, not the video. To change the delay edit `SLOW_AFTER_MS`; to change the clip, replace the two files (keep the paths).
Public routes still have no `loading.tsx`, so soft navigations between public pages are covered only by the first-load timer.

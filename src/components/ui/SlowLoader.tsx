/**
 * "Still loading" screen. If something keeps the visitor waiting for more than 20 seconds (a slow first load, or a panel page that
 * is still fetching), a full-screen card with the Sky Brand animation and the word "Loading" appears. Before that, nothing is shown
 * and nothing is downloaded: the video (about 650 KB) is only requested at the moment the screen opens.
 *
 *   window.skySlow.start() / .stop()   — counted; the screen shows 20 s after the first start() and hides when every start() has a stop()
 *   The first page load starts it by itself and stops on the window "load" event. Panel skeletons start/stop it (SlowLoadHook).
 *
 * Plain markup + a tiny inline script (no framework code) so it still works when hydration is the slow part.
 */
export const SLOW_AFTER_MS = 20000;

const SCRIPT = `(function(){var el=document.getElementById("sky-slow");if(!el)return;var v=el.querySelector("video"),n=0,t=0,open=false,
reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
function show(){if(!n)return;open=true;el.classList.remove("hidden");el.classList.add("flex");
if(v&&!reduce){if(!v.getAttribute("src"))v.setAttribute("src",v.getAttribute("data-src"));var p=v.play();if(p&&p.catch)p.catch(function(){})}}
function hide(){open=false;el.classList.add("hidden");el.classList.remove("flex");if(v){try{v.pause()}catch(e){}v.removeAttribute("src");try{v.load()}catch(e){}}}
window.skySlow={start:function(){n++;if(n===1)t=setTimeout(show,${SLOW_AFTER_MS})},stop:function(){n=Math.max(0,n-1);if(!n){clearTimeout(t);if(open)hide()}},hide:function(){n=0;clearTimeout(t);hide()}};
window.skySlow.start();
if(document.readyState==="complete")window.skySlow.stop();else addEventListener("load",function(){window.skySlow.stop()},{once:true});
var b=el.querySelector("[data-slow-hide]");if(b)b.addEventListener("click",function(){window.skySlow.hide()})})();`;

export function SlowLoader() {
  return (
    <>
      <div id="sky-slow" role="status" aria-live="polite" className="fixed inset-0 z-[200] hidden flex-col items-center justify-center gap-5 bg-white/95 px-6 text-center backdrop-blur-sm">
        <div className="aspect-[540/716] w-[min(72vw,300px)] overflow-hidden rounded-3xl bg-mist shadow-lift">
          {/* The source is added by the script only when this screen opens (nothing is downloaded before that). */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video data-src="/media/brand/loading.mp4" poster="/media/brand/loading-poster.webp" muted loop playsInline preload="none" aria-hidden className="size-full object-cover" />
        </div>
        <p className="font-display text-2xl font-bold tracking-tight text-ink">
          Loading<span className="inline-block w-6 text-left" aria-hidden><span className="animate-pulse">...</span></span>
        </p>
        <p className="max-w-xs text-[14px] text-muted">This is taking a little longer than usual. Please keep this page open, it will appear in a moment.</p>
        <button type="button" data-slow-hide className="text-[13px] font-semibold text-brand underline underline-offset-4">Hide this</button>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  );
}

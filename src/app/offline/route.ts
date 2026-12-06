// /offline — the page the service worker (public/sw.js) shows when a page can't be fetched. Self-contained on purpose:
// no JS bundles or external CSS, so it renders even when nothing else is cached. Also reused by capacitor/www.
const html = `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#070b16"><meta name="robots" content="noindex">
<title>You're offline · Sky Brand</title>
<style>
*{box-sizing:border-box}html,body{height:100%;margin:0;background:#070b16;color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%}
main{min-height:100vh;min-height:100dvh;display:grid;place-items:center;text-align:center;padding:calc(24px + env(safe-area-inset-top)) calc(24px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(24px + env(safe-area-inset-left))}
.mark{width:72px;height:72px;margin:0 auto 20px}h1{font-size:26px;margin:0 0 8px;letter-spacing:-.02em}p{margin:0 auto;max-width:30ch;color:#aab2c8;line-height:1.5}
button,a.b{display:inline-block;margin-top:22px;min-height:48px;padding:13px 26px;border:0;border-radius:999px;background:#1463ff;color:#fff;font:600 16px system-ui,sans-serif;text-decoration:none}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#f59e0b;margin-right:8px}
</style></head><body><main><div>
<svg class="mark" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect width="48" height="48" rx="14" fill="#0d1428"/><path d="M33.5 15.2c-2.3-2.1-5.6-3.4-9.3-3.4-5.7 0-9.9 3-9.9 7.6 0 4.5 3.7 6.3 9.5 7.5 4.5.9 6.1 1.9 6.1 3.8 0 2.1-2.3 3.5-5.8 3.5-3.5 0-6.6-1.4-8.8-3.7" stroke="#3b82ff" stroke-width="4.6" stroke-linecap="round"/><circle cx="35.6" cy="34.6" r="2.9" fill="#22D3EE"/></svg>
<h1>You're offline</h1>
<p><span class="dot"></span>Sky Brand needs the internet to show your shop, orders and messages. Check your connection and try again.</p>
<button type="button" onclick="location.reload()">Try again</button>
</div></main>
<script>addEventListener("online",function(){location.reload()})</script>
</body></html>`;

export function GET() {
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" } });
}

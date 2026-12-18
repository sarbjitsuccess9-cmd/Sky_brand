/* Sky Brand service worker. Docs: docs/modules/app.md → "Service worker".
 *  - Static assets (hashed /_next/static, icons, fonts, brand images): cache-first.
 *  - HTML pages: network-first, never stored. When the network fails the precached /offline page is shown.
 *  - /api/*, auth pages, account/engine/admin/seller/... and every non-GET request: never touched (no private data on disk).
 *  - Updates: a new worker waits; the page shows "Update available" and sends SKIP_WAITING, then reloads.
 */
const VERSION = "v2"; // v2: video/range requests are no longer cached (a cached full response cannot answer a browser's Range request, so videos under /media/brand failed)
const STATIC = "sky-static-" + VERSION;
const PRECACHE = "sky-precache-" + VERSION;
const OFFLINE_URL = "/offline";
const PRECACHE_URLS = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png", "/media/brand/mark.svg"];
const STATIC_LIMIT = 120; // entries
const DEV = ["localhost", "127.0.0.1", "10.0.2.2"].includes(self.location.hostname);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PRECACHE).then((c) => c.addAll(PRECACHE_URLS.map((u) => new Request(u, { cache: "reload" })))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keep = new Set([STATIC, PRECACHE]);
      for (const k of await caches.keys()) if (k.startsWith("sky-") && !keep.has(k)) await caches.delete(k);
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
  if (e.data === "CLEAR_CACHES") e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("sky-")).map((k) => caches.delete(k)))));
});

const isStaticAsset = (u) =>
  (!DEV && u.pathname.startsWith("/_next/static/")) ||
  u.pathname.startsWith("/icons/") ||
  u.pathname.startsWith("/media/brand/") ||
  /\.(?:woff2?|ttf|otf)$/.test(u.pathname);

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - STATIC_LIMIT; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return; // dynamic / private: straight to the network
  if (req.headers.has("range") || /\.(?:mp4|webm|mov|m4v|mp3)$/i.test(url.pathname)) return; // media is streamed with Range requests: let the browser and CDN handle it

  if (req.mode === "navigate") {
    e.respondWith(
      (async () => {
        try {
          const preload = await e.preloadResponse;
          return preload || (await fetch(req));
        } catch {
          return (await caches.match(OFFLINE_URL)) || new Response("You're offline", { status: 503, headers: { "Content-Type": "text/plain" } });
        }
      })(),
    );
    return;
  }

  if (isStaticAsset(url)) {
    e.respondWith(
      (async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && res.type === "basic") {
          const c = await caches.open(STATIC);
          await c.put(req, res.clone());
          trim(c);
        }
        return res;
      })(),
    );
  }
});

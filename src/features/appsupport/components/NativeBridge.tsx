"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  attachPullToRefresh, checkAppVersion, installBackButton, installDeepLinks, installExternalLinkHandler, installPushListeners,
  isIOSBrowser, isNative, isStandalone, openExternal, platform, registerForPush, type UpdateInfo,
} from "@/lib/native";

// Mounted once in the root layout. Does nothing visible on a normal desktop visit. It:
//  1. tags <html data-app / data-platform> so CSS can target the installed app (safe areas, overscroll, no hover-only UI)
//  2. registers the service worker (public/sw.js) and shows "Update available" when a new version is waiting
//  3. offers install: Android "Install app" prompt, iOS "Add to Home Screen" hint (never inside the native app / installed PWA)
//  4. inside the native shell: external links → system browser, Android back button, deep links, push registration + taps,
//     force-update / maintenance screens (GET /api/v1/config), pull-to-refresh
const ROOTS = ["/", "/shop", "/you", "/cart", "/account"];
const LS = "sky_install_dismissed";

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};

export function NativeBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const [update, setUpdate] = useState<ServiceWorker | null>(null);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [gate, setGate] = useState<UpdateInfo | null>(null);
  const [toast, setToast] = useState("");
  const [pull, setPull] = useState({ px: 0, armed: false });
  const routerRef = useRef(router);
  routerRef.current = router;

  // 1 + 2 + 3: PWA
  useEffect(() => {
    const el = document.documentElement;
    const native = isNative();
    if (native || isStandalone()) el.dataset.app = native ? "native" : "pwa";
    el.dataset.platform = platform();

    // The service worker only runs in the production build. In `npm run dev` it would cache and reload pages mid-development,
    // so in dev we remove any worker (and its caches) a previous run left behind.
    if ("serviceWorker" in navigator && process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister())).catch(() => {});
      if ("caches" in window) void caches.keys().then((ks) => ks.forEach((k) => void caches.delete(k))).catch(() => {});
    }
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).then((reg) => {
        const watch = (w: ServiceWorker | null) => w?.addEventListener("statechange", () => w.state === "installed" && navigator.serviceWorker.controller && setUpdate(w));
        if (reg.waiting && navigator.serviceWorker.controller) setUpdate(reg.waiting);
        reg.addEventListener("updatefound", () => watch(reg.installing));
        const t = setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
        window.addEventListener("pagehide", () => clearInterval(t), { once: true });
      }).catch(() => {});
      let reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
    }

    const dismissed = Number(ls.get(LS) || 0) > Date.now() - 14 * 864e5;
    if (!native && !isStandalone() && !dismissed) {
      const onPrompt = (e: Event) => { e.preventDefault(); setTimeout(() => setInstall(e as InstallEvent), 20000); };
      window.addEventListener("beforeinstallprompt", onPrompt);
      if (isIOSBrowser()) setTimeout(() => setIosHint(true), 20000);
      return () => window.removeEventListener("beforeinstallprompt", onPrompt);
    }
  }, []);

  // 4: native shell
  useEffect(() => {
    if (!isNative()) return;
    const go = (p: string) => routerRef.current.push(p);
    const offs = [
      installExternalLinkHandler(),
      installBackButton({ roots: ROOTS, hint: (m) => { setToast(m); setTimeout(() => setToast(""), 2000); } }),
      installDeepLinks(go),
      installPushListeners(go, (n) => { setToast(n.title || n.body || "New notification"); setTimeout(() => setToast(""), 4000); }),
    ];
    void checkAppVersion().then((u) => u && (u.required || u.maintenance.on) && setGate(u));
    // register for push only for signed-in members (the cookie travels with fetch)
    void fetch("/api/v1/me", { credentials: "same-origin" }).then((r) => { if (r.ok) void registerForPush(); }).catch(() => {});
    return () => offs.forEach((f) => f());
  }, []);

  // pull-to-refresh in the installed app
  useEffect(() => {
    if (!(isNative() || isStandalone())) return;
    return attachPullToRefresh({ onRefresh: () => routerRef.current.refresh(), onProgress: (px, armed) => setPull({ px, armed }) });
  }, []);

  const dismissInstall = () => { ls.set(LS, String(Date.now())); setInstall(null); setIosHint(false); };
  const hide = pathname.startsWith("/admin");

  if (gate) {
    const maint = !gate.required && gate.maintenance.on;
    return (
      <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[300] grid place-items-center bg-night p-6 text-center text-white" style={{ paddingTop: "max(env(safe-area-inset-top),24px)", paddingBottom: "max(env(safe-area-inset-bottom),24px)" }}>
        <div className="max-w-sm">
          <h1 className="font-display text-2xl font-extrabold">{maint ? "We'll be right back" : "Time for an update"}</h1>
          <p className="mt-3 text-white/70">{maint ? gate.maintenance.message : gate.message}{maint && gate.maintenance.until ? ` Back by ${gate.maintenance.until}.` : ""}</p>
          {!maint && gate.store_url && (
            <button type="button" onClick={() => void openExternal(gate.store_url)} className="mt-6 min-h-12 rounded-full bg-brand px-7 font-semibold text-white">Update now</button>
          )}
        </div>
      </div>
    );
  }

  const base = "fixed inset-x-3 z-[90] mx-auto max-w-md rounded-2xl border border-line bg-white p-3.5 shadow-xl lg:bottom-4";
  const bottom = { bottom: "calc(env(safe-area-inset-bottom) + 76px)" };
  return (
    <>
      {pull.px > 0 && (
        <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[250] flex justify-center" style={{ paddingTop: "calc(env(safe-area-inset-top) + 8px)", transform: `translateY(${Math.min(pull.px, 80) - 40}px)` }}>
          <span className={`grid size-9 place-items-center rounded-full bg-white shadow-lg ${pull.armed ? "text-brand" : "text-muted"}`} style={{ transform: `rotate(${pull.px * 4}deg)` }}>↻</span>
        </div>
      )}
      {toast && <div role="status" className="fixed inset-x-0 z-[260] mx-auto w-fit max-w-[90vw] rounded-full bg-night px-4 py-2 text-[13px] font-medium text-white shadow-xl" style={bottom}>{toast}</div>}
      {update && !hide && (
        <div role="status" className={`${base} flex items-center gap-3`} style={bottom}>
          <p className="flex-1 text-[13px] font-medium text-ink">A new version of Sky Brand is ready.</p>
          <button type="button" onClick={() => update.postMessage("SKIP_WAITING")} className="min-h-10 rounded-full bg-brand px-4 text-[13px] font-semibold text-white">Update</button>
        </div>
      )}
      {install && !update && !hide && (
        <div role="dialog" aria-label="Install app" className={`${base} flex items-center gap-3`} style={bottom}>
          <img src="/icons/icon-192.png" alt="" className="size-11 rounded-xl" />
          <p className="flex-1 text-[13px] leading-snug text-ink"><b>Get the Sky Brand app.</b> Faster, full screen, one tap from your home screen.</p>
          <button type="button" onClick={dismissInstall} className="min-h-10 px-2 text-[13px] text-muted">Not now</button>
          <button type="button" onClick={async () => { await install.prompt(); await install.userChoice.catch(() => {}); dismissInstall(); }} className="min-h-10 rounded-full bg-brand px-4 text-[13px] font-semibold text-white">Install</button>
        </div>
      )}
      {iosHint && !hide && (
        <div role="dialog" aria-label="Add to Home Screen" className={base} style={bottom}>
          <div className="flex items-start gap-3">
            <img src="/icons/icon-192.png" alt="" className="size-11 rounded-xl" />
            <p className="flex-1 text-[13px] leading-snug text-ink"><b>Add Sky Brand to your Home Screen.</b> Tap the <span aria-label="Share">Share</span> button in Safari, then <b>Add to Home Screen</b>.</p>
            <button type="button" onClick={dismissInstall} aria-label="Dismiss" className="grid size-10 place-items-center text-muted">✕</button>
          </div>
        </div>
      )}
    </>
  );
}

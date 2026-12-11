// Tiny user-agent reader: enough for "mobile · Android · Chrome". No library, no fingerprinting.
export const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|httpclient|monitor|uptime|pingdom|axios|node-fetch|go-http|java\//i;

export function parseUA(ua: string): { device: string; browser: string; os: string } {
  const u = ua || "";
  const app = /SkyBrandApp|; wv\)|Capacitor/i.test(u);
  const tablet = /iPad|Tablet|Android(?!.*Mobile)/i.test(u);
  const mobile = /Mobi|iPhone|Android.*Mobile/i.test(u);
  const device = app ? "app" : tablet ? "tablet" : mobile ? "mobile" : "desktop";
  const os = /Windows/i.test(u) ? "Windows" : /Android/i.test(u) ? "Android" : /iPhone|iPad|iPod/i.test(u) ? "iOS" : /Mac OS X|Macintosh/i.test(u) ? "macOS" : /CrOS/i.test(u) ? "ChromeOS" : /Linux/i.test(u) ? "Linux" : "Other";
  const browser = /Edg\//i.test(u) ? "Edge" : /OPR\/|Opera/i.test(u) ? "Opera" : /SamsungBrowser/i.test(u) ? "Samsung Internet" : /Firefox|FxiOS/i.test(u) ? "Firefox" : /CriOS|Chrome\//i.test(u) ? "Chrome" : /Safari\//i.test(u) ? "Safari" : "Other";
  return { device, browser, os };
}

/** (type, id) the page is about, read from the path only. */
export function entityOf(path: string): { type: string; id: string } | null {
  const m = (re: RegExp, type: string) => {
    const r = re.exec(path);
    return r ? { type, id: decodeURIComponent(r[1]!).slice(0, 80) } : null;
  };
  return (
    m(/^\/store\/[^/]+\/p\/([^/]+)/, "product") ?? m(/^\/shop\/p\/([^/]+)/, "product") ?? m(/^\/shop\/category\/([^/]+)/, "category") ?? m(/^\/store\/([^/]+)/, "store") ??
    m(/^\/webinars\/([^/]+)/, "webinar") ?? m(/^\/learn\/verify\/([^/]+)/, "certificate") ?? m(/^\/learn\/([^/]+)/, "course") ?? m(/^\/blog\/([^/]+)/, "blog") ??
    m(/^\/experts\/([^/]+)/, "expert") ?? m(/^\/business\/([^/]+)/, "business") ?? m(/^\/m\/([^/]+)/, "mlm_brand") ?? m(/^\/influencers\/([^/]+)/, "influencer") ?? null
  );
}

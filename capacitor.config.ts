import type { CapacitorConfig } from "@capacitor/cli";

// The native app is a thin shell that loads the live site (server-rendered + MySQL), so every feature works with no separate build.
//   1. Deploy the site over HTTPS and set CAP_SERVER_URL=https://your-domain
//   2. npx cap add android   (and/or ios, needs a Mac)
//   3. npm run cap:sync && npx cap open android
// Full guide (Windows-friendly, signing, store checklists): docs/MOBILE.md.
//
// Env (read when you run `npx cap sync` / `npx cap run`):
//   CAP_SERVER_URL      the site the app loads. Dev: http://10.0.2.2:3000 (Android emulator → your PC). Production MUST be https.
//   CAP_ALLOW_HOSTS     extra comma-separated hosts the WebView may navigate to inside the app (e.g. your CDN or a second domain)
//   CAP_APP_ID          bundle / package id (default in.skybrand.app) — also set APP_ID on the server for the .well-known files
const serverUrl = (process.env.CAP_SERVER_URL || "http://10.0.2.2:3000").replace(/\/$/, "");
const isHttps = serverUrl.startsWith("https://");
const host = new URL(serverUrl).host;
const extra = (process.env.CAP_ALLOW_HOSTS || "").split(",").map((s) => s.trim()).filter(Boolean);

const config: CapacitorConfig = {
  appId: process.env.CAP_APP_ID || "in.skybrand.app",
  appName: "Sky Brand",
  webDir: "capacitor/www", // offline screen only; the real UI comes from server.url
  backgroundColor: "#070b16",
  server: {
    url: serverUrl,
    cleartext: !isHttps, // http only for local development
    androidScheme: "https", // keeps cookies / localStorage on a secure origin
    // Hosts that stay INSIDE the app. Anything else opens in the system browser. Razorpay's checkout must stay in.
    allowNavigation: [host, ...extra, "checkout.razorpay.com", "api.razorpay.com", "*.razorpay.com", "cdn.razorpay.com"],
    errorPath: "index.html", // shown by the shell when the live site cannot be reached (capacitor/www/index.html)
  },
  android: {
    allowMixedContent: false,
    captureInput: true, // proper keyboard behaviour for inputs
    webContentsDebuggingEnabled: !isHttps, // chrome://inspect only on dev builds
    backgroundColor: "#070b16",
  },
  ios: {
    contentInset: "always", // WebView extends under the notch; the site pads itself with env(safe-area-inset-*)
    scrollEnabled: true,
    limitsNavigationsToAppBoundDomains: false,
    backgroundColor: "#070b16",
    preferredContentMode: "mobile",
  },
  plugins: {
    SplashScreen: { launchShowDuration: 1500, launchAutoHide: true, backgroundColor: "#070b16", androidSplashResourceName: "splash", androidScaleType: "CENTER_CROP", showSpinner: false, splashFullScreen: true, splashImmersive: true },
    StatusBar: { style: "DARK", backgroundColor: "#070b16", overlaysWebView: false },
    Keyboard: { resize: "body", resizeOnFullScreen: true },
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
  },
};

export default config;

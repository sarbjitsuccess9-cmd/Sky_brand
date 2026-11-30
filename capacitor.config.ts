import type { CapacitorConfig } from "@capacitor/cli";

// The native app is a thin shell that loads the live site (server-rendered + MySQL),
// so every feature works in the app with no separate build.
//   1. Deploy the site and set CAP_SERVER_URL=https://your-domain
//   2. npx cap add android   (and/or ios)
//   3. npm run cap:sync && npx cap open android
const serverUrl = process.env.CAP_SERVER_URL || "http://10.0.2.2:3000"; // 10.0.2.2 = your computer from the Android emulator

const config: CapacitorConfig = {
  appId: "in.skybrand.app",
  appName: "Sky Brand",
  webDir: "capacitor/www", // offline fallback page only
  server: {
    url: serverUrl,
    cleartext: serverUrl.startsWith("http://"),
  },
  backgroundColor: "#070b16",
  android: { allowMixedContent: false },
  ios: { contentInset: "always" },
};

export default config;

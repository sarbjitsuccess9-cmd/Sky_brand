import { onPlugin, platform, plugin } from "./platform";
import { safePath } from "@/lib/safeRedirect";
import { nativeAppVersion } from "./version";

// Push registration for the native app. Server side: src/features/appsupport (devices + sendPush), docs/modules/app.md.
// Needs in the native project (docs/MOBILE.md → Push): @capacitor/push-notifications + Firebase config files.
// iOS: with plain @capacitor/push-notifications the token is an APNs token; FCM needs @capacitor-firebase/messaging
// (preferred, gives an FCM token on both platforms) — this helper uses it when present.
type PN = {
  requestPermissions(): Promise<{ receive: string }>;
  register(): Promise<void>;
  addListener: (e: string, cb: (x: never) => void) => Promise<{ remove(): void }>;
};
type FM = { requestPermissions(): Promise<{ receive: string }>; getToken(): Promise<{ token: string }> };

async function sendToServer(token: string, extra: { topics?: string[] } = {}) {
  const version = (await nativeAppVersion()) ?? undefined;
  await fetch("/api/v1/devices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ token, platform: platform(), app_version: version, locale: navigator.language, topics: extra.topics }),
  });
}

/** Ask permission, get the device token and register it with the signed-in account. Returns the token or null. Safe on the web (null). */
export async function registerForPush(opts: { topics?: string[] } = {}): Promise<string | null> {
  try {
    const fm = plugin<FM>("FirebaseMessaging");
    if (fm) {
      if ((await fm.requestPermissions()).receive !== "granted") return null;
      const { token } = await fm.getToken();
      await sendToServer(token, opts);
      return token;
    }
    const pn = plugin<PN>("PushNotifications");
    if (!pn) return null;
    if ((await pn.requestPermissions()).receive !== "granted") return null;
    return await new Promise<string | null>((resolve) => {
      const t = setTimeout(() => resolve(null), 15000);
      void pn.addListener("registration", ((e: { value: string }) => {
        clearTimeout(t);
        void sendToServer(e.value, opts).finally(() => resolve(e.value));
      }) as never);
      void pn.register();
    });
  } catch {
    return null;
  }
}

/** Remove this device from the account (call on sign-out). */
export async function unregisterPush(token: string) {
  try {
    await fetch("/api/v1/devices", { method: "DELETE", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ token }) });
  } catch {}
}

/** Taps on a notification → `go(link)`; notifications arriving while the app is open → `onForeground`. Returns cleanup. */
export function installPushListeners(go: (path: string) => void, onForeground?: (n: { title?: string; body?: string; link?: string }) => void): () => void {
  const link = (d: { link?: string } | undefined) => (d?.link && safePath(d.link, "") ? d.link : null);
  const a = onPlugin("PushNotifications", "pushNotificationActionPerformed", ((e: { notification?: { data?: { link?: string } } }) => {
    const l = link(e.notification?.data);
    if (l) go(l);
  }) as never);
  const b = onPlugin("PushNotifications", "pushNotificationReceived", ((e: { title?: string; body?: string; data?: { link?: string } }) =>
    onForeground?.({ title: e.title, body: e.body, link: link(e.data) ?? undefined })) as never);
  return () => (a(), b());
}

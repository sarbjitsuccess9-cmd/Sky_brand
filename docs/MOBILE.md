# Sky Brand mobile app (Android + iPhone) — build & store guide

The app is a **Capacitor shell that loads the live website** (`capacitor.config.ts` → `server.url`). There is no second UI to maintain: ship the site and every app user gets it. The shell adds: icon + splash, push notifications, deep links, Android back button, camera/gallery for uploads, store presence.
Also installable as a **PWA** (manifest + service worker, Add to Home Screen). Code map: `docs/modules/app.md`.

## 0. Decide first (read this before paying for developer accounts)
| Risk | What to do |
|---|---|
| **Apple In-App Purchase.** Apple requires IAP for *digital* goods consumed in the iOS app: Sky plans (Spark → Empire), Academy courses, any digital subscription. Razorpay is fine for physical goods and real-world services (shop orders, expert bookings that happen outside the app). | For iOS, either (a) hide plan purchase / paid course checkout inside the app (`isNative() && platform() === "ios"` from `src/lib/native`) and let people subscribe on the website, or (b) implement StoreKit IAP. Apple's rules on external purchase links differ by country and change — check App Review Guidelines 3.1 before submitting. Google Play has a similar rule for digital goods (Play Billing), with an exemption for physical goods. **Plan for this before first submission; a rejection here is the most likely.** |
| **Sign in with Apple.** If the app offers Google login, Apple requires an equivalent privacy-preserving login (Sign in with Apple) unless you only use your own account system. | Either add Sign in with Apple (`@capacitor-community/apple-sign-in`, server route like `/api/v1/auth/google`) or hide the Google button on iOS. |
| **Google sign-in in a WebView is blocked** (`disallowed_useragent`). The web button at `/api/auth/google` will not work inside the app. | Use a native Google plugin and call `POST /api/v1/auth/google {id_token}` (implemented). Or hide the web Google button when `isNative()`. |
| **"Just a website" rejection** (Apple 4.2). | The shell adds push, deep links, haptics, offline screen, native share — keep using them; add biometric lock (`src/lib/native/biometrics.ts`) if reviewers push back. |
| Legal URLs required by both stores | Privacy policy: `https://<domain>/support#privacy`. Terms: `/support#terms`. **Account / data deletion** (mandatory on both stores): point to `https://<domain>/programs` (leave-programme flow, data purged after 15 days — `docs/modules/programs.md`). Make sure the page is reachable without the app. |

## 1. One-time setup (Windows is fine for Android; iOS needs a Mac with Xcode)
1. Install **Node 22 LTS**, **Git**, **JDK 21**, **Android Studio** (SDK Platform 35, build-tools, an emulator). On the Mac: **Xcode** (App Store) + `sudo gem install cocoapods` (or `brew install cocoapods`).
2. `npm install` in the project. (`@capacitor/core` + `@capacitor/cli` are already dependencies.)
3. Deploy the website on **HTTPS** (a store app must not point at `http://`). Set on the server: `APP_URL=https://your-domain`, `SESSION_SECRET`, DB, and (see §4/§5) `APPLE_TEAM_ID`, `ANDROID_CERT_SHA256`, FCM credentials.
4. In your shell (PowerShell: `$env:CAP_SERVER_URL="https://your-domain"`; bash: `export CAP_SERVER_URL=...`):
   ```
   npm run native:icons          # regenerates icons + splash from the Sky mark (uses sharp)
   npm i @capacitor/android @capacitor/ios @capacitor/app @capacitor/browser @capacitor/haptics @capacitor/share @capacitor/status-bar @capacitor/splash-screen @capacitor/keyboard @capacitor/push-notifications @capacitor/camera
   npm i -D @capacitor/assets
   npx cap add android            # and on a Mac: npx cap add ios
   npx @capacitor/assets generate --assetPath capacitor/assets      # icons + splash into the native projects
   npm run cap:sync               # writes capacitor/www/server-url.js, then `cap sync`
   npx cap open android           # Android Studio  (npx cap open ios → Xcode)
   ```
   These plugin packages are **not** in `package.json` on purpose (the web build does not need them) — install them when you create the native projects; `window.Capacitor.Plugins.*` is how the site talks to them (`src/lib/native/platform.ts`). Every time you add/remove a plugin or change `capacitor.config.ts`: `npm run cap:sync`.
5. Emulator against your dev PC: leave `CAP_SERVER_URL` unset (defaults to `http://10.0.2.2:3000`, cleartext allowed for http only).
6. `npm run native:preflight -- https://your-domain` — must show 0 FAIL before you build a release.

## 2. Permissions (add to the native projects after `cap add`)
Android `android/app/src/main/AndroidManifest.xml`: `INTERNET` (default), `POST_NOTIFICATIONS` (Android 13+), `CAMERA` (only if you use the Camera plugin; `<input type=file accept="image/*" capture>` from the WebView needs no manifest entry but Android asks at use). Do **not** request storage permissions — the system file picker needs none.
iOS `ios/App/App/Info.plist` (text shown to the user — keep it honest and specific):
- `NSCameraUsageDescription` — "Sky Brand uses the camera so you can photograph products, documents and receipts you upload."
- `NSPhotoLibraryUsageDescription` — "Choose photos of your products, documents or profile to upload."
- `NSFaceIDUsageDescription` — only when you enable biometrics.
- Background modes → Remote notifications; Capabilities → Push Notifications, Associated Domains (`applinks:your-domain`).
File upload: `<input type="file" accept="image/*" capture="environment">` works in both WebViews (opens the camera or gallery).

## 3. Signing
- **Android:** Android Studio → Build → Generate Signed Bundle (AAB) → create a keystore (`sky-release.jks`). **Back it up and never commit it**; losing it blocks updates unless you enrolled in Play App Signing (recommended — Google holds the real key; you keep an upload key).
- **iOS:** Apple Developer Program (US$99/yr) → Xcode → Signing & Capabilities → your Team → bundle id `in.skybrand.app` (change `CAP_APP_ID` if taken) → Product → Archive → Distribute (App Store Connect).
- App id: `CAP_APP_ID` (build time) and `APP_ID` (server, for the `.well-known` files) must match.

## 4. Deep links (https://your-domain/… opens the app; `skybrand://…` too)
- Server serves `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` from env: `ANDROID_CERT_SHA256` (Play Console → Test and release → App integrity → App signing key certificate SHA-256; comma-separate several), `APPLE_TEAM_ID` (developer.apple.com → Membership), `APP_ID`. `/admin/*` and `/api/*` are excluded from app opening.
- Android: add an intent filter with `android:autoVerify="true"` for `https` + your host, and one for scheme `skybrand`. iOS: Associated Domains `applinks:your-domain`, and URL Types → scheme `skybrand`.
- In the site: `src/lib/native/deeplinks.ts` maps incoming URLs to routes (`skybrand://order/SKY123` → `/account/orders/SKY123`, `skybrand://product/12`, `skybrand://cart`, …).

## 5. Push notifications (Firebase Cloud Messaging)
1. console.firebase.google.com → create a project → add an Android app (`in.skybrand.app`) → download `google-services.json` into `android/app/`. Add an iOS app → download `GoogleService-Info.plist` into `ios/App/App/` (Xcode: add to target). iOS: Project settings → Cloud Messaging → upload your **APNs auth key (.p8)** from developer.apple.com → Keys.
2. For an FCM token on **both** platforms install `@capacitor-firebase/messaging` (preferred; `registerForPush()` uses it automatically) or `@capacitor/push-notifications` (Android FCM token; iOS gives an APNs token, which FCM cannot use without the Firebase SDK).
3. Server credentials (never commit): Firebase → Project settings → Service accounts → **Generate new private key**. Set `FCM_SERVICE_ACCOUNT_PATH=/secure/firebase-adminsdk.json` (or `FCM_SERVICE_ACCOUNT_JSON` = raw or base64 JSON). The old `FCM_SERVER_KEY` (legacy API) was shut down by Google and is not supported.
4. Without credentials `sendPush()` still saves to the in-app inbox and logs `[push:console]` — safe in development.
5. Test: sign in on the app, then `POST /api/v1/notifications/test` (or `node scripts/native/api-smoke.mjs`).

## 6. Play Store checklist
- Play Console developer account (US$25 once) · app name, short + full description, 512×512 icon (`public/icons/icon-512.png`), 1024×500 feature graphic, ≥2 phone screenshots.
- Privacy policy URL · **Data safety** form (collects: name, email, phone, address, purchase history, optionally location/photos; data encrypted in transit; deletion request URL `/programs`) · content rating questionnaire · target audience · ads declaration.
- Upload the signed **AAB**, internal testing track first, then production. Target API level must meet the current Play requirement (Capacitor templates track it).
- Add store links to **Admin → App settings → Mobile app** (`android_url`, `latest_version`, `min_version`) so the in-app update screen works.

## 7. App Store checklist
- App Store Connect record (bundle id), name, subtitle, keywords, description, support URL (`/support`), marketing URL, privacy policy URL.
- Screenshots: 6.9" and 6.5" iPhone (and iPad if you support it — or set iPhone-only in Xcode). App icon comes from the asset catalog (`@capacitor/assets`).
- **App Privacy** nutrition labels · age rating · export compliance (HTTPS only → "standard encryption") · **demo login for review** (e.g. a shopper account) in "App Review Information" · in-app **account deletion** path visible (link to `/programs`).
- Resolve the IAP and Sign in with Apple points in §0 before you submit. Archive → upload → TestFlight → Submit for review.

## 8. Releasing updates
Web changes go live instantly for everyone. Rebuild native only for plugin / icon / config changes: bump `versionName/versionCode` (Android) and version/build (iOS), re-submit. To force old installs to update, raise **min_version** in Admin → App settings → Mobile app: the app shows a blocking "Time for an update" screen with a store button (`GET /api/v1/config` → `update.required`). **Maintenance → "Mobile app in maintenance"** shows a "We'll be right back" screen.

## 9. UI rules for a native shell (check when building pages)
Use `pt-safe` / `pb-safe` / `px-safe` / `pb-tabbar` (globals.css) for anything fixed to a screen edge · use `min-h-screen` (already `100dvh`) · inputs ≥ 16px on touch (global) · tap targets ≥ 44px · **no hover-only UI** (`group-hover:` menus, tooltips that hold the only copy of information) · avoid `position: fixed` bottom bars other than the tab bar unless they add `pb-safe` + `bottom-safe` · external links open in the system browser automatically · use `haptics.tap()/success()` on key actions, `share()` for share buttons, `openExternal()` for deliberate external opens.

## 10. Helpful commands
`npm run native:icons` · `npm run native:preflight -- <url>` · `node scripts/native/api-smoke.mjs <url>` · `node scripts/native/device-check.mjs <url>` (Playwright iPhone/Pixel emulation: no horizontal scroll, manifest) · `npx cap doctor`.

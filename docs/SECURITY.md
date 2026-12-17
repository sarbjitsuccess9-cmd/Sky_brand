# Security — Round 8 hardening (workstream S)

Scope: the whole app (public site, Engine, Seller Hub, Network, Franchise, Pro, Admin, `/api/*`). Nothing here changes a legacy
database column. One new migration, `db/migrations/120_staff_security_s.sql`, adds `sky_staff_tokens`, `sky_auth_lock`,
`sky_staff_devices`. Regression script: `scripts/security-check.mjs` (run it against a running app after every deploy).

```bash
BASE_URL=https://your-domain ADMIN_LOGIN_PATH=/your-secret-path node scripts/security-check.mjs
```

Severity is the risk before the fix on a public production site: C critical, H high, M medium, L low, I info/hardening.
Status "Fixed" means the code change is in this tree and was exercised (browser, curl or a small script). "Fixed (config)" means the
code is ready but a setting on the server turns it on (listed again in "What stays manual").

## 1. Findings fixed (94)

### Staff sign-in and sessions
| # | Sev | Where | Finding and fix | Status |
|---|---|---|---|---|
| 1 | C | seed account `admin@skybrand.in` | The published starter password (`admin1234`) works forever. Production now refuses it once another full-access staff member has their own password, or at once with `ADMIN_DISABLE_DEFAULT=1`; first sign-in with it forces a new password. | Fixed |
| 2 | M | `/admin` layout | No warning while the starter password was still in use. A red banner now shows on every staff page until it is changed. | Fixed |
| 3 | H | staff accounts | No first-password path. `scripts/admin-set-password.mjs` (set directly or print a one-time link) and a one-time link page `/admin/setup-password` were added (hashed token, 30 minutes, single use, rate limited). See `docs/ADMIN_FIRST_LOGIN.md`. | Fixed |
| 4 | M | old invite tokens | Invite/reset links were reusable until used and stored in a form that could be read back. Replaced by `sky_staff_tokens` (SHA-256 of the token only, single use, expiry, newer link cancels older ones). | Fixed |
| 5 | H | staff sign-in | Owner / full-access accounts could work without a second step. Mandatory TOTP (authenticator app + 8 recovery codes) in production (`ADMIN_REQUIRE_2FA`); until enrolled every page except My account redirects there. | Fixed |
| 6 | H | staff sign-in | No lockout. Progressive lock per account (5 failures) and per address (20), doubling to a 24-hour cap, forgotten after 6 quiet hours. Verified: 6th wrong try shows the pause message, the right password is refused while paused. | Fixed |
| 7 | M | staff sign-in | Unknown-account answers were faster than wrong-password answers (account enumeration by timing). A dummy bcrypt check is done for unknown accounts. | Fixed |
| 8 | M | staff sign-in | The reason for a refusal (blocked, on leave, outside hours, no 2-step code...) was shown before the password was proven. Reasons now appear only after the password verified; everything else says "Those staff credentials are not valid." | Fixed |
| 9 | L | `legacy.ts` | "No password set" and "unsupported hash" were revealed to anyone. Now generic. | Fixed |
| 10 | M | staff area | The sign-in address was fixed and advertised (maintenance screen, redirects). `ADMIN_LOGIN_PATH` moves it; the old URL and `/admin` answer 404 to strangers; the maintenance screen stops linking to it. Verified with curl. | Fixed (config) |
| 11 | M | staff area | No network restriction. `ADMIN_ALLOWED_IPS` (IPv4/IPv6, CIDR) hides the staff area (404) from other addresses, and sign-in re-checks it. One-time setup links are the only exception (the token is the proof). Verified with curl. | Fixed (config) |
| 12 | H | staff session | A stolen staff cookie worked from any browser. The session is now bound to the browser family and operating system (version numbers ignored). Verified: Firefox/curl with a copied cookie is signed out; a Chrome minor-version bump is not. | Fixed |
| 13 | M | staff session | Staff cookies lived 30 days. Absolute life is now 12 hours (`ADMIN_SESSION_HOURS`). | Fixed |
| 14 | M | staff session | No idle timeout. A signed activity cookie plus a one-minute activity ping ends an idle session after 30 minutes (`ADMIN_IDLE_MINUTES`). Verified: missing or forged activity cookie is rejected. | Fixed |
| 15 | M | `/admin/account` | No way to end every other sign-in. "Sign out everywhere" added. | Fixed |
| 16 | M | staff sign-in | New browsers or networks were silent. The first browser is recorded quietly; any later one writes an audit row (`staff.new_device`) and emails the person. Verified (audit row). | Fixed |
| 17 | M | `requirePermission` | A full-access person with 2-step "overdue" could still open modules. They are sent to My account until enrolled. | Fixed |
| 18 | M | staff password rules | Any 8-character password was accepted. Staff now need 12+ characters with a letter and a digit, not common, not their email or name, and not in a known breach list. | Fixed |
| 19 | L | admin actions | Admin-set and own-password changes did not end the person's other sign-ins. They do now (and keep the current one when it is your own change). | Fixed |
| 20 | L | `createStaff`, `reissueInvite` | Link sending was unlimited. 20 per hour per staff member. | Fixed |
| 21 | M | `/admin/setup-password` | Link page could leak the token through the Referer header or a search engine. `Referrer-Policy: no-referrer`, `noindex`, no caching; failures say only "This link isn't valid". | Fixed |
| 22 | M | setup link submit | Guessing. Rate limit of 12 tries per address per 10 minutes and 8 per token per 30 minutes; the token is consumed atomically (no double use in a race). | Fixed |

### Accounts, passwords and sessions for everyone else
| # | Sev | Where | Finding and fix | Status |
|---|---|---|---|---|
| 23 | H | `lib/session.ts` | A short or missing `SESSION_SECRET` was accepted in production. Under 32 characters now stops the app. | Fixed (config) |
| 24 | M | `lib/session.ts` | JWT verification did not pin the algorithm. Pinned to HS256. | Fixed |
| 25 | M | `lib/session.ts` | The role inside the token was trusted as-is. It must be one of the known roles. | Fixed |
| 26 | H | `/reset` | A password reset did not sign out old sessions. Every older sign-in of that account is revoked (the new one is kept). | Fixed |
| 27 | M | `/reset` | The reset token could be used twice by two simultaneous requests. Consumed atomically. | Fixed |
| 28 | M | engine / shop / seller settings | Changing a password left other devices signed in and accepted weak passwords. Policy check, revoke others, re-issue the current session. | Fixed |
| 29 | M | `/signup` | Weak passwords (8+ anything) accepted. Common-password list, no email/name in it, 8+ characters, 72-byte maximum (bcrypt truncates silently beyond it), breach check. | Fixed |
| 30 | M | `loginAction` | Timing difference between unknown email and wrong password. Dummy bcrypt when no account was tried. | Fixed |
| 31 | L | `lib/password.ts` | bcrypt cost 10. Raised to 12 for new hashes (old hashes still verify). | Fixed |
| 32 | L | breach check | New: HaveIBeenPwned range lookup (k-anonymity, only 5 hash characters leave the server), fails open, off with `HIBP_CHECK=0`. | Fixed |

### Redirects and request origin
| # | Sev | Where | Finding and fix | Status |
|---|---|---|---|---|
| 33 | M | `features/auth/actions.ts` | `?next=` accepted `/\evil.com`, `/<TAB>/evil.com` style values (browsers read these as `//evil.com`). One strict helper, `lib/safeRedirect.ts`. | Fixed |
| 34 | M | `/api/auth/google/callback` | Same check missing on the stored `next`. | Fixed |
| 35 | M | `/api/auth/google` | Same, on the way in. | Fixed |
| 36 | M | `/admin/login`, `adminLoginAction` | `next` is limited to `/admin...` paths. | Fixed |
| 37 | L | `/login`, `/signup`, `/admin/login` pages | The page echoed an unsafe `next` into the form. It is cleaned before it is rendered. | Fixed |
| 38 | M | `notifications/core.ts` | Stored notification links could be `//evil.com` or `/\evil.com`. | Fixed |
| 39 | L | `appsupport/push.ts` | Same for push links. | Fixed |
| 40 | L | `automation/registry.ts` | Same for automation-created links. | Fixed |
| 41 | L | `lib/native/push.ts` | Same for the in-app push tap handler. | Fixed |
| 42 | M | `pdfdesigner/api.ts` | JSON API without an origin check (CSRF with a logged-in cookie). `sameOrigin()`. | Fixed |
| 43 | M | `invoicing/reports/api.ts` | A hand-written host comparison (easy to fool). Replaced by `sameOrigin()`. | Fixed |
| 44 | M | `/api/notifications` POST | No origin check. | Fixed |
| 45 | L | `/api/tours/progress` | No origin check and no rate limit. | Fixed |
| 46 | M | `/api/admin/mlm-media/upload` | No origin check, any staff member could upload; now needs `network` edit permission and a real image/video. | Fixed |
| 47 | L | `/api/admin/touch` | New endpoint is POST + same-origin only. | Fixed |

### Client address (rate limits, audit, tracking)
| # | Sev | Where | Finding and fix | Status |
|---|---|---|---|---|
| 48 | M | `lib/rateLimit.ts` | The address was the first (forgeable) `X-Forwarded-For` entry. One helper, `lib/clientIp.ts`, with `TRUSTED_IP_HEADER` / `TRUSTED_PROXY_HOPS`. | Fixed (config) |
| 49 | L | influencer click route | Own header parsing, now the helper. | Fixed |
| 50 | L | `/api/visibility/track` | Same. | Fixed |
| 51 | L | `/api/ads/serve` | Same. | Fixed |
| 52 | L | `/api/ads/track` | Same. | Fixed |
| 53 | L | `/ads/go/[ref]` | Same. | Fixed |
| 54 | L | `/api/track` | Same. | Fixed |
| 55 | L | MLM member sessions | Same. | Fixed |
| 56 | L | invoicing reports API | Same. | Fixed |
| 57 | L | `staffv2/gate.ts`, `admin/audit.ts` | Staff gate and audit rows used raw headers (an attacker could write a false address into the audit log). | Fixed |

### Response headers and caching
| # | Sev | Where | Finding and fix | Status |
|---|---|---|---|---|
| 58 | L | `next.config.ts` | `X-Content-Type-Options: nosniff` everywhere. | Fixed |
| 59 | M | `next.config.ts` | Clickjacking: `X-Frame-Options: SAMEORIGIN` and CSP `frame-ancestors 'self'`. | Fixed |
| 60 | L | `next.config.ts` | `Referrer-Policy: strict-origin-when-cross-origin`. | Fixed |
| 61 | L | `next.config.ts` | `Permissions-Policy` (camera, microphone, USB, serial, Bluetooth, FLoC off; geolocation and payment limited). | Fixed |
| 62 | L | `next.config.ts` | `Cross-Origin-Opener-Policy: same-origin-allow-popups` (keeps Google and Razorpay pop-ups working). | Fixed |
| 63 | I | `next.config.ts` | `X-Permitted-Cross-Domain-Policies: none`. | Fixed |
| 64 | M | `next.config.ts` | Enforced CSP baseline: `base-uri 'self'; object-src 'none'; frame-ancestors 'self'` (+ `upgrade-insecure-requests` in production). | Fixed |
| 65 | I | `next.config.ts` | Full script/style/connect/frame policy shipped as `Content-Security-Policy-Report-Only` first (no nonce, so pages stay cacheable); violations go to `/api/csp-report`. | Fixed |
| 66 | L | `/api/csp-report` | New endpoint is rate limited, logs one line with no query string or sample. | Fixed |
| 67 | M | `next.config.ts` | HSTS (1 year, subdomains) in production builds. | Fixed (config: serve over HTTPS) |
| 68 | M | private areas | `/engine`, `/seller`, `/account`, `/admin`, `/network`, `/franchise`, `/pro`... now `Cache-Control: private, no-store` (a shared cache can no longer keep a signed-in page). | Fixed |
| 69 | L | private areas | `X-Robots-Tag: noindex, nofollow, noarchive`. | Fixed |
| 70 | L | `robots.ts` | Added `/c/`, `/rate/`, `/offline`, `/webinars/host`. The secret admin path is never listed. | Fixed |
| 71 | L | `next.config.ts` | Browser source maps are off in production. | Fixed |

### Uploads and files
| # | Sev | Where | Finding and fix | Status |
|---|---|---|---|---|
| 72 | H | `lib/storage.ts saveUpload` | File type came from the browser-claimed MIME and the file name. Now read from the first bytes (`lib/uploadSniff.ts`); HTML, PHP or scripts renamed to `.jpg` are refused. | Fixed |
| 73 | M | `saveUpload` | The stored extension came from the name. It now comes from the sniffed type. | Fixed |
| 74 | H | `saveUpload` | Uploaded SVG could carry `<script>`, `on*=` handlers, `javascript:` links, `foreignObject`, external references (stored XSS). Sanitised before saving. Verified with a hostile sample. | Fixed |
| 75 | M | `saveUpload` | A folder argument with `..` could leave the upload folder. Stripped. | Fixed |
| 76 | L | `lib/legacyFiles.ts` | A malformed `%` escape or a NUL byte in `/uploads/...` threw a 500. Now 404. | Fixed |
| 77 | M | `lib/legacyFiles.ts` | SVG served from `/uploads` now carries `Content-Security-Policy: sandbox`; PDF/SVG open inline safely. | Fixed |
| 78 | L | `/api/admin/mlm-media/[...path]` | Malformed `%` escape threw a 500. | Fixed |

### Broken access control and randomness
| # | Sev | Where | Finding and fix | Status |
|---|---|---|---|---|
| 79 | H | `staffv2/actions-hours.ts pendingLeaveFor` | An exported server action took a user id and answered without checking who asked (anyone could read any staff member's leave). Now uses the signed-in staff member and `requirePermission`. | Fixed |
| 80 | H | `staffv2/actions-work.ts queryEscalationsFor` | Same pattern for escalation lists. | Fixed |
| 81 | M | `coupons/admin/actions.ts resolveAccount` | Account lookup (name, email) callable by any visitor. Needs `coupons` edit. | Fixed |
| 82 | M | `keywords/actions.ts resolveTarget` | Same. Needs `keywords` view. | Fixed |
| 83 | M | `mlmbiz/engine/persist.ts newCode` | Brand codes from `Math.random()` (predictable). `crypto.randomInt`. | Fixed |
| 84 | M | `docmgmt/core.ts makeCode` | Case codes from `Math.random()`. | Fixed |
| 85 | M | `books/filings.ts makeCode` | Filing codes from `Math.random()`. | Fixed |

### Payments, e-mail and public forms
| # | Sev | Where | Finding and fix | Status |
|---|---|---|---|---|
| 86 | L | `gateways/adapters/paytm.ts` | Checksum compared with `===` (timing). `timingSafeEqual`. | Fixed |
| 87 | M | `paytm.ts`, `cashfree.ts` | An empty merchant key/secret made the HMAC forgeable (anyone could sign with an empty key). Verification now fails when the secret is empty. | Fixed |
| 88 | M | `email/mailer.ts` | Subject lines could carry CR/LF (header injection). Stripped. | Fixed |
| 89 | M | `email/mailer.ts` | The recipient pattern accepted `a@x.com,b@y.com`, quotes, brackets (mail to an unintended domain). One plain address only. | Fixed |
| 90 | M | `trackOrderAction` | Order-number + contact lookup unlimited (guessing other people's orders). 30 per 10 minutes per address. | Fixed |
| 91 | M | `partnerLeadAction` | Unlimited lead-form posts (spam, database fill). 6 per hour per address. | Fixed |
| 92 | M | `subscribeAction` | Unlimited newsletter posts. 8 per hour per address. | Fixed |
| 93 | M | `supportContactAction` | Unlimited support messages. 6 per hour per address. | Fixed |
| 94 | L | `rateAction`, `/api/content-view` | Unlimited ratings / view-counter inflation. 20 per hour and 120 per minute per address. | Fixed |

## 2. Checked and already safe (no change)

SQL: every dynamic fragment (sort columns, filters) comes from an allow-list and values go through `?` placeholders; no user text is
concatenated into SQL. Automation webhooks: SSRF guard (`checkUrl`: no private ranges, `redirect: "manual"`). JSON-LD: `<` is escaped.
ID-card SVG: text escaped. Cron endpoints (`/api/automation/run`, `/api/notifications/sweep`, `/api/market/refresh`, `/api/seo/run`):
timing-safe secret compare and the secret (`AUTOMATION_SECRET`) is mandatory in production. Razorpay webhooks (platform and merchant):
HMAC timing-safe, empty secret refused. PDF designer uploads already sniff and sanitise. Academy `embed_url`: YouTube/Vimeo only.
`/uploads` path traversal guarded. Forgot-password answers the same for known and unknown e-mails. Login failure text is generic. File
download routes (`/api/docmgmt/file/[id]`, `/api/books/file/[id]`, `/api/pro/file/[kind]/[id]`, `/api/pdfdesigner/assets/[id]/file`,
`/api/v1/orders/[code]`, `/admin/backups/download`, `/admin/staff-hr/kyc`) all check the owner or a permission before reading (IDOR
review). Form actions that parse `Object.fromEntries(formData)` go through a zod schema that drops unknown fields (no mass assignment).
Server error text returned to clients is either a fixed message or a typed user error (no SQL text). Secrets are not logged (the only
`console` lines that include a code are development-only fallbacks when SMTP is not configured).

## 3. What stays manual (needs you or your host)

1. **Set the environment on the server** (see `.env.example`): `SESSION_SECRET` (32+ random characters), `AUTOMATION_SECRET`, `APP_URL`,
   `ADMIN_LOGIN_PATH`, optionally `ADMIN_ALLOWED_IPS`. Findings 10, 11, 23, 48 and 67 do nothing until they are set.
2. **Real visitor address.** Only set `TRUSTED_IP_HEADER` (e.g. `cf-connecting-ip`, `x-real-ip`) when your host or CDN overwrites that header.
   Otherwise set `TRUSTED_PROXY_HOPS` to the number of proxies in front of the app. Left empty, the first `X-Forwarded-For` entry is used,
   which a visitor can fake unless the edge replaces it. Rate limits and the IP allow-list depend on this.
3. **Owner 2-step enrolment** and saving the 8 recovery codes (first sign-in after deploy, `docs/ADMIN_FIRST_LOGIN.md`).
4. **`npm audit`** (3 findings left): `nodemailer` <= 10.1.3 (high; the advisories are in features we do not use: custom envelope size,
   transport name, `List-*` headers, jsonTransport, address-parser edge case, and we now also reject multi-recipient addresses and CR/LF).
   Fix is `nodemailer@10.x` (major): run `npm i nodemailer@latest @types/nodemailer@latest`, then send one test e-mail. `tar` (high) is only
   inside `@capacitor/cli` (a developer tool that unpacks archives on a developer machine, never on the server) and `minimatch` (low) is its
   neighbour; `npm audit fix` rewrites many platform packages in `package-lock.json`, so run it on a clean checkout and review the diff.
5. **CSP enforcement.** The full policy is Report-Only. After a week of clean `/api/csp-report` lines in the server log, move the
   directives you trust from `Content-Security-Policy-Report-Only` into `Content-Security-Policy` in `next.config.ts`. A nonce-based
   policy would make every page dynamic and uncacheable, so it was left out on purpose.
6. **Signup e-mail enumeration** ("already registered") is accepted: it is rate limited and the alternative breaks sign-up. Forgot-password
   does not reveal accounts.
7. **Low items left:** `/network/profile/signout` signs out on GET (nuisance only); `target="_blank"` links rely on the browser default
   of `noopener`; database user should have only the privileges the app needs (no `FILE`, no `SUPER`).
8. Take a database backup before the first production deploy of migration 120.

## Known, accepted (lead, Round 8 integration)
* `GET /uploads/%E0%A4%A` and `/faq/%E0%A4%A` (malformed percent-encoding on catch-all routes) answer a plain 500 from Next's own router before any app code runs; no stack or SQL is leaked. `scripts/security-check.mjs` reports it as the one FAIL. Low severity; revisit when Next fixes catch-all param decoding.

# Auth — every account type

One sign-in page for six account types (staff stay on `/admin/login`). Each type lives in its own legacy PHP table.

| Role (`session.role`) | Table | PHP folder | Signs in with | Lands on |
|---|---|---|---|---|
| `customer` | client_list | root / client/ | email | `/account` |
| `entrepreneur` | eb_vendor_list | business_services/ | email, user_id | `/engine` |
| `vendor` | vendor_list (not shop_type_id 9) | vendor/, vendor_b2b/ | email, username | `/seller` |
| `retailer` | b_vendor_list | vendor_retail/ | email, mobile, user_id | `/seller` |
| `network` | m_vendor_list | distributor/ | email, mobile, member ID | `/network` |
| `franchise` | f_distributor_list | franchise/ | email, mobile, user_id | `/franchise` |
| `pro` | sky_pros | pro/ | email, mobile, public_code (PRO1001) | `/pro` (details: docs/modules/pros.md) |
| `admin` | users (user_type admin) | admin/ | email, username | `/admin` |

## Routes
- `/login?as=<role>&next=/path` — picker + form. Old `as=business` / `as=shop` still work. The chosen type is tried first, then the others, so a wrong card still signs people in.
- `/signup?as=<role>` — short form per type; inserts a valid row (all NOT NULL legacy columns filled). Network invites: `/signup?as=network&sponsor=MNET25`.
- `/forgot?as=<role>` → email with `/reset?token=…` (1 hour, single use). Always shows the same message (no account enumeration).
- `/api/auth/google?as=<role>&next=…` → `/api/auth/google/callback`. Links by Google id, then email, inside that type's table, else creates the account. If already signed in as that type it links Google to the current account (Engine settings "Connect Google").
- `/network`, `/franchise` — dashboards (earnings/team/KYC; approval steps/territory/licences) with a small "your details" form.

## Code
- `src/features/auth/userTypes.ts` — client-safe list of types (labels, pictures, home paths, copy). Add a type here first.
- `src/features/accounts/registry.ts` — how each table signs in (login columns, active rule, last-login columns, Google create).
- `src/features/accounts/{customers,entrepreneurs,vendors,retailers,network,franchise}.ts` — find/create per table.
- `src/features/auth/actions.ts` — `loginAction`, `signupAction`, `forgotPasswordAction`, `resetPasswordAction`, `logoutAction`, `adminLoginAction`.
- `src/features/auth/mail.ts` — Resend HTTP API when `RESEND_API_KEY` + `MAIL_FROM` are set; dev prints mails (reset links) to the server console.
- `src/features/partners/*` — network/franchise shell, queries, profile actions.

## Rules
- Passwords: new hashes are bcrypt with PHP's `$2y$` prefix (PHP `password_verify` accepts them). Legacy MD5/SHA-1 rows are accepted; they are upgraded to bcrypt on sign-in only with `LEGACY_PASSWORD_UPGRADE=1` (off by default, because PHP pages may still compare `md5()` themselves).
- Blocked/inactive: `status`/`is_active`/`delete_flag`, `m_vendor_list.is_blocked` (shows `block_reason`), franchise `approval_status` rejected/suspended. Pending franchises can sign in and see their status.
- Rate limits (`src/lib/rateLimit.ts`): login 30/10 min per IP + 8/10 min per login, signup 8/h per IP, forgot 6/h per IP + 3/h per email, reset 10/10 min.
- B2B sign-up needs at least one active `shop_type_list` row (FK); without one the form explains and points to /support.
- MLM placement (left/right tree, counters, payouts) stays with the PHP system; sign-up records `sponsor_id` and the preferred `position_id` only.

## Tables
- Migration `043_user_types_auth.sql`: `google_id` (+ index) on vendor_list, b_vendor_list, m_vendor_list, f_distributor_list; new `sky_password_resets` (role, user_id, token_hash, expires_at, used_at). The PHP `password_resets` table is untouched.

## Security hardening (Round 8)
Passwords go through `checkPassword` (`lib/passwordPolicy.ts`: 8+ characters for members, 12+ for staff, common-password list, no e-mail/name, max 72 bytes, breach list). A password reset or change revokes the account's other sessions (`revokeSessionsFor`). Every `?next=` goes through `safePath()` (`lib/safeRedirect.ts`); JSON/server-action endpoints that use the session cookie call `sameOrigin()` (`lib/origin.ts`). Client address for rate limits is `clientIp()` / `ipFromHeaders()` (`lib/clientIp.ts`, honours `TRUSTED_IP_HEADER` / `TRUSTED_PROXY_HOPS`). See `docs/SECURITY.md`.

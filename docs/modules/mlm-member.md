# MLM member experience (`/network/profile`, dashboard videos & ads, brand loader)

Members = `m_vendor_list.id` (role `network`). Migration `065_mlm_member_experience.sql`, seed `085_mlm_member_experience.sql`.
Code: `src/features/mlm/profile/*`, `src/features/mlm/media/*`, `src/components/ui/BrandLoader.tsx` + `brandSound.ts`, admin `src/app/admin/(panel)/mlm-media`.

## Profile (`/network/profile?tab=profile|card|privacy|security`)
- Table `mlm_member_profiles` (one row per member, created on first save): display name, headline, bio, avatar/banner URLs, WhatsApp, alt mobile, socials (JSON), language, theme, privacy switches (`show_photo/name/city/phone`, `tree_visibility`), `notify_json`, `card_design` (JSON), `sessions_valid_after`.
- Contact/address and bank/UPI/nominee are written to the **legacy columns** of `m_vendor_list` (withdrawals and PHP read them). Account number and IFSC are masked on screen; a blank box keeps the saved value. PAN/Aadhaar are shown masked and are not editable here (KYC goes through support).
- Avatar / banner: plain upload (`saveUpload` → `/uploads/mlm/avatars|banners`), shown with `object-fit: cover`, no cropper. The header of the member shell shows the display name and photo (`getHeaderInfo`).
- Privacy/theme/language/alerts are stored; enforcement of the privacy switches in tree/team queries is the next step (read them with `getMemberProfile().privacy`).
- Actions (`profile/actions.ts`, zod in `schemas.ts`): save about / contact / payout / privacy / prefs, upload image, save card design, password and email flows, device sign-out.

## Email OTP (password and email change)
`otp.ts` wraps `src/features/email/emailjs.ts` (`createEmailOtp` / `verifyEmailOtp`: code generated and HMAC-hashed server-side, 10-minute expiry, 5 attempts, IP rate limit) and adds a per-member limit (4 per 10 min, `rateLimit.ts`). Purposes `mlm_password`, `mlm_email`. Password: code goes to the account email, then new password + code (old password not needed); other devices are signed out. Email: the code goes to the **new** address and must match it. The code never reaches the browser or a URL; without EmailJS keys, development prints it to the server console.

## Devices
`mlm_member_sessions` records each signed-in browser (sha256 of the session cookie). `src/app/network/layout.tsx` calls `guardMemberSession`; a revoked device, or a cookie issued before `sessions_valid_after`, is sent to `/network/profile/signout` (clears the cookie, then login).

## ID card
Pure client rendering: `idcard/render.ts` builds an SVG per side (5 templates: aurora, carbon, clean, pulse, wave; colours, 5 system fonts, tagline, show/hide per field), `idcard/qr.ts` is a dependency-free QR encoder (byte mode, v1-10) for the referral link. PNG = SVG → canvas; PDF = hand-written one-page A4 with both cards at 85.6 x 54 mm (JPEG streams); Print = hidden iframe. Design is saved per member. To restyle, edit the `look()` templates in `render.ts`. The owner's reference design image has not arrived; this is a clean default.

## Dashboard videos & ads
- `mlm_videos` (series order = `sort_order`, audience `all|leaders|new`, transcript text), `mlm_video_progress (member_id, video_id, completed, position_sec, first_watched_at, watched_at)`, `mlm_ads` (banner/video, link, CTA, schedule, audience, `impressions`, `clicks`).
- Segments: new = joined in the last 30 days; leaders = has a rank or sponsored 3+ members.
- `MemberMediaHero` (one block in `/network`): the series shows the first video the member has not finished; finishing (`ended`) marks it watched and unlocks the next; later parts stay locked. Poster until the member taps play (sound on after the tap); resumes where they stopped. Ads: counted once per browser session when half visible; clicks go through `/network/ad/[id]` (counts, then redirects to a same-site path or http(s) URL).
- Admin `/admin/mlm-media`: add/edit/delete/reorder videos and ads, preview, stats (started/finished, views/clicks/CTR). Uploads POST to `/api/admin/mlm-media/upload` (staff only; mp4/webm/mov up to 150 MB, images up to 10 MB) and are served with Range support from `/mlm-media/...`. The library picker lists `public/media/video`.
- The 3 seeded videos reuse `/media/video/*.mp4` clips with placeholder captions; real narrated videos are uploaded in the admin screen.

## Brand loader + chime (`src/components/ui`)
`<BrandLoader open onDone duration title subtitle/>` (full-screen, body portal, 1.6-2.2 s, reduced-motion safe), `playChime()` / `unlockAudio()` / `setChimeMuted()` (Web Audio, original synthesized sound, mute remembered in `localStorage` key `sky:chime-muted`), `<ChimeToggle/>`. Sign-up for role `network` calls `markNewMemberSignup()` on submit (that gesture unlocks audio); the dashboard's `<NewMemberLoader/>` then shows the loader and plays the chime once.

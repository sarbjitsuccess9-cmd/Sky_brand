# Videos & YouTube

Admin → **Videos & YouTube** (`/admin/youtube`, permission module `youtube`) lets staff add a video once: it is sent to the Sky Brand YouTube channel through the YouTube Data API and also gets its own page on the site.

## Flow
1. **Connect** (`/api/youtube/connect` → Google consent → `/api/youtube/callback`). Scopes: `youtube.upload`, `youtube.readonly`. `access_type=offline` + `prompt=consent` so Google returns a refresh token; it is stored AES-GCM encrypted (`features/gateways/crypto`) in `sky_youtube_channel` (single row, id 1). One-time nonce cookie `sky_yt_state` (path `/api/youtube`), same staff session required.
2. **Add a video**: the form saves the details as a `draft` row in `sky_videos` (server action `createVideoDraft`), then the browser PUTs the file to `/api/admin/youtube/file/<id>`. The route streams it to `<STORAGE_DIR>/private/videos` (never into memory; same-origin check; staff + `youtube:edit`; max `YOUTUBE_MAX_MB`, default 512), identifies it from its first bytes (MP4/MOV/WebM only), marks it `queued` and starts the upload in the background.
3. **Publish** (`features/youtube/publish.ts`): claims the row (`uploading`), refreshes the access token, runs a resumable upload in 8 MiB chunks (`api.ts`), stores `youtube_id`, sets `published`, deletes the local file unless `YOUTUBE_KEEP_FILES=1`. Failures set `failed` with a plain-language reason (quota, revoked token, no channel…) and a **Send to YouTube** button retries. A row stuck in `uploading` for 20 minutes (server restart) can be retried.
4. **On the site**: public + `show_on_site` videos appear at `/videos` and `/videos/<slug>` (ISR, 10 min; privacy-friendly `youtube-nocookie` embed, `VideoObject` JSON-LD, thumbnail from `i.ytimg.com`) and in the sitemap chunk `videos-1.xml` with `video:player_loc`.

## Tables (migration 190)
`sky_youtube_channel`, `sky_videos` (status `draft|queued|uploading|published|failed`, privacy `public|unlisted|private`).

## Env
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (same client as Google sign-in; add redirect URI `<APP_URL>/api/youtube/callback`), `YOUTUBE_MAX_MB`, `YOUTUBE_KEEP_FILES`. Test overrides: `YOUTUBE_AUTH_URL`, `YOUTUBE_OAUTH_BASE`, `YOUTUBE_API_BASE`, `YOUTUBE_UPLOAD_BASE` (point them at a mock server).

## Honest limits
- Each upload costs 1,600 quota units of the 10,000 daily default (about 6 videos a day). More needs a quota request to Google.
- Videos uploaded by an API project Google has not audited can be locked to private; apply for the audit if it happens.
- Custom thumbnails are set in YouTube Studio (the API needs a verified channel).
- Tested end to end against a mock Google server (connect, 3-chunk upload, public pages, sitemap). It has not been run against the real Google API from this environment.
- Extension point: other upload spots (webinar replays, MLM media, vlog posts) can call `createVideoDraft` + the file route, or insert into `sky_videos` and call `publishInBackground(id)`.

# Security centre
`/admin/security` (module `security`): protection checklist (secret staff path, 2FA coverage, trusted IP header, HTTPS, session secret, IP rules), current lock-outs from `sky_auth_lock` with an audited **Unlock**, failed staff sign-ins (`sky_staff_logins`), top failing addresses and new devices (`sky_staff_devices`). Read-mostly; never deletes audit or sign-in records.

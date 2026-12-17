# Admin first login — set the main admin's password

The seed creates one staff account, **admin@skybrand.in** (Owner), with a published starter password. Treat it as "no password yet".
Do not sign in with it on a live site. Choose a real password in one of two ways. Both end the same way: the starter password stops
working and every old sign-in of that account is closed.

## A. One-time link (recommended)

1. On the server (hosting shell or SSH, in the app folder, with the live `.env` values loaded):
   ```bash
   APP_URL=https://your-domain node --env-file-if-exists=.env.local scripts/admin-set-password.mjs --link admin@skybrand.in
   ```
   It prints: `https://your-domain/admin/setup-password?token=...`
   (`APP_URL` is only used to write the address; set it to your real site so the link is right.)
2. Open the link within **30 minutes**. It works **once**. Choose a password: 12+ characters, a letter and a digit, nothing common, not your
   e-mail or name. Save it in a password manager.
3. You land on the staff sign-in with a "Password saved" note. Sign in at your staff address (see "Secret address" below).
4. In production the first sign-in of an Owner sends you to **My account** to switch on 2-step sign-in: scan the QR code with an
   authenticator app, type the 6-digit code, and **save the 8 recovery codes** somewhere safe (each works once).
5. Done. Open **Admin > Staff** to add the rest of the team.

Lost or expired link: run the command again; a new link cancels the older ones.

## B. Set the password straight from the server

```bash
node --env-file-if-exists=.env.local scripts/admin-set-password.mjs admin@skybrand.in        # asks twice, typing hidden
ADMIN_NEW_PASSWORD='your-new-password' node --env-file-if-exists=.env.local scripts/admin-set-password.mjs admin@skybrand.in   # no prompt
```
Add `--final` if the person should not be asked to change it again at their first sign-in. Use this for recovery too (a locked-out or
forgotten Owner). The command also clears that account's sign-in lock. `--list` shows who holds full access.

## From the admin screen (for other staff)

**Admin > Staff > open a person > "Send invite / reset link".** The person gets an e-mail with a one-time link (30 minutes for a reset,
7 days for a first invite). If e-mail is not set up, the page shows the link for you to pass on privately. Anyone with the right to edit
staff can do this, so keep that permission to the Owner.

## Secret address and network limits (set on the server, then redeploy)

| Variable | What it does |
|---|---|
| `ADMIN_LOGIN_PATH=/sky-desk-x7k2q9` | The staff sign-in lives only at this address. `/admin/login` and `/admin` then answer 404 to anyone who is not signed in. One word, 6-60 letters, digits, `-` or `_`. Do not share it in public places; it is never listed in `robots.txt`. |
| `ADMIN_ALLOWED_IPS=203.0.113.0/24,198.51.100.7` | Only these networks can open the staff area at all. One-time setup links still open from anywhere (the token proves it), but sign-in stays restricted. Needs `TRUSTED_IP_HEADER` or `TRUSTED_PROXY_HOPS` to be right (see `docs/SECURITY.md`). |
| `ADMIN_REQUIRE_2FA=1` / `0` | Two-step sign-in for Owner and full-access staff. On by default in production; `0` switches it off (not recommended). |
| `ADMIN_DISABLE_DEFAULT=1` | Refuse the starter password immediately in production. Without it, it is refused as soon as another full-access person has their own password. |
| `ADMIN_SESSION_HOURS` / `ADMIN_IDLE_MINUTES` | Staff sessions last at most 12 hours and end after 30 idle minutes (change within 1-72 h and 5-480 min). |
| `HIBP_CHECK=0` | Do not check new passwords against the breach list. |

After changing a variable, redeploy so the app picks it up. Bookmark the secret address.

## Troubleshooting

- **"Sign-in is paused":** too many wrong tries. Wait the time shown, or run mode B for that account (it clears the lock).
- **Lost the authenticator and recovery codes:** another Owner can disable 2-step for you under Admin > Staff; if you are the only Owner,
  run mode B (it sets a new password) and then ask for the 2-step reset directly in the database (`sky_staff_totp` row for your user id).
- **404 at /admin:** you are signed out and `ADMIN_LOGIN_PATH` is set. Use the secret address.
- **"This link isn't valid":** it was used, expired or replaced. Make a new one.
- **Red banner "still uses the starter password":** change it in My account or send yourself a link.

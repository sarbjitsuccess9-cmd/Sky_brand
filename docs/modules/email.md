# Email: your own SMTP mailbox + one-time codes (`src/features/email/mailer.ts`)

Transactional email goes out through **your own mailbox over SMTP** (nodemailer) — no paid email service, no per-email fee.
Use the mailbox that comes with your hosting (Hostinger) or any Gmail/Workspace account with an app password.

## Setup (once)
1. Create a mailbox on your domain (Hostinger → Emails → Create), e.g. `hello@your-domain.com`.
2. Set these environment variables (never commit real values):
```
SMTP_HOST=smtp.hostinger.com      # Gmail: smtp.gmail.com
SMTP_PORT=465                     # 587 with SMTP_SECURE=false also works (STARTTLS)
SMTP_SECURE=true
SMTP_USER=hello@your-domain.com   # the full mailbox address
SMTP_PASS=********                # the mailbox password (Gmail: an App Password)
MAIL_FROM="Sky Brand <hello@your-domain.com>"   # must be the same mailbox / domain
```
3. In your domain's DNS keep the SPF / DKIM records your host shows for the mailbox, so mail lands in the inbox, not spam.
4. Free mailboxes have daily/hourly sending limits set by the host (Hostinger and Gmail both cap it). The in-app
   notification pipeline already spreads sends and honours quiet hours/digests; for big broadcasts prefer in-app + push.

Without SMTP settings: **development** prints emails/codes to the server console (`devNote`); **production** only logs a warning, never the content.

## Exports
```ts
import { sendEmail, emailEnabled, createEmailOtp, verifyEmailOtp } from "@/features/email/mailer";

emailEnabled(): boolean
sendEmail({ to, subject, templateParams: { message }, html? }): Promise<{ sent: boolean; devNote?: string }>   // never throws

createEmailOtp(purpose, subjectKey, email, ttlMin = 10): Promise<{ ok: boolean; sent: boolean; devNote?: string; error?: string }>
verifyEmailOtp(purpose, subjectKey, code): Promise<{ ok: boolean; email?: string; error?: string }>
```
- `templateParams.message` is the plain-text body; a simple branded HTML version (clickable links) is generated automatically. Other keys are ignored (kept so older callers still compile).
- `purpose` = what the code is for (`mlm_profile`, `email_change`, `login`…); `subjectKey` = who, e.g. `"network:17"`. A new code cancels older unused ones for the same pair.
- Only an **HMAC-SHA256 hash** of the 6-digit code is stored (`sky_email_otps`, migration `062_email_otp.sql`, keyed with `SESSION_SECRET`). 5 wrong guesses lock a code; a correct code works once.
- Limits: 3 codes per email+purpose per 10 min, 10 codes per IP per hour, 30 verify attempts per IP per hour. Errors are generic and never contain the email.
- `src/features/auth/mail.ts` (`sendMail`, password reset) uses the same SMTP transport.

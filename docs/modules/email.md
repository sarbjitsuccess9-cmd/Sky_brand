# Email: EmailJS + one-time codes (`src/features/email/emailjs.ts`)

Transactional email through the **EmailJS REST API** — no SMTP, no extra package.

## Setup (once)
1. emailjs.com → **Email Services** → add one (Gmail/Outlook/…) → copy its **Service ID**.
2. **Email Templates** → create one. Set *To email* = `{{to_email}}`, *Subject* = `{{subject}}`, and put `{{message}}` in the body (the OTP mail also has `{{otp}}` / `{{expires_in}}`).
3. Account → **General** → *Public Key*; Account → **Security** → *Private Key* (accessToken).
4. Account → **Security** → switch **ON "Allow EmailJS API for non-browser applications"** — without it the API answers 403 for server calls.
5. `.env.local` (never commit real values):
```
EMAILJS_SERVICE_ID=service_xxx
EMAILJS_TEMPLATE_ID=template_xxx
EMAILJS_PUBLIC_KEY=xxxx
EMAILJS_PRIVATE_KEY=xxxx
```
Without keys: **development** prints emails/codes to the server console (the function returns `devNote`); **production** only logs a warning, never the content.

## Exports
```ts
import { sendEmail, emailjsEnabled, createEmailOtp, verifyEmailOtp } from "@/features/email/emailjs";

emailjsEnabled(): boolean
sendEmail({ to, subject, templateParams?, templateId? }): Promise<{ sent: boolean; devNote?: string }>   // never throws

createEmailOtp(purpose, subjectKey, email, ttlMin = 10): Promise<{ ok: boolean; sent: boolean; devNote?: string; error?: string }>
verifyEmailOtp(purpose, subjectKey, code): Promise<{ ok: boolean; email?: string; error?: string }>
```
- `purpose` = what the code is for (`mlm_profile`, `email_change`, `login`…); `subjectKey` = who, e.g. `"network:17"`. A new code cancels older unused ones for the same pair.
- Only an **HMAC-SHA256 hash** of the 6-digit code is stored (`sky_email_otps`, migration `062_email_otp.sql`, keyed with `SESSION_SECRET`). 5 wrong guesses lock a code; a correct code works once.
- Limits: 3 codes per email+purpose per 10 min, 10 codes per IP per hour, 30 verify attempts per IP per hour. Errors are generic ("That code isn't right or has expired") and never contain the email.
- `ok:true, sent:false, devNote` = dev without keys (code is in the server console). `ok:false` = show `error` to the user.
- Keep the email out of URLs; pass it only in the form body / server action.

`src/features/auth/mail.ts` (`sendMail`, used by password reset) now sends via EmailJS when its keys exist, otherwise Resend, otherwise the dev console.

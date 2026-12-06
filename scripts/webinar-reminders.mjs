// Emails registrants 24 hours and 1 hour before a webinar (through src/features/email/emailjs.ts → sendEmail).
// Safe to run as often as you like: every registration is claimed once per reminder (reminder_24h_at / reminder_1h_at).
//
//   node --env-file-if-exists=.env.local scripts/webinar-reminders.mjs            # send everything due now
//   node --env-file-if-exists=.env.local scripts/webinar-reminders.mjs --dry      # only print who would get one
//   node --env-file-if-exists=.env.local scripts/webinar-reminders.mjs --mark-unsent   # without EmailJS keys (dev), still mark as done
//
// Not scheduled automatically. Run it every 15 minutes with cron, e.g.
//   */15 * * * *  cd /app && node --env-file=.env.local scripts/webinar-reminders.mjs
// Docs: docs/modules/webinars.md → "Reminders".
import { register } from "node:module";

register("./webinar-hook.mjs", import.meta.url);

const args = new Set(process.argv.slice(2));
const { runReminders } = await import("../src/features/webinars/reminders.ts");
const res = await runReminders({ dry: args.has("--dry"), markUnsent: args.has("--mark-unsent") });
console.log(`24h reminders: ${res["24h"].sent}/${res["24h"].due} sent · 1h reminders: ${res["1h"].sent}/${res["1h"].due} sent${args.has("--dry") ? " (dry run)" : ""}`);
process.exit(0);

import { createHash } from "node:crypto";

// One password policy for every account type. Pure checks first (instant, offline), then an optional k-anonymity breach lookup.
//   customers / sellers / network / franchise / pros:  8+ characters, not on the common-password list, not your e-mail / name
//   staff:                                             12+ characters with a letter and a number
// bcrypt only reads the first 72 bytes, so anything longer would be silently cut; we refuse it instead.

const COMMON = new Set(
  (
    "password password1 password12 password123 password1234 passw0rd p@ssw0rd p@ssword 12345678 123456789 1234567890 12345678910 123123123 111111111 000000000 " +
    "qwerty123 qwertyuiop qwerty12 qwerty1234 1q2w3e4r 1q2w3e4r5t 1qaz2wsx zaq12wsx asdfghjkl asdf1234 zxcvbnm1 zxcvbnm123 iloveyou iloveyou1 iloveyou123 " +
    "admin123 admin1234 admin12345 administrator adminadmin welcome welcome1 welcome123 welcome@123 letmein letmein1 letmein123 monkey123 dragon123 football1 " +
    "baseball1 superman1 batman123 sunshine1 princess1 master123 shadow123 trustno1 abc12345 abcd1234 abcdefgh abcd@1234 test1234 test12345 testtest guest123 " +
    "changeme changeme1 changeme123 default123 sky12345 skybrand skybrand1 skybrand123 skybrand@123 sky@12345 skyadmin skyadmin1 india123 india@123 india1234 " +
    "bharat123 jaishreeram krishna123 ganesh123 shiva123 omnamah1 mumbai123 delhi123 delhi@123 kolkata1 chennai1 hyderabad1 bangalore1 pune1234 iloveindia " +
    "ramesh123 suresh123 rahul123 rohit123 amit1234 priya123 neha1234 pooja123 sachin10 sachin123 virat123 virat18 dhoni777 cricket1 cricket123 passw0rd1 " +
    "pass1234 pass@123 pass@1234 pass12345 user1234 user@123 login123 login1234 master12 hello123 hello1234 hello@123 qazwsx123 qazwsxedc q1w2e3r4 q1w2e3r4t5 " +
    "mypassword mypassword1 secret123 secret1234 computer1 internet1 samsung1 whatever1 freedom1 starwars1 pokemon1 naruto123 google123 facebook1 youtube1 " +
    "9876543210 987654321 0987654321 1111111111 2222222222 11111111 22222222 55555555 66666666 77777777 88888888 99999999 00000000 12341234 12121212 13131313 " +
    "aaaaaaaa aaaa1111 aaaaaa11 zzzzzzzz qqqqqqqq 1234qwer qwer1234 qwer4321 asd12345 asdasd123 asdfasdf asdf@1234 zxc12345 poiuytrewq lkjhgfdsa mnbvcxz1"
  ).split(/\s+/),
);

export type PasswordContext = { email?: string | null; name?: string | null; staff?: boolean };

const byteLen = (s: string) => Buffer.byteLength(s, "utf8");

/** null = fine, otherwise a plain sentence for the person. */
export function passwordProblem(pw: string, ctx: PasswordContext = {}): string | null {
  const min = ctx.staff ? 12 : 8;
  if (pw.length < min) return `Use at least ${min} characters for your password.`;
  if (byteLen(pw) > 72) return "That password is too long — use 72 characters or fewer.";
  if (ctx.staff && (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw))) return "Mix letters and at least one number.";
  if (/^(.)\1+$/.test(pw)) return "That password is too easy to guess. Mix different characters.";
  const lower = pw.toLowerCase();
  const compact = lower.replace(/[^a-z0-9]/g, "");
  if (COMMON.has(lower) || COMMON.has(compact)) return "That password is on the list of passwords attackers try first. Pick something less common.";
  if (/^(0123456789|1234567890|abcdefghij|qwertyuiop)/.test(compact) && compact.length <= 12) return "That password is too easy to guess. Mix different characters.";
  const local = (ctx.email ?? "").split("@")[0]?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? "";
  if (local.length >= 4 && compact.includes(local)) return "Your password shouldn't contain your e-mail name.";
  const first = (ctx.name ?? "").split(/\s+/)[0]?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? "";
  if (first.length >= 4 && compact.startsWith(first) && compact.length <= first.length + 4) return "Your password shouldn't be just your name.";
  return null;
}

/**
 * Have Have-I-Been-Pwned's public lists seen this password? Sends only the first 5 characters of its SHA-1 (k-anonymity), never the password.
 * Fails open (returns false) on any network trouble so a blocked outbound call can never lock people out. Off with HIBP_CHECK=0.
 */
export async function breachedPassword(pw: string): Promise<boolean> {
  if ((process.env.HIBP_CHECK ?? "1") === "0") return false;
  try {
    const sha = createHash("sha1").update(pw).digest("hex").toUpperCase();
    const res = await fetch(`https://api.pwnedpasswords.com/range/${sha.slice(0, 5)}`, {
      headers: { "Add-Padding": "true", "user-agent": "SkyBrand-PasswordCheck/1" },
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (!res.ok) return false;
    const suffix = sha.slice(5);
    for (const line of (await res.text()).split("\n")) {
      const [h, count] = line.trim().split(":");
      if (h === suffix && Number(count) > 0) return true;
    }
  } catch {
    /* offline / blocked: fail open */
  }
  return false;
}

/** Full check used by every action that sets a password. null = accepted. */
export async function checkPassword(pw: string, ctx: PasswordContext = {}): Promise<string | null> {
  const p = passwordProblem(pw, ctx);
  if (p) return p;
  if (await breachedPassword(pw)) return "That password has appeared in a public data breach. Please choose a different one.";
  return null;
}

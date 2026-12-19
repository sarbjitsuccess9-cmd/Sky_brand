import Link from "next/link";
import { requirePermission, can } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge } from "@/components/ui/Bits";
import { env } from "@/lib/env";
import { query, one } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { uploadsWritable } from "@/lib/storage";
import { unlockAction } from "@/features/admin/security/actions";

export const metadata = { title: "Security centre" };
export const dynamic = "force-dynamic";

type Check = { label: string; ok: boolean; detail: string; fix?: string };

const mask = (k: string) => { // "acct:name@example.com" → "acct:na***@example.com"; IPs are shown as they are
  const [kind, ...rest] = k.split(":"); const v = rest.join(":");
  if (kind !== "acct") return k;
  const [u, d] = v.split("@");
  return `acct:${(u ?? "").slice(0, 2)}***${d ? `@${d}` : ""}`;
};

export default async function SecurityCentre() {
  await requirePermission("security", "view");
  const edit = await can("security", "edit");
  const uploads = await uploadsWritable();
  const [staff, totp, locks, fails, byIp, devices, rules] = await Promise.all([
    one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE status = 1").catch(() => null),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_staff_totp t JOIN users u ON u.id = t.user_id WHERE t.enabled = 1 AND u.status = 1").catch(() => null),
    query<{ k: string; fails: number; locked_until: string }>("SELECT k, fails, locked_until FROM sky_auth_lock WHERE locked_until > NOW() ORDER BY locked_until DESC LIMIT 50").catch(() => []),
    query<{ login: string; reason: string | null; ip: string | null; user_agent: string | null; created_at: string }>("SELECT login, reason, ip, user_agent, created_at FROM sky_staff_logins WHERE success = 0 ORDER BY id DESC LIMIT 40").catch(() => []),
    query<{ ip: string; n: number }>("SELECT ip, COUNT(*) AS n FROM sky_staff_logins WHERE success = 0 AND created_at > NOW() - INTERVAL 24 HOUR AND ip IS NOT NULL GROUP BY ip ORDER BY n DESC LIMIT 8").catch(() => []),
    query<{ user_id: number; name: string; last_ip: string | null; user_agent: string | null; first_seen: string }>("SELECT d.user_id, CONCAT(u.firstname, ' ', u.lastname) AS name, d.last_ip, d.user_agent, d.first_seen FROM sky_staff_devices d JOIN users u ON u.id = d.user_id WHERE d.first_seen > NOW() - INTERVAL 14 DAY ORDER BY d.first_seen DESC LIMIT 30").catch(() => []),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_staff_ip_rules").catch(() => null),
  ]);
  const nStaff = Number(staff?.n ?? 0), nTotp = Number(totp?.n ?? 0);
  const secretPath = env.adminLoginPath !== "/admin/login";
  const checks: Check[] = [
    { label: "Secret staff sign-in address", ok: secretPath, detail: secretPath ? "Staff sign in at a private address, not /admin/login." : "Staff sign in at the public /admin/login address.", fix: "Set ADMIN_LOGIN_PATH to a long random path (docs/SECURITY.md) and restart." },
    { label: "Two-step sign-in coverage", ok: nStaff > 0 && nTotp === nStaff, detail: `${nTotp} of ${nStaff} active staff have an authenticator app set up.`, fix: "Ask everyone without it to open Account → Two-step sign-in." },
    { label: "Real visitor address is trusted correctly", ok: Boolean(process.env.TRUSTED_IP_HEADER || process.env.TRUSTED_PROXY_HOPS), detail: process.env.TRUSTED_IP_HEADER ? `Using the ${process.env.TRUSTED_IP_HEADER} header.` : process.env.TRUSTED_PROXY_HOPS ? `Counting ${process.env.TRUSTED_PROXY_HOPS} proxy hop(s).` : "Not set: lock-outs and IP rules may see your host's address instead of the visitor's.", fix: "Set TRUSTED_IP_HEADER (e.g. cf-connecting-ip) or TRUSTED_PROXY_HOPS to match your host." },
    { label: "Site is served over HTTPS", ok: env.appUrl.startsWith("https://"), detail: env.appUrl, fix: "Set APP_URL to the https address at build and start." },
    { label: "Session secret is set", ok: (process.env.SESSION_SECRET ?? "").length >= 32, detail: (process.env.SESSION_SECRET ?? "").length >= 32 ? "A long secret is configured." : "Missing or shorter than 32 characters.", fix: "Set SESSION_SECRET to 48+ random characters." },
    { label: "Photo and file uploads work", ok: uploads.ok, detail: uploads.detail, fix: "Set UPLOAD_DIR (or STORAGE_DIR) to a folder the app can write to and that survives redeploys, e.g. a folder outside the deployed code, then restart." },
    { label: "IP allow rules", ok: Number(rules?.n ?? 0) > 0, detail: Number(rules?.n ?? 0) > 0 ? `${rules?.n} rule(s) limit where staff can sign in from.` : "No sign-in address rules yet (optional, strongest for small offices).", fix: "Admin → Staff → Network rules." },
  ];
  const score = checks.filter((c) => c.ok).length;
  return (
    <div>
      <PageHeader title="Security centre" description="How well staff sign-in is protected right now, who is locked out, and what looked wrong lately. Nothing here shows passwords or codes." />
      <div className="space-y-5">
        <Panel title={`Protection: ${score} of ${checks.length} in place`}>
          <ul className="grid gap-3 md:grid-cols-2">
            {checks.map((c) => (
              <li key={c.label} className="rounded-xl border border-line p-3">
                <p className="flex items-center gap-2 text-[13px] font-semibold"><Badge tone={c.ok ? "ok" : "warn"}>{c.ok ? "OK" : "Fix"}</Badge>{c.label}</p>
                <p className="mt-1 text-[12.5px] text-muted">{c.detail}</p>
                {!c.ok && c.fix && <p className="mt-1 text-[12.5px] text-ink/80"><b>Do this:</b> {c.fix}</p>}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-muted">Always on: sign-in pauses after repeated failures (1, 2, 4 … minutes, up to 24 h), a new device sends an alert, the starter password cannot be used in production, and every change here is written to the <Link href="/admin/audit" className="text-brand underline">audit log</Link>.</p>
        </Panel>

        <Panel title={`Locked out right now (${locks.length})`}>
          {locks.length === 0 ? <p className="text-[13px] text-muted">Nobody is locked out.</p> : (
            <ul className="divide-y divide-line">{locks.map((l) => (
              <li key={l.k} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                <span><code>{mask(l.k)}</code> <span className="text-muted">· {l.fails} failed tries · paused until {formatDate(l.locked_until)}</span></span>
                {edit && <ActionForm action={unlockAction}><input type="hidden" name="k" value={l.k} /><SubmitButton size="sm">Unlock</SubmitButton></ActionForm>}
              </li>))}
            </ul>)}
        </Panel>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Most failed sign-ins by address (24 h)">
            {byIp.length === 0 ? <p className="text-[13px] text-muted">No failed sign-ins in the last day.</p> : <ul className="space-y-1 text-[13px]">{byIp.map((r) => <li key={r.ip} className="flex justify-between"><code>{r.ip}</code><span className="text-muted">{r.n} failed</span></li>)}</ul>}
          </Panel>
          <Panel title="New devices (14 days)">
            {devices.length === 0 ? <p className="text-[13px] text-muted">No new devices.</p> : <ul className="space-y-1.5 text-[12.5px]">{devices.map((d, i) => <li key={i}><b>{d.name}</b> <span className="text-muted">· {formatDate(d.first_seen)} · {d.last_ip ?? "unknown address"} · {(d.user_agent ?? "").slice(0, 60)}</span></li>)}</ul>}
          </Panel>
        </div>

        <Panel title="Recent failed staff sign-ins">
          {fails.length === 0 ? <p className="text-[13px] text-muted">None recorded.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-left text-[12.5px]"><thead className="text-muted"><tr><th className="py-1 pr-3">When</th><th className="pr-3">Typed</th><th className="pr-3">Why</th><th className="pr-3">Address</th></tr></thead>
              <tbody>{fails.map((f, i) => <tr key={i} className="border-t border-line"><td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(f.created_at)}</td><td className="pr-3">{mask(`acct:${f.login}`).slice(5)}</td><td className="pr-3">{f.reason ?? "wrong details"}</td><td className="pr-3"><code>{f.ip ?? "—"}</code></td></tr>)}</tbody></table></div>)}
        </Panel>
      </div>
    </div>
  );
}

import Link from "next/link";
import { formatDate, timeAgo } from "@/lib/format";
import { Badge } from "@/components/ui/Bits";
import { moduleLabel } from "../modules";
import type { AuditRow } from "../audit";
import { td, th } from "./AdminUI";

function pretty(s: string | null) {
  if (!s) return null;
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
}

const tone = (a: string) => (/delete|suspend|remove|revoke|blocked/.test(a) ? "sale" : /create|reactivate|accept|invite/.test(a) ? "ok" : /export|login/.test(a) ? "muted" : "brand");

/** Audit rows as a table; rows with before/after data expand. */
export function AuditTable({ rows, compact }: { rows: AuditRow[]; compact?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-[13px]">
        <thead className="border-b border-line bg-mist/60">
          <tr>
            <th className={th}>When</th>
            {!compact && <th className={th}>Who</th>}
            <th className={th}>Action</th>
            <th className={th}>What</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const b = pretty(r.before_json);
            const a = pretty(r.after_json);
            return (
              <tr key={r.id} className="align-top hover:bg-mist/40">
                <td className={`${td} whitespace-nowrap text-muted`} title={formatDate(r.created_at, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}>{timeAgo(r.created_at)}</td>
                {!compact && (
                  <td className={td}>
                    {r.staff_id ? <Link href={`/admin/staff/${r.staff_id}`} className="font-medium hover:text-brand">{r.staff_name || `#${r.staff_id}`}</Link> : <span className="text-muted">{r.staff_name || r.staff_email || "System"}</span>}
                    {r.role_name && <span className="block text-[11px] text-faint">{r.role_name}</span>}
                  </td>
                )}
                <td className={td}>
                  <Badge tone={tone(r.action)}>{r.action}</Badge>
                  {r.module && <span className="mt-0.5 block text-[11px] text-faint">{moduleLabel(r.module)}</span>}
                </td>
                <td className={`${td} max-w-[420px]`}>
                  <p className="break-words">{r.detail || "—"}</p>
                  {(r.target_type || r.ip) && (
                    <p className="mt-0.5 text-[11px] text-faint">
                      {r.target_type && <>on {r.target_type}{r.target_id ? ` #${r.target_id}` : ""}</>}
                      {r.ip && <>{r.target_type ? " · " : ""}{r.ip}</>}
                    </p>
                  )}
                  {(b || a) && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-[11px] font-semibold text-brand">before / after</summary>
                      <div className="mt-1 grid gap-2 sm:grid-cols-2">
                        {b && <pre className="max-h-48 overflow-auto rounded-lg bg-mist p-2 text-[11px] leading-snug">{b}</pre>}
                        {a && <pre className="max-h-48 overflow-auto rounded-lg bg-brand-50 p-2 text-[11px] leading-snug">{a}</pre>}
                      </div>
                    </details>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

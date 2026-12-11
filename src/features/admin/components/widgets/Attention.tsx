import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { can } from "../../access";
import { attentionCounts } from "../../dashboard";
import { Panel } from "../AdminUI";

/** Everything that is waiting on a person, most urgent first. Only shows what this staff member can act on. */
export async function Attention() {
  const all = await attentionCounts();
  const perms = await Promise.all(all.map((a) => can(a.module, "view")));
  const rows = all.filter((_, i) => perms[i]).sort((a, b) => Number(b.count > 0) - Number(a.count > 0) || (b.tone === "sale" ? 1 : 0) - (a.tone === "sale" ? 1 : 0));
  const open = rows.filter((r) => r.count > 0);
  return (
    <Panel title="Needs attention" action={<span className="text-[12px] text-muted">{open.length ? `${open.length} queue${open.length === 1 ? "" : "s"}` : "all clear"}</span>} bodyClass="p-0" className="h-full">
      {open.length === 0 ? (
        <p className="flex items-center gap-2 p-4 text-sm text-muted"><CheckCircle2 className="size-4 text-ok" /> Nothing is waiting on you right now.</p>
      ) : (
        <ul className="divide-y divide-line">
          {open.map((a) => (
            <li key={a.label}>
              <Link href={a.href} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-mist/60">
                <span className={cn("grid h-7 min-w-7 place-items-center rounded-full px-2 text-[12px] font-bold tabular-nums", a.tone === "sale" ? "bg-sale/10 text-sale" : a.tone === "warn" ? "bg-warn/10 text-warn" : "bg-brand-50 text-brand")}>{a.count}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{a.label}</span>
                  {a.oldest && <span className="block text-[11px] text-muted">oldest {timeAgo(a.oldest)}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

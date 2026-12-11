import Link from "next/link";
import { Panel } from "@/features/admin/components/AdminUI";
import { overview } from "../queries";

/** Dashboard card for /admin (registered in src/features/admin/widgets.ts, module "automation"). */
export async function AutomationCard() {
  const o = await overview();
  const bad = o.errors24 + o.failedHooks + o.deadHooks + o.jobsFailed;
  const rows: [string, number, boolean][] = [
    ["Rules on", o.rulesOn, false],
    ["Runs in the last 24 hours", o.runs24, false],
    ["Rule errors (24 h)", o.errors24, o.errors24 > 0],
    ["Webhooks waiting to retry", o.failedHooks + o.deadHooks, o.failedHooks + o.deadHooks > 0],
    ["Open automation tasks", o.openTasks, false],
  ];
  return (
    <Panel title="Automation" action={<Link href="/admin/automation" className="text-[12px] font-semibold text-brand">Open</Link>} className="h-full" bodyClass="p-0">
      <ul className="divide-y divide-line text-[13px]">
        {rows.map(([label, n, warn]) => (
          <li key={label} className="flex items-center justify-between px-4 py-2.5">
            <span className="text-muted">{label}</span>
            <b className={warn ? "text-warn" : undefined}>{n}</b>
          </li>
        ))}
      </ul>
      <p className="px-4 pb-3 pt-2 text-[12px] text-faint">{bad ? `${bad} thing${bad === 1 ? "" : "s"} to look at.` : "Everything is running."}</p>
    </Panel>
  );
}

import Link from "next/link";
import { cn } from "@/lib/utils";
import { systemHealth } from "../../dashboard";
import { Panel } from "../AdminUI";

const DOT = { ok: "bg-ok", warn: "bg-warn", off: "bg-faint" } as const;
const WORD = { ok: "OK", warn: "Check", off: "Not set up" } as const;

export async function Health() {
  const rows = await systemHealth();
  const bad = rows.filter((r) => r.state === "warn").length;
  return (
    <Panel title="System health" action={<span className={cn("text-[12px] font-medium", bad ? "text-warn" : "text-ok")}>{bad ? `${bad} to check` : "healthy"}</span>} bodyClass="p-0" className="h-full">
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const inner = (
            <>
              <span className={cn("size-2.5 shrink-0 rounded-full", DOT[r.state])} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium">{r.label}</span>
                <span className="block truncate text-[11.5px] text-muted" title={r.detail}>{r.detail}</span>
              </span>
              <span className={cn("shrink-0 text-[11px] font-semibold", r.state === "ok" ? "text-ok" : r.state === "warn" ? "text-warn" : "text-faint")}>{WORD[r.state]}</span>
            </>
          );
          return <li key={r.id}>{r.href ? <Link href={r.href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-mist/60">{inner}</Link> : <div className="flex items-center gap-3 px-4 py-2.5">{inner}</div>}</li>;
        })}
      </ul>
    </Panel>
  );
}

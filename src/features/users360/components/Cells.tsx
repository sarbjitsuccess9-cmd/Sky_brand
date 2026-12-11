import Link from "next/link";
import { Badge } from "@/components/ui/Bits";
import { Panel, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { cn } from "@/lib/utils";
import type { Cell, Stat, TableSection, Tone } from "../types";
import { RevealButton } from "./RevealButton";

const badgeTone = (t: Tone | undefined) => (t === "dark" ? "dark" : t === "muted" || !t ? "muted" : t);

export function CellView({ cell, role, id }: { cell: Cell; role: string; id: number }) {
  if (cell === null || cell === undefined || cell === "") return <span className="text-faint">—</span>;
  if (typeof cell === "string" || typeof cell === "number") return <>{cell}</>;
  if (cell.t === "reveal" && cell.href?.startsWith("doc:")) return <RevealButton role={role} id={id} rkey={cell.href} label="Open file" />;
  if (cell.tone && !cell.href) return <Badge tone={badgeTone(cell.tone)} className="capitalize">{cell.t}</Badge>;
  const inner = <span className={cn(cell.mono && "font-mono text-[12px]")}>{cell.t}</span>;
  if (cell.href) return <Link href={cell.href} className="font-medium text-brand hover:underline">{inner}</Link>;
  return inner;
}

export function StatStrip({ stats }: { stats?: Stat[] }) {
  if (!stats?.length) return null;
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
      {stats.map((s) => (
        <StatCard key={s.label} label={s.label} value={s.value} hint={s.hint} tone={s.tone === "muted" ? "brand" : s.tone} />
      ))}
    </div>
  );
}

export function SectionTable({ section, role, id }: { section: TableSection; role: string; id: number }) {
  const { columns, rows } = section;
  return (
    <Panel title={section.title} className="mb-4" bodyClass="p-0">
      {columns.length === 0 ? (
        <p className="p-4 text-[13px] text-muted">{section.empty}</p>
      ) : rows.length === 0 ? (
        <p className="p-4 text-[13px] text-muted">{section.empty}</p>
      ) : (
        <Table head={columns.map((c) => <th key={c.key} className={cn(th, c.align === "right" && "text-right")}>{c.label}</th>)} className="rounded-none border-0">
          {rows.map((r, i) => (
            <tr key={i} className="hover:bg-mist/40">
              {columns.map((c) => (
                <td key={c.key} className={cn(td, "max-w-[340px]", c.align === "right" && "text-right tabular-nums")}>
                  <CellView cell={r[c.key]} role={role} id={id} />
                </td>
              ))}
            </tr>
          ))}
        </Table>
      )}
      {section.note && <p className="border-t border-line px-4 py-2.5 text-[12px] text-muted">{section.note}</p>}
    </Panel>
  );
}

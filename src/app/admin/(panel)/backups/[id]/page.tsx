import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { one } from "@/lib/db";
import { readBackup } from "@/features/staffv2/retention";

export const metadata = { title: "Backup viewer" };
export const dynamic = "force-dynamic";
const PAGE = 50;

/** Hide phones and e-mail addresses inside values — the viewer is for checking what was saved, not for reading people's details. */
const mask = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.replace(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, (m) => `${m[0]}***@${m.split("@")[1]}`).replace(/(?<!\d)(\+?\d[\d\s-]{7,}\d)(?!\d)/g, (m) => `${"*".repeat(Math.max(0, m.length - 4))}${m.slice(-4)}`).slice(0, 160);
};

export default async function BackupViewer({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("backups", "export");
  const { id } = await params;
  const sp = await searchParams;
  const b = await one<{ id: number; file_name: string; class_key: string; row_count: number; deleted_at: string | null; created_at: string }>("SELECT id, file_name, class_key, row_count, deleted_at, created_at FROM sky_backups WHERE id = ?", [Number(id) || 0]);
  if (!b || b.deleted_at) notFound();
  const page = Math.max(1, Number(sp.page) || 1);
  const first = await readBackup(b.file_name, null, 0, 0);
  const table = sp.table && first.tables[sp.table] ? sp.table : Object.keys(first.tables)[0] ?? null;
  const { rows, more } = await readBackup(b.file_name, table, (page - 1) * PAGE, PAGE);
  if (page === 1) await audit({ action: "backup.view", module: "backups", targetType: "backup", targetId: b.id, detail: `${table ?? "empty"} (read only)` });
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].slice(0, 12);
  const href = (t: string | null, p: number) => `/admin/backups/${b.id}?table=${t ?? ""}&page=${p}`;
  return (
    <div>
      <PageHeader title={`Backup #${b.id} · ${b.class_key}`} description={`Read-only view. Phones and e-mail addresses are hidden. ${b.row_count.toLocaleString("en-IN")} rows saved.`} actions={<Link href="/admin/backups?tab=backups" className="text-[13px] font-semibold text-brand">Back to backups</Link>} />
      <div className="mb-3 flex flex-wrap gap-2">{Object.entries(first.tables).map(([t, n]) => <Link key={t} href={href(t, 1)}><Badge tone={t === table ? "dark" : "muted"}>{t} · {n}</Badge></Link>)}</div>
      {rows.length === 0 ? <p className="rounded-2xl border border-line bg-white p-6 text-center text-sm text-muted">This backup is empty.</p> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[640px] text-[12px]"><thead className="border-b border-line bg-mist/60"><tr>{cols.map((c) => <th key={c} className="whitespace-nowrap px-3 py-2 text-left font-semibold text-faint">{c}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="max-w-[260px] truncate px-3 py-1.5 align-top" title={mask(r[c])}>{mask(r[c])}</td>)}</tr>)}</tbody></table>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-[13px] text-muted"><span>Page {page}</span><span className="flex gap-3">{page > 1 && <Link className="font-semibold text-brand" href={href(table, page - 1)}>Previous</Link>}{more && <Link className="font-semibold text-brand" href={href(table, page + 1)}>Next</Link>}</span></div>
    </div>
  );
}

import Link from "next/link";
import { businessImage } from "@/lib/media";
import { listModules, moduleCategories } from "@/features/admin/queries";
import { PageHeader, Table, Thumb, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { ModuleEdit, ModuleToggle } from "@/features/admin/components/MiscForms";
import { EmptyState } from "@/components/ui/Bits";

export const metadata = { title: "Business types" };

export default async function BusinessTypesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [mods, cats] = await Promise.all([listModules(sp.q, sp.category), moduleCategories()]);
  const active = mods.filter((m) => m.is_active).length;
  return (
    <div>
      <PageHeader title="Business types" description={`${mods.length} shown · ${active} offered in the Business Engine wizard (business_modules). Hidden types stay saved for existing users.`} />
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search name, key or tag…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="category" defaultValue={sp.category ?? ""} aria-label="Group">
          <option value="">All groups</option>
          {cats.map((c) => (
            <option key={c} value={c}>
              {c[0]!.toUpperCase() + c.slice(1)}
            </option>
          ))}
        </AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
        {(sp.q || sp.category) && (
          <Link href="/admin/business-types" className="text-[13px] font-medium text-muted hover:text-ink">
            Clear
          </Link>
        )}
      </form>
      {mods.length === 0 ? (
        <EmptyState title="No business types match" />
      ) : (
        <Table
          head={
            <>
              <th className={th}>Business type</th>
              <th className={th}>Group</th>
              <th className={`${th} text-right`}>In use</th>
              <th className={th}>Wizard</th>
              <th className={th} />
            </>
          }
        >
          {mods.map((m) => (
            <tr key={m.id} className={m.is_active ? "hover:bg-mist/50" : "bg-mist/40 text-muted"}>
              <td className={td}>
                <div className="flex items-center gap-3">
                  <Thumb src={businessImage(m.category)} className="size-10 rounded-xl" />
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{m.name}</p>
                    <p className="max-w-md truncate text-[12px] text-muted">
                      <code className="font-mono">{m.module_key}</code> · {m.description}
                    </p>
                  </div>
                </div>
              </td>
              <td className={`${td} capitalize`}>{m.category ?? "—"}</td>
              <td className={`${td} text-right tabular-nums`}>{m.users}</td>
              <td className={td}>
                <div className="flex gap-1">
                  <ModuleToggle id={m.id} flag="is_active" on={m.is_active === 1} onLabel="Offered" offLabel="Hidden" />
                  <ModuleToggle id={m.id} flag="is_featured" on={m.is_featured === 1} onLabel="Featured" offLabel="Feature" />
                </div>
              </td>
              <td className={`${td} text-right`}>
                <ModuleEdit m={m} categories={cats} />
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

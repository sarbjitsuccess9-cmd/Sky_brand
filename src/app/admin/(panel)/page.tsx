import Link from "next/link";
import { Suspense } from "react";
import { requirePermission, can } from "@/features/admin/access";
import { myWidgetPrefs } from "@/features/admin/dashboard";
import { listWidgets, type WidgetSize } from "@/features/admin/widgets";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { CustomiseWidgets } from "@/features/admin/components/CustomiseWidgets";
import { cn } from "@/lib/utils";

export const metadata = { title: "Overview" };

const SPAN: Record<WidgetSize, string> = {
  full: "md:col-span-6 xl:col-span-12",
  wide: "md:col-span-6 xl:col-span-8",
  half: "md:col-span-3 xl:col-span-6",
  third: "md:col-span-3 xl:col-span-4",
};

function Skeleton({ size }: { size: WidgetSize }) {
  return <div className={cn("animate-pulse rounded-2xl border border-line bg-white", size === "full" ? "h-40" : "h-72")} aria-hidden />;
}

export default async function AdminOverview() {
  const me = await requirePermission("dashboard", "view");
  const prefs = await myWidgetPrefs(me.uid);
  const all = listWidgets();
  const perms = await Promise.all(all.map((w) => can(w.module, "view")));
  const allowed = all.filter((_, i) => perms[i]);
  const shown = allowed.filter((w) => !prefs.hidden.includes(w.id));
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div>
      <PageHeader
        eyebrow={today}
        title="Platform overview"
        description="Marketplace and Business Engine at a glance — trends compare the last 30 days with the 30 before."
        actions={
          <>
            <CustomiseWidgets widgets={allowed.map((w) => ({ id: w.id, title: w.title }))} hidden={prefs.hidden} />
            {(await can("documents")) && (
              <Link href="/admin/documents?status=pending" className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">Review documents</Link>
            )}
            {(await can("products", "edit")) && (
              <Link href="/admin/products" className="inline-flex h-10 items-center rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600">Add a product</Link>
            )}
          </>
        }
      />
      <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-6 xl:grid-cols-12">
        {shown.map((w) => (
          <div key={w.id} className={cn("min-w-0", SPAN[w.size])}>
            <Suspense fallback={<Skeleton size={w.size} />}>
              <w.Component />
            </Suspense>
          </div>
        ))}
      </div>
      {shown.length === 0 && <p className="rounded-2xl border border-dashed border-line bg-white p-8 text-center text-sm text-muted">All cards are hidden. Use Customise to bring some back.</p>}
    </div>
  );
}

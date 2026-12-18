import Link from "next/link";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { listAssets } from "@/features/devstudio/queries";
import { ASSET_KINDS, KIND_LABEL, isEdited } from "@/features/devstudio/types";
import { NewCustomForm } from "@/features/devstudio/components/NewCustomForm";

export const metadata = { title: "Developer & design" };

// Admin → Developer: every editable piece of the look, each with its DEFAULT code, the CURRENT code and a one-click reset.
export default async function DeveloperPage() {
  await requirePermission("developer", "view");
  const [assets, canEdit] = await Promise.all([listAssets(), can("developer", "edit")]);
  return (
    <div>
      <PageHeader title="Developer & design" description="Colours, logo, custom CSS, sign-in options, store designs and which parts are free or paid — all editable as code, with the original always one click away." />
      <div className="space-y-5">
        {ASSET_KINDS.map((kind) => {
          const rows = assets.filter((a) => a.kind === kind);
          if (!rows.length) return null;
          return (
            <Panel key={kind} title={`${KIND_LABEL[kind]} (${rows.length})`}>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {rows.map((a) => (
                  <li key={a.asset_key}>
                    <Link href={`/admin/developer/${encodeURIComponent(a.asset_key)}`} className="block rounded-xl border border-line p-3 transition hover:border-brand hover:shadow-card">
                      <p className="text-[14px] font-semibold">{a.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{a.description ?? a.asset_key}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge tone={isEdited(a) ? "brand" : "muted"}>{isEdited(a) ? "Edited" : "Default"}</Badge>
                        {a.status === "draft" && <Badge tone="warn">Draft</Badge>}
                        <Badge tone={a.is_paid ? "gold" : "ok"}>{a.is_paid ? `Paid · ${a.min_plan ?? "spark"}+` : "Free"}</Badge>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })}
        {canEdit && (
          <Panel title="Make something new">
            <NewCustomForm />
            <p className="mt-2 text-[12px] text-muted">Your own CSS or JSON snippets (new layouts, section styles, promo blocks). They are stored and versioned here; CSS items load on the site once published.</p>
          </Panel>
        )}
        <Panel title="Other things you can edit">
          <ul className="grid gap-2 text-[13px] sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["/admin/occasions", "Festival & remembrance logos, banners, rush hours"],
              ["/admin/pdf", "PDF starter templates, fonts and limits"],
              ["/admin/plans", "Plans, prices and what each plan includes"],
              ["/admin/app-config", "Announcement bar, tab bar, feature switches, maintenance"],
              ["/admin/banners", "Home hero banners and adverts"],
              ["/admin/seo/settings", "SEO, Content-Signal, analytics ids"],
            ].map(([href, label]) => (
              <li key={href}><Link href={href!} className="block rounded-xl border border-line px-3 py-2 hover:border-brand">{label} →</Link></li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

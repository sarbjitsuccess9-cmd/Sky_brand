import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { getAsset, listVersions, syncTemplateAssets } from "@/features/devstudio/queries";
import { AssetEditor } from "@/features/devstudio/components/AssetEditor";
import { one } from "@/lib/db";

export const metadata = { title: "Developer & design" };

export default async function DesignAssetPage({ params }: { params: Promise<{ key: string }> }) {
  await requirePermission("developer", "view");
  const { key: raw } = await params;
  const key = decodeURIComponent(raw);
  await syncTemplateAssets();
  const asset = await getAsset(key);
  if (!asset) notFound();
  const [versions, canEdit, tpl] = await Promise.all([
    listVersions(asset.id),
    can("developer", "edit"),
    asset.kind === "template" ? one<{ is_active: number }>("SELECT is_active FROM website_templates WHERE slug = ?", [key.slice("template.".length)]) : Promise.resolve(null),
  ]);
  return (
    <div>
      <PageHeader actions={<Link href="/admin/developer" className="text-[13px] font-semibold text-brand hover:underline">← All design items</Link>} title={asset.title} description={asset.description ?? asset.asset_key} />
      <AssetEditor asset={asset} versions={versions} canEdit={canEdit} templateActive={tpl ? !!tpl.is_active : undefined} />
    </div>
  );
}

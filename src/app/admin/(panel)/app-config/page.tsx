import { listConfigRows } from "@/features/appConfig/queries";
import { ConfigCard } from "@/features/appConfig/components/ConfigCard";
import { PageHeader } from "@/features/admin/components/AdminUI";

export const metadata = { title: "App settings" };

// Admin → App settings: everything in sky_app_config. Changes are live on the next page load (and via GET /api/app-config).
export default async function AppConfigPage() {
  const rows = await listConfigRows();
  return (
    <div>
      <PageHeader title="App settings" description="Announcement bar, maintenance, mobile app versions, feature switches, support contacts and the phone tab bar — no deploy needed." />
      <div className="grid gap-4 xl:grid-cols-2">
        {rows.map((r) => (
          <div key={r.key} className={r.key === "tabbar" || r.key === "hero_slides" ? "xl:col-span-2" : ""}>
            <ConfigCard configKey={r.key} initial={r.value} updatedAt={r.updated_at} />
          </div>
        ))}
      </div>
    </div>
  );
}

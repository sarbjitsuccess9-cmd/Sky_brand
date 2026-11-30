import Link from "next/link";
import { listAllSettings } from "@/features/admin/queries";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { NewSettingForm, SettingRow } from "@/features/admin/components/MiscForms";

export const metadata = { title: "Settings" };

const KNOWN: Record<string, string> = {
  site_name: "Brand name used in titles and emails",
  tagline: "Short line under the logo",
  free_trial_months: "Free months for new entrepreneurs",
  trial_plan: "Plan during the free trial",
  support_email: "Shown in the footer and help centre",
  support_phone: "Shown in the footer and help centre",
  support_whatsapp: "WhatsApp number for support",
  free_shipping_over: "Order value (₹) that ships free",
  flat_shipping: "Shipping fee (₹) below that value",
  cod_enabled: "1 = allow Cash on Delivery at checkout",
};

export default async function SettingsPage() {
  const settings = await listAllSettings();
  return (
    <div>
      <PageHeader title="Site settings" description="Key/value settings the app reads at runtime (settings table). Trial length and plan are easier to change on Plans & trial." />
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Panel title={`${settings.length} settings`} bodyClass="divide-y divide-line px-4 py-1">
          {settings.map((s) => (
            <div key={s.id}>
              <SettingRow k={s.key} value={s.value ?? ""} />
              {KNOWN[s.key] && <p className="-mt-1.5 pb-2 text-[11px] text-faint sm:pl-[228px]">{KNOWN[s.key]}</p>}
            </div>
          ))}
        </Panel>
        <div className="space-y-4">
          <Panel title="Add a setting">
            <NewSettingForm />
          </Panel>
          <Panel title="Related">
            <ul className="space-y-2 text-[13px]">
              <li><Link href="/admin/plans" className="font-semibold text-brand">Plans & free trial →</Link></li>
              <li><Link href="/admin/banners" className="font-semibold text-brand">Home banners →</Link></li>
              <li><Link href="/admin/categories" className="font-semibold text-brand">Categories →</Link></li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

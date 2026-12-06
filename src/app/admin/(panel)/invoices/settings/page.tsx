import { adminGate } from "@/features/invoicing/pages/gate";
import { SettingsPage } from "@/features/invoicing/pages/Lists";
export const metadata = { title: "Bill settings" };

export default async function Page() {
  return adminGate("/admin/invoices/settings", (access) => <SettingsPage access={access} />);
}

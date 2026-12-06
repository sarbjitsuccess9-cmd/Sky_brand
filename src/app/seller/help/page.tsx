import { getSeller } from "@/features/seller/identity";
import { PageHeader } from "@/features/seller/ui/kit";
import { ContactHubServer } from "@/features/support/components/ContactHubServer";

export const metadata = { title: "Talk to us · Seller Hub" };

// Same registry as the Engine and /support — options are filtered by what a seller may use.
export default async function SellerHelpPage() {
  await getSeller();
  return (
    <>
      <PageHeader eyebrow="Help" title="Talk to us" subtitle="Chat, call-backs, a CA for GST and licences, a funding desk, warehousing — the right person picks it up." />
      <ContactHubServer />
    </>
  );
}

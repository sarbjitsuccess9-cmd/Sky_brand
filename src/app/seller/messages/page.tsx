import { getSeller } from "@/features/seller/identity";
import { PageHeader } from "@/features/seller/ui/kit";
import { Inbox } from "@/features/messaging/components/Inbox";
import { listThreads } from "@/features/messaging/service";
import { PrivacySettings } from "@/features/privacy/components/PrivacySettings";
import { getPrefs } from "@/features/privacy/prefs";

export const metadata = { title: "Messages · Seller Hub" };

export default async function SellerMessagesPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const seller = await getSeller();
  const { t } = await searchParams;
  const [threads, prefs] = await Promise.all([listThreads({ role: seller.role, id: seller.id }), getPrefs(seller.role, seller.id)]);
  return (
    <>
      <PageHeader title="Messages" subtitle="Buyers, suppliers and customers write to you here. Chats are saved on Sky; phone numbers and emails stay private." />
      <Inbox initial={threads} initialId={Number(t) || null} host="seller" emptyHint="No conversations yet. Buyers who ask about your products will appear here." />
      <div className="mt-6">
        <PrivacySettings initial={prefs} host="seller" />
      </div>
    </>
  );
}

import { getSeller } from "@/features/seller/identity";
import { PageHeader } from "@/features/seller/ui/kit";
import { InboxPageBody } from "@/features/notifications/components/InboxPage";

export const metadata = { title: "Inbox · Seller Hub" };

export default async function SellerInboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; t?: string }> }) {
  await getSeller();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Inbox" subtitle="Orders, returns, stock alerts, buyer chats and Sky support — one inbox." />
      <InboxPageBody tone="seller" tab={sp.tab} thread={Number(sp.t) || null} />
    </>
  );
}

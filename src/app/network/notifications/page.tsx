import { requireRole } from "@/lib/session";
import { PageTitle } from "@/features/mlm/components/ui";
import { InboxPageBody } from "@/features/notifications/components/InboxPage";

export const metadata = { title: "Inbox" };

export default async function NetworkInboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; t?: string }> }) {
  await requireRole("network", "/network/notifications");
  const sp = await searchParams;
  return (
    <>
      <PageTitle eyebrow="Your inbox" title="Everything for you," accent="in one place." />
      <InboxPageBody tone="dark" tab={sp.tab} thread={Number(sp.t) || null} />
    </>
  );
}

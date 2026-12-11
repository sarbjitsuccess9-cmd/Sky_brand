import { requireRole } from "@/lib/session";
import { InboxPageBody } from "@/features/notifications/components/InboxPage";

export const metadata = { title: "Inbox" };

export default async function FranchiseInboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; t?: string }> }) {
  await requireRole("franchise", "/franchise/notifications");
  const sp = await searchParams;
  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">Inbox</h1>
      <p className="mt-1 text-[15px] text-muted">Messages from Sky, order updates and funding news.</p>
      <div className="mt-6">
        <InboxPageBody tone="light" tab={sp.tab} thread={Number(sp.t) || null} />
      </div>
    </div>
  );
}

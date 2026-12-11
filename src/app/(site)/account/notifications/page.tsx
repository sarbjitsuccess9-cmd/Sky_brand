import type { Metadata } from "next";
import { requireRole } from "@/lib/session";
import { InboxPageBody } from "@/features/notifications/components/InboxPage";

export const metadata: Metadata = { title: "Inbox" };

// Shoppers: notifications + seller chats + support in one place. Docs: docs/modules/notifications.md
export default async function AccountInboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; t?: string }> }) {
  await requireRole("customer", "/account/notifications");
  const sp = await searchParams;
  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">Inbox</h1>
      <p className="mt-1 text-[15px] text-muted">Order updates, messages from sellers and replies from Sky support — all in one place.</p>
      <div className="mt-6">
        <InboxPageBody tone="light" tab={sp.tab} thread={Number(sp.t) || null} />
      </div>
    </div>
  );
}

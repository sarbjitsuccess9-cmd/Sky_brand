import type { Metadata } from "next";
import { requireRole } from "@/lib/session";
import { Inbox } from "@/features/messaging/components/Inbox";
import { listThreads } from "@/features/messaging/service";

export const metadata: Metadata = { title: "Messages" };

export default async function AccountMessagesPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const s = await requireRole("customer", "/account/messages");
  const { t } = await searchParams;
  const threads = await listThreads({ role: "customer", id: s.uid });
  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">Messages</h1>
      <p className="mt-1 text-[15px] text-muted">Your conversations with sellers. They&apos;re saved on Sky, and your phone number stays private.</p>
      <div className="mt-6">
        <Inbox initial={threads} initialId={Number(t) || null} host="engine" emptyHint="Tap “Message the seller” on any product to start a conversation." />
      </div>
    </div>
  );
}

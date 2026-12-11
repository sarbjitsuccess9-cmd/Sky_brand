import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { InboxPageBody } from "@/features/notifications/components/InboxPage";

export const metadata = { title: "Inbox" };

export default async function EngineInboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; t?: string }> }) {
  await getEngine();
  const sp = await searchParams;
  return (
    <>
      <PageHeader eyebrow="Account · Inbox" title="Everything that needs you, in one place" description="Orders, enquiries, plan reminders, business chats and replies from the Sky team." />
      <InboxPageBody tone="light" tab={sp.tab} thread={Number(sp.t) || null} />
    </>
  );
}

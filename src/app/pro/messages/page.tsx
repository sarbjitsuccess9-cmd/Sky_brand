import { currentPro } from "@/features/pros/session";
import { Heading } from "@/features/pros/components/ui";
import { Inbox } from "@/features/messaging/components/Inbox";
import { listThreads } from "@/features/messaging/service";

export const metadata = { title: "Messages" };

export default async function ProMessages({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { pro } = await currentPro("/pro/messages");
  const { t } = await searchParams;
  const threads = await listThreads({ role: "pro", id: pro.id });
  return (
    <div>
      <Heading title="Messages" sub="Your clients write to you here. Every chat is saved by Sky, and phone numbers and e-mails are hidden on both sides." />
      <Inbox initial={threads} initialId={Number(t) || null} host="engine" emptyHint="No conversations yet. When you pick an enquiry from a client with a Sky account, the chat opens here." />
    </div>
  );
}

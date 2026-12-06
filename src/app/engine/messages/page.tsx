import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { Inbox } from "@/features/messaging/components/Inbox";
import { listThreads } from "@/features/messaging/service";
import { PrivacySettings } from "@/features/privacy/components/PrivacySettings";
import { getPrefs } from "@/features/privacy/prefs";

export const metadata = { title: "Messages" };

export default async function EngineMessagesPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { me } = await getEngine();
  const { t } = await searchParams;
  const [threads, prefs] = await Promise.all([listThreads({ role: "entrepreneur", id: me.id }), getPrefs("entrepreneur", me.id)]);
  return (
    <>
      <PageHeader
        eyebrow="Grow · Messages"
        title="Talk to businesses and customers"
        description="Every conversation happens here and is saved for everyone's safety. Phone numbers and emails stay private — write, share photos and files, and close the deal."
      />
      <Inbox initial={threads} initialId={Number(t) || null} host="engine" emptyHint="No conversations yet. Message a supplier from Supply network, or wait for a customer to ask about your products." />
      <div className="mt-6">
        <PrivacySettings initial={prefs} host="engine" />
      </div>
    </>
  );
}

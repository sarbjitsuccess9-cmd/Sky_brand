import { requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Panel, StatCard } from "@/features/admin/components/AdminUI";
import { segmentOptions } from "@/features/notifications/audience";
import { getBroadcast, listBroadcasts, parseSegment } from "@/features/notifications/broadcast";
import { channelStatus } from "@/features/notifications/channels";
import { getTopics } from "@/features/notifications/prefs";
import { InboxPageBody } from "@/features/notifications/components/InboxPage";
import { BroadcastComposer, type ComposerInitial } from "@/features/notifications/admin/BroadcastComposer";
import { BroadcastHistory, LogTab, SettingsTab, SweepNow, TemplatesTab } from "@/features/notifications/admin/Tabs";
import type { Channel } from "@/features/notifications/types";

export const metadata = { title: "Notifications" };

const VIEWS = [
  { key: "inbox", label: "My inbox" },
  { key: "broadcast", label: "Broadcasts" },
  { key: "templates", label: "Message templates" },
  { key: "log", label: "Delivery log" },
  { key: "settings", label: "Defaults & switches" },
];

export default async function AdminNotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("messages", "view");
  const sp = await searchParams;
  const view = VIEWS.some((v) => v.key === sp.view) ? (sp.view as string) : "inbox";

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Everything Sky says to its members — in the bell, on phones and in inboxes. Write announcements, tune the wording, and switch things off in one place."
        actions={<SweepNow />}
      />
      <LinkTabs active={view} items={VIEWS.map((v) => ({ key: v.key, label: v.label, href: v.key === "inbox" ? "/admin/notifications" : `/admin/notifications?view=${v.key}` }))} />

      {view === "inbox" && <InboxPageBody tone="light" tab={sp.tab} thread={Number(sp.thread) || null} base={{ path: "/admin/notifications", params: { view: "inbox" } }} />}
      {view === "broadcast" && <BroadcastView from={Number(sp.from) || 0} />}
      {view === "templates" && <TemplatesTab />}
      {view === "log" && (
        <LogTab f={{ status: sp.status, channel: sp.channel, topic: sp.topic, q: sp.q, broadcast: Number(sp.broadcast) || undefined, page: Math.max(1, Number(sp.page) || 1) }} />
      )}
      {view === "settings" && <SettingsTab topics={await getTopics(true)} />}
    </div>
  );
}

async function BroadcastView({ from }: { from: number }) {
  const [topics, options, history, src] = await Promise.all([getTopics(), segmentOptions(), listBroadcasts(30), from ? getBroadcast(from) : null]);
  const ready = Object.fromEntries(channelStatus().map((c) => [c.channel, c.configured])) as Record<Channel, boolean>;
  const initial: ComposerInitial | undefined = src
    ? {
        // Editing a draft keeps its id; "Reuse" of anything already sent starts a fresh copy.
        id: src.status === "draft" ? src.id : undefined,
        title: src.title, body: src.body, link: src.link, topic: src.topic, importance: src.importance,
        channels: src.channels ? src.channels.split(",").filter(Boolean) : [],
        segment: parseSegment(src),
        scheduled_at: src.status === "draft" || src.status === "scheduled" ? src.scheduled_at ?? undefined : undefined,
      }
    : undefined;
  const sent = history.filter((b) => b.status === "sent");
  const reached = sent.reduce((n, b) => n + b.sent_count, 0);
  return (
    <div data-testid="broadcast-view">
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Broadcasts sent" value={sent.length} />
        <StatCard label="People reached" value={reached.toLocaleString("en-IN")} tone="ok" />
        <StatCard label="Scheduled" value={history.filter((b) => b.status === "scheduled").length} tone="warn" />
        <StatCard label="Drafts" value={history.filter((b) => b.status === "draft").length} tone="dark" />
      </div>
      <Panel title={initial?.id ? "Edit draft" : "New announcement"}>
        <BroadcastComposer key={src?.id ?? "new"} topics={topics.map((t) => ({ topic: t.topic, label: t.label }))} options={options} ready={ready} initial={initial} />
      </Panel>
      <BroadcastHistory rows={history} />
    </div>
  );
}

import Link from "next/link";
import { cn } from "@/lib/utils";
import { getSession } from "@/lib/session";
import { Inbox as ChatInbox } from "@/features/messaging/components/Inbox";
import { isChatRole, listThreads } from "@/features/messaging/service";
import { pushConfigured } from "@/features/appsupport/push";
import { devicesFor } from "@/features/appsupport/devices";
import { channelStatus } from "../channels";
import { getTopics, getUserPrefs, topicDefault } from "../prefs";
import { unifiedInbox } from "../queries";
import { CHANNELS, inboxPath, type Channel, type InboxEntry } from "../types";
import { InboxList } from "./InboxList";
import { PrefsPanel, type PrefTopic } from "./PrefsPanel";
import { inboxTheme, type InboxTone } from "./theme";

/**
 * The full "Inbox" of any panel — every /…/notifications page renders this inside its own page header:
 *   All · Notifications · Chats (recorded business chat) · Support · Settings
 * `base` keeps extra query params (the admin page lives inside a tab); `tone` matches the host panel.
 */
export async function InboxPageBody({ tone, tab: tabIn, thread, base }: { tone: InboxTone; tab?: string; thread?: number | null; base?: { path: string; params?: Record<string, string> } }) {
  const s = await getSession();
  if (!s) return null;
  const who = { role: s.role, id: s.uid };
  const t = inboxTheme(tone);
  const chat = isChatRole(s.role);
  const path = base?.path ?? inboxPath(s.role);
  const href = (tab: string) => {
    const q = new URLSearchParams({ ...(base?.params ?? {}), ...(tab === "all" ? {} : { tab }) });
    return q.size ? `${path}?${q}` : path;
  };

  const tabs = ["all", "notifications", ...(chat ? ["chats"] : []), "support", "settings"];
  const tab = tabs.includes(tabIn ?? "") ? tabIn! : "all";

  const [entries, threads] = await Promise.all([unifiedInbox(who, 80), tab === "chats" && chat ? listThreads({ role: s.role as never, id: s.uid }) : Promise.resolve([])]);
  const count = (f: (e: InboxEntry) => boolean) => entries.filter((e) => f(e) && e.unread > 0).length;
  const counts: Record<string, number> = {
    all: count(() => true),
    notifications: count((e) => e.source === "notification"),
    chats: count((e) => e.source === "chat"),
    support: count((e) => e.source === "support"),
  };
  const label: Record<string, string> = { all: "All", notifications: "Notifications", chats: "Chats", support: "Support", settings: "Settings" };

  return (
    <div data-testid="inbox-page">
      <div className={cn("no-scrollbar -mx-4 mb-5 flex gap-1 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0", t.hair)} role="tablist" aria-label="Inbox sections">
        {tabs.map((k) => (
          <Link key={k} href={href(k)} role="tab" aria-selected={tab === k} scroll={false} className={cn("flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[14px] font-semibold transition", tab === k ? t.tabOn : t.tabOff)}>
            {label[k]}
            {!!counts[k] && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-sale px-1 text-[10.5px] font-bold text-white">{counts[k]}</span>}
          </Link>
        ))}
      </div>

      {tab === "all" && <InboxList initial={entries} tone={tone} canLoadMore />}

      {tab === "notifications" && (
        <InboxList initial={entries.filter((e) => e.source === "notification")} tone={tone} canLoadMore emptyText="No notifications yet. Order updates, plan reminders and offers will appear here." />
      )}

      {tab === "chats" && chat && (
        <ChatInbox initial={threads} initialId={thread ?? null} host={tone === "seller" ? "seller" : "engine"} emptyHint="No conversations yet. Buyers, sellers and businesses you message will appear here — chats are saved on Sky and phone numbers stay private." />
      )}

      {tab === "support" && (
        <InboxList initial={entries.filter((e) => e.source === "support")} tone={tone} emptyText="No support conversations yet. Use Help or Talk to us any time — replies show up here and in your bell." />
      )}

      {tab === "settings" && (await Settings(tone, who))}
    </div>
  );
}

async function Settings(tone: InboxTone, who: { role: string; id: number }) {
  const [topics, prefs, devices] = await Promise.all([getTopics(), getUserPrefs(who.role, who.id), devicesFor(who.role, who.id).catch(() => [])]);
  const list: PrefTopic[] = topics
    .filter((tp) => tp.is_enabled || tp.locked)
    .filter((tp) => who.role !== "admin" || ["account", "support", "messages", "leads", "payments", "general"].includes(tp.topic))
    .map((tp) => ({ topic: tp.topic, label: tp.label, description: tp.description, locked: !!tp.locked, defaults: Object.fromEntries(CHANNELS.map((c) => [c, topicDefault(tp, c)])) as Record<Channel, boolean> }));
  const status = Object.fromEntries(channelStatus().map((c) => [c.channel, c.configured])) as Record<Channel, boolean>;
  const t = inboxTheme(tone);
  return (
    <div className="space-y-4">
      <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-[13px]", t.card, t.muted)}>
        <span><b className={t.strong}>In-app inbox</b> · always on</span>
        <span><b className={t.strong}>Phone push</b> · {devices.length ? `${devices.length} device${devices.length === 1 ? "" : "s"} registered` : "install the Sky app to receive pushes"}{pushConfigured() ? "" : " (delivery switches on with the app release)"}</span>
        <span><b className={t.strong}>WhatsApp &amp; SMS</b> · coming soon</span>
      </div>
      <PrefsPanel
        topics={list}
        tone={tone}
        connected={{ push: true, email: true, whatsapp: status.whatsapp, sms: status.sms }}
        values={{ overrides: prefs.overrides, quiet_start: prefs.opts.quiet_start ?? "", quiet_end: prefs.opts.quiet_end ?? "", digest: prefs.opts.digest }}
      />
    </div>
  );
}

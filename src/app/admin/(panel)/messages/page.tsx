import Link from "next/link";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { exec, one } from "@/lib/db";
import { getThread, listConversations } from "@/features/admin/queries";
import { PageHeader, Thumb } from "@/features/admin/components/AdminUI";
import { ReplyForm } from "@/features/admin/components/MiscForms";
import { EmptyState } from "@/components/ui/Bits";
import { formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const conversations = await listConversations();
  const activeId = Number(sp.u) || conversations[0]?.user_id || 0;
  const person = activeId
    ? await one<{ id: number; name: string; business_name: string | null; email: string; profile_image: string | null }>(
        "SELECT id, name, business_name, email, profile_image FROM eb_vendor_list WHERE id = ?",
        [activeId],
      )
    : null;
  // Opening a thread marks the entrepreneur's messages as read (links below don't prefetch).
  if (person) await exec("UPDATE eb_messages SET read_at = NOW() WHERE user_id = ? AND sender = 'user' AND read_at IS NULL", [person.id]);
  const thread = person ? await getThread(person.id) : [];

  return (
    <div>
      <PageHeader title="Messages" description="Text conversations with entrepreneurs from Engine → Team. Replies arrive in their Engine inbox." />
      {conversations.length === 0 && !person ? (
        <EmptyState icon={<MessageSquare className="size-5" />} title="No conversations yet" body="When an entrepreneur writes to the team, it shows up here." />
      ) : (
        <div className="grid h-[calc(100dvh-210px)] min-h-[520px] overflow-hidden rounded-2xl border border-line bg-white md:grid-cols-[320px_1fr]">
          <ul className={cn("divide-y divide-line overflow-y-auto border-r border-line", sp.u && "hidden md:block")}>
            {conversations.map((c) => (
              <li key={c.user_id}>
                <Link
                  href={`/admin/messages?u=${c.user_id}`}
                  prefetch={false}
                  className={cn("flex gap-3 px-4 py-3 transition", c.user_id === person?.id ? "bg-brand-50/70" : "hover:bg-mist/60")}
                >
                  <Thumb src={c.profile_image} className="size-10 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[13px] font-semibold">{c.business_name ?? c.name}</p>
                      <span className="shrink-0 text-[11px] text-faint">{timeAgo(c.last_at)}</span>
                    </div>
                    <p className={cn("truncate text-[12px]", c.unread > 0 && c.user_id !== person?.id ? "font-semibold text-ink" : "text-muted")}>
                      {c.last_sender === "team" ? "You: " : ""}
                      {c.last_body}
                    </p>
                  </div>
                  {c.unread > 0 && c.user_id !== person?.id && (
                    <span className="mt-1 grid h-5 min-w-5 place-items-center self-start rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">{c.unread}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>

          {person ? (
            <div className={cn("flex min-h-0 min-w-0 flex-col", !sp.u && "hidden md:flex")}>
              <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                <Link href="/admin/messages" prefetch={false} className="grid size-8 place-items-center rounded-full hover:bg-mist md:hidden" aria-label="Back to conversations">
                  <ArrowLeft className="size-4" />
                </Link>
                <Thumb src={person.profile_image} className="size-9 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{person.business_name ?? person.name}</p>
                  <p className="truncate text-[12px] text-muted">
                    {person.name} · {person.email}
                  </p>
                </div>
                <Link href={`/admin/entrepreneurs/${person.id}`} className="hidden h-8 items-center rounded-full border border-line px-3 text-[12px] font-semibold hover:border-ink sm:inline-flex">
                  Profile
                </Link>
              </div>
              {/* column-reverse scroller opens at the newest message */}
              <div className="flex flex-1 flex-col-reverse overflow-y-auto bg-mist/40">
              <div className="space-y-3 px-4 py-4">
                {thread.length === 0 && <p className="py-10 text-center text-[13px] text-muted">No messages yet — start the conversation below.</p>}
                {thread.map((m) => (
                  <div key={m.id} className={cn("flex", m.sender === "team" ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[78%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed",
                        m.sender === "team" ? "rounded-br-md bg-brand text-white" : "rounded-bl-md border border-line bg-white text-ink",
                      )}
                    >
                      <p className="whitespace-pre-wrap">{m.body}</p>
                      <p className={cn("mt-1 text-[10px]", m.sender === "team" ? "text-white/70" : "text-faint")}>
                        {m.sender === "team" ? "Sky team · " : ""}
                        {formatDate(m.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              </div>
              <div className="border-t border-line p-3">
                <ReplyForm userId={person.id} name={person.name} />
                <p className="mt-1.5 px-1 text-[11px] text-faint">Ctrl/⌘ + Enter to send</p>
              </div>
            </div>
          ) : (
            <div className="hidden place-items-center text-[13px] text-muted md:grid">Choose a conversation</div>
          )}
        </div>
      )}
    </div>
  );
}

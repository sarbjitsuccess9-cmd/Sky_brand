// Client-safe shapes for the recorded business chat (docs/modules/privacy.md).
export type ChatRole = "entrepreneur" | "vendor" | "retailer" | "network" | "franchise" | "pro" | "customer";
export const CHAT_ROLES: readonly ChatRole[] = ["entrepreneur", "vendor", "retailer", "network", "franchise", "pro", "customer"];

export type Attachment = { url: string; name: string; type: string; size: number };

export type ChatMessage = {
  id: number;
  mine: boolean;
  from: "me" | "them" | "staff";
  senderName: string;
  body: string;
  attachments: Attachment[];
  created_at: string;
  /** Contact details were removed from this message (what the sender typed is kept for Sky staff). */
  hidden: boolean;
};

export type ThreadRow = {
  id: number;
  other: { role: string; id: number; name: string; city: string | null };
  label: string | null;
  contextType: string;
  unread: number;
  muted: boolean;
  iBlocked: boolean;
  closed: boolean;
  staffJoined: boolean;
  lastAt: string | null;
  preview: string | null;
};

export type PollResult = {
  ok: boolean;
  error?: string;
  messages: ChatMessage[];
  /** Highest id of MY messages that the other side has read ("Seen"). */
  seenUpTo: number;
  typing: boolean;
  thread?: Pick<ThreadRow, "id" | "other" | "label" | "muted" | "iBlocked" | "closed" | "staffJoined" | "contextType">;
};

export type SendResult = { ok: boolean; error?: string; notice?: string; message?: ChatMessage };
export type OpenResult = { ok: boolean; error?: string; needLogin?: boolean; threadId?: number; href?: string };

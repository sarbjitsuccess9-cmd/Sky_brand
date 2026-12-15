import "server-only";
import { one } from "@/lib/db";
import { notify } from "@/features/notifications/notify";
import { createRatingInvite } from "./scoring";

/** Called after a staff member closes a chat: asks the customer to rate the agent (members get it in their inbox; guests have no inbox). */
export async function afterChatClosed(threadId: number): Promise<void> {
  try {
    const t = await one<{ assigned_admin: number | null; member_role: string | null; member_id: number | null; closed_by: number | null }>("SELECT assigned_admin, member_role, member_id, NULL AS closed_by FROM sky_chat_threads WHERE id = ?", [threadId]);
    if (!t?.assigned_admin) return;
    const link = await createRatingInvite({ staffId: t.assigned_admin, subjectType: "chat_thread", subjectId: threadId, memberRole: t.member_role, memberId: t.member_id });
    if (link && t.member_id && t.member_role) {
      const who = await one<{ n: string }>("SELECT firstname AS n FROM users WHERE id = ?", [t.assigned_admin]);
      const path = link.replace(/^https?:\/\/[^/]+/, "");
      await notify({ to: { role: t.member_role, id: t.member_id }, topic: "support", title: `How did ${who?.n ?? "we"} do?`, body: "Tell us in ten seconds — your rating helps the team.", link: path, dedupe: `rate:${threadId}`, once: true });
    }
  } catch {
    /* rating is a nicety; never block closing a chat */
  }
}

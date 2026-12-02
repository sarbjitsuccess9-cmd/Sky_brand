import "server-only";
import { query } from "@/lib/db";
import { listEnginePlans } from "@/features/home/plans";

export type { Plan } from "@/features/home/plans";
export { planName } from "@/features/home/plans";

export async function listPlans() {
  return listEnginePlans();
}

/** Plans this entrepreneur asked to switch to in the last 14 days (recorded as messages to the team). */
export async function recentPlanRequests(uid: number): Promise<string[]> {
  const rows = await query<{ body: string }>(
    "SELECT body FROM eb_messages WHERE user_id = ? AND sender = 'user' AND body LIKE 'Plan change request:%' AND created_at >= NOW() - INTERVAL 14 DAY",
    [uid],
  );
  return rows.map((r) => r.body.match(/\[(\w+)\]/)?.[1] ?? "").filter(Boolean);
}

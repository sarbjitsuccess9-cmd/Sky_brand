import "server-only";
import { query } from "@/lib/db";

// Which team answers a topic. Teams + topic prefixes live in sky_support_teams (edit rows to re-route).
export type Team = { team_key: string; name: string; topic_prefixes: string; phone: string | null; email: string | null; hours: string | null };

export async function listTeams(): Promise<Team[]> {
  try {
    return await query<Team>(
      "SELECT team_key, name, topic_prefixes, phone, email, hours FROM sky_support_teams WHERE is_active = 1 ORDER BY sort_order, team_key",
    );
  } catch {
    return [];
  }
}

/** "platform:amazon" → marketplace, "mlm" → mlm, anything else → general. */
export async function teamForTopic(topic: string): Promise<string> {
  const head = topic.toLowerCase().split(/[:/]/)[0] ?? "";
  for (const t of await listTeams()) {
    const prefixes = t.topic_prefixes.split(",").map((p) => p.trim().toLowerCase()).filter(Boolean);
    if (prefixes.some((p) => head === p || head.startsWith(p))) return t.team_key;
  }
  return "general";
}

export const topicLabel = (topic: string) => {
  const [head, rest] = topic.split(":");
  const nice = (s: string) => s.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  return rest ? `${nice(head ?? "")} · ${nice(rest)}` : nice(head ?? "General");
};

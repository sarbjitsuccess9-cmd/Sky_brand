import "server-only";
import { query } from "@/lib/db";

export type Stage = "idea" | "research" | "building" | "launched" | "parked";
export type Idea = { id: number; title: string; description: string | null; market: string | null; stage: Stage; score: number; sort_order: number; updated_at: string };

export const STAGES: { value: Stage; label: string; hint: string }[] = [
  { value: "idea", label: "Ideas", hint: "Raw sparks" },
  { value: "research", label: "Researching", hint: "Talking to customers" },
  { value: "building", label: "Building", hint: "Making it real" },
  { value: "launched", label: "Launched", hint: "Live & selling" },
  { value: "parked", label: "Parked", hint: "Not now" },
];

export async function listIdeas(uid: number): Promise<Idea[]> {
  return query<Idea>("SELECT id, title, description, market, stage, score, sort_order, updated_at FROM eb_ideas WHERE user_id = ? ORDER BY stage, sort_order, id", [uid]);
}

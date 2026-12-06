import "server-only";
import { query } from "@/lib/db";

export type Stage = "idea" | "research" | "building" | "launched" | "parked";
export type Idea = { id: number; title: string; description: string | null; market: string | null; stage: Stage; score: number; votes: number; sort_order: number; updated_at: string };

// Stage values are stored in eb_ideas.stage (enum); the labels are what founders see.
export const STAGES: { value: Stage; label: string; hint: string }[] = [
  { value: "idea", label: "Spark", hint: "Raw ideas, no pressure" },
  { value: "research", label: "Validating", hint: "Talk to real customers" },
  { value: "building", label: "Building", hint: "Making it real" },
  { value: "launched", label: "Launched", hint: "Live and selling" },
  { value: "parked", label: "Parked", hint: "Not now, maybe later" },
];

export async function listIdeas(uid: number): Promise<Idea[]> {
  return query<Idea>("SELECT id, title, description, market, stage, score, votes, sort_order, updated_at FROM eb_ideas WHERE user_id = ? ORDER BY stage, sort_order, id", [uid]);
}

export type StarterIdea = { slug: string; name: string; sector: string; tagline: string | null; image: string | null; investment_min: number | null; time_to_launch: string | null; mode: string };

/** Inspiring starting points from the business-type directory. */
export async function listStarterIdeas(limit = 8): Promise<StarterIdea[]> {
  return query<StarterIdea>(
    `SELECT slug, name, sector, tagline, image, investment_min, time_to_launch, mode FROM sky_business_types WHERE is_active = 1 AND is_featured = 1 ORDER BY sort_order, id LIMIT ${Math.max(1, Math.min(24, Math.floor(limit)))}`,
  );
}

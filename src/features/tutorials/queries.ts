import "server-only";
import { one, query } from "@/lib/db";
import { isMood, isPose, type CharacterPose } from "@/components/ui/characters";
import { panelOfPath, routeScore, type I18n, type ProgressDTO, type StepDTO, type TourDTO } from "./types";

export type TourRow = {
  id: number; slug: string; kind: "tour" | "tip"; panel: string; route: string; audience: string; title: string; summary: string; i18n: string | null;
  character_pose: string; est_minutes: number; auto_offer: number; next_slug: string | null; learn_href: string | null; video_url: string | null; cover_image: string | null;
  status: "draft" | "published"; sort_order: number; created_at: string; updated_at: string;
};
export type StepRow = {
  id: number; tour_id: number; sort_order: number; title: string; body: string; checklist: string | null; i18n: string | null; selector: string | null; route: string | null;
  placement: "auto" | "top" | "bottom" | "left" | "right"; character_pose: string | null; character_mood: string | null; image: string | null; video_url: string | null;
  cta_label: string | null; cta_href: string | null;
};

export function parseI18n(raw: string | null | undefined): I18n {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as I18n) : {};
  } catch {
    return {};
  }
}

const pose = (v: string | null): CharacterPose | null => (isPose(v) ? v : null);

export function stepDto(r: StepRow): StepDTO {
  return {
    id: r.id, title: r.title, body: r.body, checklist: (r.checklist ?? "").split("\n").map((s) => s.trim()).filter(Boolean),
    selector: r.selector || null, route: r.route || null, placement: r.placement, pose: pose(r.character_pose), mood: isMood(r.character_mood) ? r.character_mood : null,
    image: r.image || null, video: r.video_url || null, ctaLabel: r.cta_label || null, ctaHref: r.cta_href || null, i18n: parseI18n(r.i18n),
  };
}

export function tourDto(r: TourRow, steps: StepRow[] | null, stepCount: number, progress: ProgressDTO, score = 0): TourDTO {
  return {
    id: r.id, slug: r.slug, kind: r.kind, panel: r.panel, route: r.route, audience: r.audience, title: r.title, summary: r.summary, i18n: parseI18n(r.i18n),
    pose: pose(r.character_pose) ?? "wave", minutes: r.est_minutes, autoOffer: !!r.auto_offer, nextSlug: r.next_slug, learnHref: r.learn_href, video: r.video_url, cover: r.cover_image,
    stepCount, steps: (steps ?? []).map(stepDto), progress, score, draft: r.status === "draft" ? true : undefined,
  };
}

export const audienceOk = (audience: string, role: string | null) => audience === "all" || (!!role && audience.split(",").map((s) => s.trim()).includes(role));

async function stepsFor(ids: number[]): Promise<Map<number, StepRow[]>> {
  const map = new Map<number, StepRow[]>();
  if (!ids.length) return map;
  const rows = await query<StepRow>("SELECT * FROM sky_tour_steps WHERE tour_id IN (?) ORDER BY sort_order, id", [ids]);
  for (const r of rows) (map.get(r.tour_id) ?? map.set(r.tour_id, []).get(r.tour_id)!).push(r);
  return map;
}

async function progressFor(role: string | null, uid: number | null, ids: number[]): Promise<Map<number, ProgressDTO>> {
  const map = new Map<number, ProgressDTO>();
  if (!role || !uid || !ids.length) return map;
  const rows = await query<{ tour_id: number; status: "started" | "completed" | "skipped" | "dismissed"; step_index: number; max_step: number; runs: number }>(
    "SELECT tour_id, status, step_index, max_step, runs FROM sky_tour_progress WHERE user_role = ? AND user_id = ? AND tour_id IN (?)", [role, uid, ids],
  );
  for (const r of rows) map.set(r.tour_id, { status: r.status, step: r.step_index, max: r.max_step, runs: r.runs });
  return map;
}

/**
 * What the "?" drawer shows on a page: tutorials that cover this route (with steps), the rest of the panel (summaries only — steps are fetched when one starts),
 * and the signed-in person's progress. `slug` loads one tutorial in full (starting it from the drawer or `?tour=`); drafts only with `preview`.
 */
export async function contextTours(o: { path: string; role: string | null; uid: number | null; slug?: string | null; preview?: boolean }): Promise<{ here: TourDTO[]; more: TourDTO[]; one: TourDTO | null }> {
  const panel = panelOfPath(o.path);
  const rows = await query<TourRow>(
    `SELECT * FROM sky_tours WHERE (status = 'published'${o.preview ? " OR 1 = 1" : ""}) AND (panel = ? OR panel = 'any' OR slug = ?) ORDER BY sort_order, id`,
    [panel ?? "-", o.slug ?? ""],
  );
  const visible = rows.filter((r) => (r.status === "published" || o.preview) && audienceOk(r.audience, o.role));
  const counts = new Map((await query<{ tour_id: number; n: number }>("SELECT tour_id, COUNT(*) AS n FROM sky_tour_steps GROUP BY tour_id")).map((c) => [c.tour_id, c.n]));
  const prog = await progressFor(o.role, o.uid, visible.map((r) => r.id));
  const scored = visible.map((r) => ({ r, score: panel ? routeScore(r.route, o.path) : 0 }));
  const here = scored.filter((x) => x.score > 0 && x.r.panel !== "site").sort((a, b) => b.score - a.score || a.r.sort_order - b.r.sort_order);
  const hereIds = new Set(here.map((x) => x.r.id));
  const stepMap = await stepsFor(here.map((x) => x.r.id).concat(o.slug ? visible.filter((v) => v.slug === o.slug).map((v) => v.id) : []));
  const make = (x: { r: TourRow; score: number }, withSteps: boolean) => tourDto(x.r, withSteps ? (stepMap.get(x.r.id) ?? []) : null, counts.get(x.r.id) ?? 0, prog.get(x.r.id) ?? null, x.score);
  const oneRow = o.slug ? scored.find((x) => x.r.slug === o.slug) : undefined;
  return {
    here: here.map((x) => make(x, true)),
    more: scored.filter((x) => !hereIds.has(x.r.id) && x.r.panel !== "site" && x.r.kind === "tour").map((x) => make(x, false)),
    one: oneRow ? make(oneRow, true) : null,
  };
}

/** Public hub: everything published (any audience — the hub says who each one is for). */
export async function publicTours(): Promise<TourDTO[]> {
  const rows = await query<TourRow>("SELECT * FROM sky_tours WHERE status = 'published' ORDER BY FIELD(panel,'engine','seller','network','franchise','pro','admin','account','site','any'), sort_order, id");
  const counts = new Map((await query<{ tour_id: number; n: number }>("SELECT tour_id, COUNT(*) AS n FROM sky_tour_steps GROUP BY tour_id")).map((c) => [c.tour_id, c.n]));
  return rows.map((r) => tourDto(r, null, counts.get(r.id) ?? 0, null));
}

export async function publicTour(slug: string): Promise<TourDTO | null> {
  const r = await one<TourRow>("SELECT * FROM sky_tours WHERE slug = ? AND status = 'published'", [slug]);
  if (!r) return null;
  const steps = await query<StepRow>("SELECT * FROM sky_tour_steps WHERE tour_id = ? ORDER BY sort_order, id", [r.id]);
  return tourDto(r, steps, steps.length, null);
}

/* ── admin ─────────────────────────────────────────────────────────────────── */
export type AdminTourRow = TourRow & { steps: number; starts: number; completes: number; skips: number; views: number; helpful: number; unhelpful: number };

export async function adminTours(f: { q?: string; panel?: string; status?: string }): Promise<AdminTourRow[]> {
  const where: string[] = [];
  const p: unknown[] = [];
  if (f.q) { where.push("(t.title LIKE ? OR t.slug LIKE ? OR t.route LIKE ?)"); p.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`); }
  if (f.panel) { where.push("t.panel = ?"); p.push(f.panel); }
  if (f.status === "draft" || f.status === "published") { where.push("t.status = ?"); p.push(f.status); }
  return query<AdminTourRow>(
    `SELECT t.*,
       (SELECT COUNT(*) FROM sky_tour_steps s WHERE s.tour_id = t.id) AS steps,
       (SELECT COUNT(*) FROM sky_tour_events e WHERE e.tour_id = t.id AND e.event = 'start') AS starts,
       (SELECT COUNT(*) FROM sky_tour_events e WHERE e.tour_id = t.id AND e.event = 'complete') AS completes,
       (SELECT COUNT(*) FROM sky_tour_events e WHERE e.tour_id = t.id AND e.event = 'skip') AS skips,
       (SELECT COUNT(*) FROM sky_tour_events e WHERE e.tour_id = t.id AND e.event = 'view') AS views,
       (SELECT COUNT(*) FROM sky_tour_events e WHERE e.tour_id = t.id AND e.event = 'helpful') AS helpful,
       (SELECT COUNT(*) FROM sky_tour_events e WHERE e.tour_id = t.id AND e.event = 'unhelpful') AS unhelpful
     FROM sky_tours t ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY FIELD(t.panel,'engine','seller','network','franchise','pro','admin','account','site','any'), t.sort_order, t.id`, p,
  );
}

export async function adminTour(id: number): Promise<{ tour: TourRow; steps: StepRow[] } | null> {
  const tour = await one<TourRow>("SELECT * FROM sky_tours WHERE id = ?", [id]);
  if (!tour) return null;
  return { tour, steps: await query<StepRow>("SELECT * FROM sky_tour_steps WHERE tour_id = ? ORDER BY sort_order, id", [id]) };
}

export type TourStat = {
  id: number; slug: string; title: string; panel: string; status: string; steps: number; views: number; offers: number; starts: number; completes: number; skips: number; exits: number;
  helpful: number; unhelpful: number; dropStep: number | null; dropTitle: string | null; dropCount: number; reach: number[]; people: number;
};

/** Analytics for the last `days` days: views, starts, completions, skips, helpful votes and where people drop off. */
export async function tourStats(days = 30, onlyId?: number): Promise<TourStat[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 19).replace("T", " ");
  const tours = await query<{ id: number; slug: string; title: string; panel: string; status: string; steps: number }>(
    `SELECT t.id, t.slug, t.title, t.panel, t.status, (SELECT COUNT(*) FROM sky_tour_steps s WHERE s.tour_id = t.id) AS steps FROM sky_tours t ${onlyId ? "WHERE t.id = ?" : ""} ORDER BY t.panel, t.sort_order, t.id`, onlyId ? [onlyId] : [],
  );
  const ev = await query<{ tour_id: number; event: string; step_index: number | null; n: number }>(
    `SELECT tour_id, event, step_index, COUNT(*) AS n FROM sky_tour_events WHERE created_at >= ? ${onlyId ? "AND tour_id = ?" : ""} GROUP BY tour_id, event, step_index`, onlyId ? [since, onlyId] : [since],
  );
  const people = await query<{ tour_id: number; n: number }>(`SELECT tour_id, COUNT(DISTINCT user_role, user_id) AS n FROM sky_tour_events WHERE created_at >= ? AND event = 'start' AND user_id IS NOT NULL ${onlyId ? "AND tour_id = ?" : ""} GROUP BY tour_id`, onlyId ? [since, onlyId] : [since]);
  const titles = await query<{ tour_id: number; sort_order: number; title: string }>("SELECT tour_id, sort_order, title FROM sky_tour_steps ORDER BY tour_id, sort_order, id");
  const stepTitle = new Map<number, string[]>();
  for (const t of titles) (stepTitle.get(t.tour_id) ?? stepTitle.set(t.tour_id, []).get(t.tour_id)!).push(t.title);
  return tours.map((t) => {
    const mine = ev.filter((e) => e.tour_id === t.id);
    const sum = (name: string) => mine.filter((e) => e.event === name).reduce((a, e) => a + e.n, 0);
    const reach: number[] = Array.from({ length: t.steps }, () => 0);
    for (const e of mine) if (e.event === "step" && e.step_index != null && e.step_index < reach.length) reach[e.step_index] = (reach[e.step_index] ?? 0) + e.n;
    const drops = new Map<number, number>();
    for (const e of mine) if ((e.event === "exit" || e.event === "skip") && e.step_index != null) drops.set(e.step_index, (drops.get(e.step_index) ?? 0) + e.n);
    const top = [...drops.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      ...t, views: sum("view"), offers: sum("offer"), starts: sum("start"), completes: sum("complete"), skips: sum("skip"), exits: sum("exit"), helpful: sum("helpful"), unhelpful: sum("unhelpful"),
      dropStep: top ? top[0] : null, dropTitle: top ? (stepTitle.get(t.id)?.[top[0]] ?? null) : null, dropCount: top ? top[1] : 0, reach, people: people.find((p) => p.tour_id === t.id)?.n ?? 0,
    };
  });
}

export async function tourBySlug(slug: string): Promise<TourRow | null> {
  return one<TourRow>("SELECT * FROM sky_tours WHERE slug = ?", [slug]);
}

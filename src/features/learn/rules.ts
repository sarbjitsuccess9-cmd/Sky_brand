// Pure completion rules shared by the lesson player (to show what is missing) and the server actions (to enforce it).
export const WATCH_THRESHOLD = 95; // % of the video that must be genuinely watched

export type RuleLesson = {
  id: number;
  sort_order: number;
  kind: "video" | "reading" | "quiz" | "assignment";
  video_url: string | null;
  duration_sec: number | null;
  require_full_watch: boolean;
  drip_days: number;
};
export type RuleState = { watched_sec: number; quiz_score: number | null; answer: string | null };
export type RuleCourse = { sequential: boolean; pass_mark: number };

export const watchedPct = (watchedSec: number, durationSec: number | null) =>
  durationSec && durationSec > 0 ? Math.max(0, Math.min(100, Math.round((watchedSec / durationSec) * 100))) : 0;

/** Why a lesson is closed right now (drip date or earlier lessons), or null when it is open. */
export function lockReason(course: RuleCourse, lesson: RuleLesson, lessons: RuleLesson[], done: Set<number>, enrolledAtMs: number, nowMs: number): string | null {
  if (lesson.drip_days > 0) {
    const at = enrolledAtMs + lesson.drip_days * 86_400_000;
    if (nowMs < at) return `Opens on ${new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
  }
  if (course.sequential) {
    const before = lessons.find((l) => l.sort_order < lesson.sort_order && !done.has(l.id));
    if (before) return `Finish “${lessons.indexOf(before) + 1}” first`;
  }
  return null;
}

/** What still stands between the learner and "complete" (null = can complete). */
export function completionBlocker(course: RuleCourse, lesson: RuleLesson, st: RuleState | null): string | null {
  const s = st ?? { watched_sec: 0, quiz_score: null, answer: null };
  if (lesson.kind === "quiz") return s.quiz_score != null && s.quiz_score >= course.pass_mark ? null : `Score at least ${course.pass_mark}% in the quiz.`;
  if (lesson.kind === "assignment") return (s.answer ?? "").trim().length >= 10 ? null : "Write your answer to submit this assignment.";
  if (lesson.require_full_watch && lesson.video_url) {
    const pct = watchedPct(s.watched_sec, lesson.duration_sec);
    if (pct < WATCH_THRESHOLD) return `Watch the whole video (${pct}% so far — ${WATCH_THRESHOLD}% needed).`;
  }
  return null;
}

/** Merge "a-b" ranges (seconds) and return the union as sorted pairs. */
export function mergeRanges(ranges: [number, number][]): [number, number][] {
  const r = ranges.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a).map(([a, b]) => [Math.max(0, a), b] as [number, number]).sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const [a, b] of r) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 0.75) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
export const rangesLength = (r: [number, number][]) => r.reduce((n, [a, b]) => n + (b - a), 0);
export const parseSegments = (s: string | null | undefined): [number, number][] =>
  String(s ?? "")
    .split(",")
    .map((p) => p.split("-").map(Number))
    .filter((p) => p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p) => [p[0]!, p[1]!] as [number, number]);
export const stringifySegments = (r: [number, number][]) => r.map(([a, b]) => `${Math.round(a * 10) / 10}-${Math.round(b * 10) / 10}`).join(",");

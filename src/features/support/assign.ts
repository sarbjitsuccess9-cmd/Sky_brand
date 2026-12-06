// Pure assignment rule for live chat — no imports, no database, unit-tested by scripts/chat-routing-test.mjs.
// Candidates are LIVE staff only (status online + heartbeat within 60 s); the caller filters that.

export type Candidate = {
  staffId: number;
  openCount: number; // chats they currently hold (status "assigned")
  max: number; // their cap (default 3)
  teams: string[]; // team keys they serve; empty = every team
  lastAssignedAt: number | null; // ms since epoch, for round-robin
};

export type Choice = { staffId: number; overloaded: boolean; reason: "team-room" | "any-room" | "lowest-count" };

const byLoad = (a: Candidate, b: Candidate) =>
  a.openCount - b.openCount || (a.lastAssignedAt ?? 0) - (b.lastAssignedAt ?? 0) || a.staffId - b.staffId; // fewest chats → idle longest → lowest id

/**
 * 1. live staff in the thread's team with room (open < max) → fewest open chats (tie: idle longest)
 * 2. else any live staff with room, same ordering
 * 3. else everyone is full → the live staff with the LOWEST open count (over capacity → overloaded = true)
 * 4. nobody live → null (the thread stays queued)
 */
export function chooseStaff(candidates: Candidate[], team: string): Choice | null {
  if (!candidates.length) return null;
  const inTeam = candidates.filter((c) => c.teams.length === 0 || c.teams.includes(team));
  const room = (c: Candidate) => c.openCount < c.max;
  const t = inTeam.filter(room).sort(byLoad)[0];
  if (t) return { staffId: t.staffId, overloaded: false, reason: "team-room" };
  const a = candidates.filter(room).sort(byLoad)[0];
  if (a) return { staffId: a.staffId, overloaded: false, reason: "any-room" };
  const low = [...candidates].sort((x, y) => byLoad(x, y) || Number(inTeam.includes(y)) - Number(inTeam.includes(x)))[0]!;
  return { staffId: low.staffId, overloaded: true, reason: "lowest-count" };
}

/** Rough wait for a queued customer: about 3 minutes per person ahead. */
export const queueEta = (position: number) => (position <= 1 ? "a couple of minutes" : `${Math.min(position * 3, 30)} minutes`);

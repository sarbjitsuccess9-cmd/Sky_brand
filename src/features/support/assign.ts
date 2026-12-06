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

const byLoad = (a: { openCount: number; lastAssignedAt: number | null; staffId: number }, b: { openCount: number; lastAssignedAt: number | null; staffId: number }) =>
  a.openCount - b.openCount || (a.lastAssignedAt ?? 0) - (b.lastAssignedAt ?? 0) || a.staffId - b.staffId; // fewest chats → idle longest → lowest id

/**
 * 1. live staff in the thread's team with room (open < max) → fewest open chats (tie: idle longest)
 * 2. else any live staff with room, same ordering
 * 3. else everyone is full → the live staff with the LOWEST open count (over capacity → overloaded = true)
 * 4. nobody live → null (the thread stays queued)
 */
export function chooseStaff(candidates: Candidate[], team: string, prefer: number[] = []): Choice | null {
  if (!candidates.length) return null;
  // 0. staff who hold the role that answers this team's chats (if any are live and have room) go first
  const preferred = candidates.filter((c) => prefer.includes(c.staffId) && c.openCount < c.max).sort(byLoad)[0];
  if (preferred) return { staffId: preferred.staffId, overloaded: false, reason: "team-room" };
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

/* ── Requests (documentation, meetings, influencer, loans, call-backs …) ───────────────────────────────────────────
   Same rule as chats — fewest open items wins, over-capacity only when everyone is full — but the pool is restricted
   to staff holding the REQUIRED ROLE (and, for in-person meetings, serving the city). */
export type ReqCandidate = {
  staffId: number;
  openCount: number; // open requests of this role they hold
  max: number; // staff_role_assignments.max_open
  cities: string[]; // lower-case
  states: string[];
  onlineOk: boolean;
  lastAssignedAt: number | null;
};
export type RequestNeed = { mode: "online" | "in_person" | "phone"; city?: string | null };
export const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export function chooseForRequest(candidates: ReqCandidate[], need: RequestNeed): Choice | null {
  let pool = candidates;
  if (need.mode === "in_person") {
    const city = norm(need.city);
    pool = city ? pool.filter((c) => c.cities.includes(city)) : []; // an in-person meeting needs someone in that city
  } else pool = pool.filter((c) => c.onlineOk);
  if (!pool.length) return null;
  const room = pool.filter((c) => c.openCount < c.max).sort(byLoad)[0];
  if (room) return { staffId: room.staffId, overloaded: false, reason: "team-room" };
  const low = [...pool].sort(byLoad)[0]!;
  return { staffId: low.staffId, overloaded: true, reason: "lowest-count" };
}

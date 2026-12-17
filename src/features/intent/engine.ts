// Browser-side intent engine. First-party only: everything lives in this browser's localStorage under one key; nothing is sent to a server
// (the optional "continue where you left off" row sends only product-category ids to a public, cacheable endpoint).
//
//   explicit  — the visitor picked "I want to…" (30 days)
//   url       — arrived through a link carrying ?as=… / ?intent=… / a campaign word (24 hours)
//   scores    — what they browsed: hub pages count more than deep pages, decays when they come back after half a day
//   role      — signed-in role (see ROLE_INTENT), a gentle default that behaviour can outweigh
//
// Order of precedence: explicit → url → behaviour (≥ THRESHOLD) → role → none (the neutral home).
import { AS_ALIASES, INTENT_IDS, ROLE_INTENT, type IntentId } from "./types";

export const KEY = "sky_intent_v1";
export const THRESHOLD = 3;
const DAY = 86_400_000;

export type IntentState = {
  v: 1;
  explicit?: { id: IntentId; at: number };
  url?: { id: IntentId; at: number };
  scores: Partial<Record<IntentId, number>>;
  cats: number[]; // last viewed shop category ids, newest first
  role?: IntentId;
  seen: number; // last event time (for decay)
  last?: { k: string; at: number }; // last recorded page, so a double-fired effect or a quick reload is not counted twice
};

const fresh = (): IntentState => ({ v: 1, scores: {}, cats: [], seen: 0 });
const isId = (x: unknown): x is IntentId => typeof x === "string" && (INTENT_IDS as string[]).includes(x);

export function load(): IntentState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<IntentState> | null;
    if (!raw || raw.v !== 1) return fresh();
    const s = fresh();
    if (raw.explicit && isId(raw.explicit.id)) s.explicit = { id: raw.explicit.id, at: Number(raw.explicit.at) || 0 };
    if (raw.url && isId(raw.url.id)) s.url = { id: raw.url.id, at: Number(raw.url.at) || 0 };
    for (const id of INTENT_IDS) {
      const n = Number(raw.scores?.[id]);
      if (n > 0) s.scores[id] = Math.min(n, 20);
    }
    s.cats = Array.isArray(raw.cats) ? raw.cats.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 6) : [];
    s.role = isId(raw.role) ? raw.role : undefined;
    s.seen = Number(raw.seen) || 0;
    if (raw.last && typeof raw.last.k === "string") s.last = { k: raw.last.k.slice(0, 200), at: Number(raw.last.at) || 0 };
    return s;
  } catch {
    return fresh();
  }
}

export function save(s: IntentState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private window / storage full: the site simply stays neutral */
  }
}

export function resolve(s: IntentState, now = Date.now()): IntentId | null {
  if (s.explicit && now - s.explicit.at < 30 * DAY) return s.explicit.id;
  if (s.url && now - s.url.at < DAY) return s.url.id;
  let best: IntentId | null = null;
  let top = 0;
  for (const id of INTENT_IDS) {
    const n = (s.scores[id] ?? 0) + (s.role === id ? THRESHOLD : 0);
    if (n > top) (best = id), (top = n);
  }
  return best && top >= THRESHOLD ? best : null;
}

/** `?as=b2b`, `?intent=learn`, or campaign words (utm_campaign / utm_term / utm_content) → an intent. */
export function intentFromSearch(search: string): IntentId | null {
  const q = new URLSearchParams(search);
  for (const k of ["as", "intent"]) {
    const v = q.get(k)?.toLowerCase().trim();
    if (v && AS_ALIASES[v]) return AS_ALIASES[v];
  }
  const camp = ["utm_campaign", "utm_term", "utm_content"].map((k) => q.get(k) ?? "").join(" ").toLowerCase();
  if (camp.trim()) {
    if (/\b(wholesale|bulk|b2b|moq)\b/.test(camp)) return "b2b";
    if (/\b(course|learn|degree|certificate|training)\b/.test(camp)) return "learn";
    if (/\b(start.?a.?business|startup|new.?business|franchise)\b/.test(camp)) return "start";
    if (/\b(idea|ideas)\b/.test(camp)) return "ideas";
    if (/\b(influencer|creator|affiliate)\b/.test(camp)) return "creator";
    if (/\b(sell|seller|vendor)\b/.test(camp)) return "seller";
    if (/\b(service|ca|gst|registration|legal)\b/.test(camp)) return "services";
  }
  return null;
}

/** What visiting a page tells us. Returns the intent and its weight (hub pages and explicit entry points weigh more). */
export function signalFromPath(path: string, search: string): { id: IntentId; w: number } | null {
  const p = path.split("?")[0].replace(/\/+$/, "") || "/";
  const q = new URLSearchParams(search);
  if (p === "/shop" && q.get("b2b") === "1") return { id: "b2b", w: 3 };
  if (p === "/signup" || p === "/login") {
    const a = AS_ALIASES[(q.get("as") ?? "").toLowerCase()];
    return a ? { id: a, w: 3 } : null;
  }
  if (p === "/ideas" || p.startsWith("/ideas/")) return { id: "ideas", w: p === "/ideas" ? 2 : 1 };
  if (p === "/services" || p.startsWith("/services/") || p === "/experts" || p.startsWith("/experts/") || p.startsWith("/pros") || p === "/enquire" || p.startsWith("/future") || p === "/automate-my-business")
    return { id: "services", w: p === "/services" || p === "/experts" ? 2 : 1 };
  if (p === "/learn" || p.startsWith("/learn/") || p === "/webinars" || p.startsWith("/webinars/")) return { id: "learn", w: p === "/learn" ? 2 : 1 };
  if (p === "/business" || p === "/start" || p === "/you" || p === "/partner" || p === "/stores") return { id: "start", w: 2 };
  if (p.startsWith("/business/") || p.startsWith("/you/") || p.startsWith("/store/") || p === "/warehousing" || p === "/mlm") return { id: "start", w: 1 };
  if (p.startsWith("/influencers") || p === "/creator") return { id: "creator", w: 2 };
  if (p === "/advertise" || p === "/sales") return null;
  if (p === "/shop/deals" || p.startsWith("/shop/category") || p.startsWith("/shop/p/") || p === "/cart" || p === "/shop") return { id: "buyer", w: p === "/shop" ? 1 : 1 };
  return null;
}

/** shop category id from /shop/category/12-slug */
export function categoryFromPath(path: string): number | null {
  const m = /^\/shop\/category\/(\d+)/.exec(path);
  return m ? Number(m[1]) : null;
}

/** Record that the visitor looked at this page. Idempotent per navigation (the caller fires it once per pathname). */
export function record(s: IntentState, path: string, search: string, now = Date.now()): IntentState {
  const k = `${path}?${search}`;
  if (s.last && s.last.k === k && now - s.last.at < 5_000) return s;
  const n: IntentState = { ...s, scores: { ...s.scores }, cats: [...s.cats], last: { k, at: now } };
  if (n.seen && now - n.seen > 12 * 3_600_000) for (const id of INTENT_IDS) if (n.scores[id]) n.scores[id] = Math.round(n.scores[id]! * 0.7 * 10) / 10;
  n.seen = now;
  const fromUrl = intentFromSearch(search);
  if (fromUrl) {
    n.url = { id: fromUrl, at: now };
    n.scores[fromUrl] = Math.min(20, (n.scores[fromUrl] ?? 0) + 2);
  }
  const sig = signalFromPath(path, search);
  if (sig && sig.id !== fromUrl) n.scores[sig.id] = Math.min(20, (n.scores[sig.id] ?? 0) + sig.w);
  const cat = categoryFromPath(path);
  if (cat) n.cats = [cat, ...n.cats.filter((c) => c !== cat)].slice(0, 6);
  return n;
}

export function setRole(s: IntentState, role: string | null | undefined): IntentState {
  const r = role ? ROLE_INTENT[role] : undefined;
  return s.role === r ? s : { ...s, role: r };
}

export function setExplicit(s: IntentState, id: IntentId | null, now = Date.now()): IntentState {
  const n = { ...s };
  if (id) {
    n.explicit = { id, at: now };
    n.url = undefined;
  } else {
    n.explicit = undefined;
    n.url = undefined; // "show me everything" also clears a campaign link's pull
    n.scores = {};
  }
  return n;
}

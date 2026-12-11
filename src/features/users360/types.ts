// Shapes shared by the 360 loaders and the generic renderer (no server imports — safe in client components).
export type Tone = "brand" | "ok" | "warn" | "sale" | "dark" | "muted";
export type CellObj = { t: string; href?: string; tone?: Tone; mono?: boolean; sub?: string };
export type Cell = string | number | null | undefined | CellObj;
export type Column = { key: string; label: string; align?: "right" };
export type TableSection = { title: string; note?: string; columns: Column[]; rows: Record<string, Cell>[]; empty: string; total?: number };
export type Stat = { label: string; value: string; hint?: string; tone?: Tone };
export type Pane = { stats?: Stat[]; sections: TableSection[]; notice?: string };

export type TimelineItem = { at: string; kind: string; title: string; detail?: string; href?: string; tone?: Tone };

export const TAB_KEYS = [
  "overview", "profile", "plan", "orders", "payments", "inventory", "enquiries", "chats", "support", "sessions", "documents", "wallet", "funding", "learning", "notifications", "audit", "timeline",
] as const;
export type TabKey = (typeof TAB_KEYS)[number];

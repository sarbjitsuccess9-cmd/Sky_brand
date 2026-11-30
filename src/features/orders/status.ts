// order_list.status codes used by the new app (see docs/DATABASE.md).
export const ORDER_STATUS = {
  0: { label: "Pending", tone: "warn" },
  1: { label: "Confirmed", tone: "brand" },
  2: { label: "Packed", tone: "brand" },
  3: { label: "Shipped", tone: "brand" },
  4: { label: "Delivered", tone: "ok" },
  5: { label: "Cancelled", tone: "sale" },
  6: { label: "Returned", tone: "muted" },
} as const;

export type OrderStatus = keyof typeof ORDER_STATUS;

export function statusLabel(s: number): string {
  return ORDER_STATUS[s as OrderStatus]?.label ?? "Unknown";
}
export function statusTone(s: number): "warn" | "brand" | "ok" | "sale" | "muted" {
  return ORDER_STATUS[s as OrderStatus]?.tone ?? "muted";
}

/** What can happen next from each status (Engine/Admin order actions). */
export const NEXT_STATUS: Record<number, number[]> = {
  0: [1, 5],
  1: [2, 5],
  2: [3, 5],
  3: [4, 6],
  4: [6],
  5: [],
  6: [],
};

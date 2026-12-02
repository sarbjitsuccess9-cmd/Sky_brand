// Display helpers for business types — safe on server and client.

export const MODE_LABEL: Record<"online" | "offline" | "hybrid", string> = {
  online: "Online",
  offline: "Offline",
  hybrid: "Online + offline",
};

export function formatInvestment(min: number | null, max: number | null): string {
  const f = (v: number) =>
    v >= 10_000_000 ? `₹${+(v / 10_000_000).toFixed(1)} Cr` : v >= 100_000 ? `₹${+(v / 100_000).toFixed(1)} L` : `₹${Math.round(v / 1000)}k`;
  if (min && max) return `${f(min)} – ${f(max)}`;
  if (max) return `up to ${f(max)}`;
  if (min) return `from ${f(min)}`;
  return "Flexible";
}

import "server-only";
import { flag } from "@/features/admin/flags";
import type { Role } from "@/lib/session";
import { PANELS, type Panel } from "./shared";

/** Which market switch a signed-in role sits behind. */
export function panelForRole(role: Role | null | undefined): Panel {
  switch (role) {
    case "customer": return "customer";
    case "entrepreneur": return "engine";
    case "vendor": case "retailer": return "seller";
    case "network": return "network";
    default: return "public";
  }
}

/** The global switch AND this panel's switch (a missing panel switch counts as on). Staff previews go through /admin/market instead. */
export async function marketOn(panel: Panel): Promise<boolean> {
  if (!(await flag("market_chart"))) return false;
  const f = PANELS.find((p) => p.key === panel)!.flag;
  return flag(f, true);
}

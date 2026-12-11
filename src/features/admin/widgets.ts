import type { ComponentType } from "react";
import { KpiStrip } from "./components/widgets/KpiStrip";
import { Attention } from "./components/widgets/Attention";
import { Health } from "./components/widgets/Health";
import { QuickLinks } from "./components/widgets/QuickLinks";
import { AutomationCard } from "@/features/automation/components/AutomationCard";
import { Activity, OrdersTrend, Pipeline, Signups, StaffActivity, TopStores } from "./components/widgets/Classic";

/**
 * DASHBOARD WIDGET REGISTRY — the cards on /admin.
 * A widget is an (async) server component with no props. To add one from another module:
 *   1. build `MyCard` (a server component, fetch its own data, wrap in <Panel>) anywhere in your feature folder;
 *   2. add ONE entry below:  { id: "my-card", title: "My card", module: "mymodule", size: "third", order: 60, Component: MyCard }
 * `module` is an ADMIN_MODULES key — the card is shown only to staff who can view it. Staff can hide cards for themselves ("Customise").
 * size: full = whole row · wide = 2/3 · half = 1/2 · third = 1/3 (always full width on phones). Lower `order` renders first.
 */
export type WidgetSize = "full" | "wide" | "half" | "third";
export type DashboardWidget = { id: string; title: string; description?: string; module: string; size: WidgetSize; order: number; Component: ComponentType };

const registry = new Map<string, DashboardWidget>();
export function registerWidget(w: DashboardWidget) {
  registry.set(w.id, w);
}
export function listWidgets(): DashboardWidget[] {
  return [...registry.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

[
  { id: "kpis", title: "Key numbers", description: "Revenue, orders, new people, plans, leads, support, documents — with trends.", module: "dashboard", size: "full", order: 10, Component: KpiStrip },
  { id: "attention", title: "Needs attention", description: "Everything waiting on a person.", module: "dashboard", size: "third", order: 20, Component: Attention },
  { id: "orders-trend", title: "Orders & GMV", module: "orders", size: "wide", order: 21, Component: OrdersTrend },
  { id: "signups", title: "Sign-ups per week", module: "entrepreneurs", size: "half", order: 30, Component: Signups },
  { id: "pipeline", title: "Order pipeline", module: "orders", size: "half", order: 31, Component: Pipeline },
  { id: "activity", title: "Recent activity", module: "dashboard", size: "wide", order: 40, Component: Activity },
  { id: "health", title: "System health", module: "settings", size: "third", order: 41, Component: Health },
  { id: "top-stores", title: "Top storefronts", module: "entrepreneurs", size: "third", order: 50, Component: TopStores },
  { id: "staff-activity", title: "What staff changed lately", module: "audit", size: "wide", order: 51, Component: StaffActivity },
  { id: "automation", title: "Automation", description: "Rules, errors and webhook retries.", module: "automation", size: "third", order: 52, Component: AutomationCard }, // AU
  { id: "quick-links", title: "Quick links", module: "dashboard", size: "full", order: 90, Component: QuickLinks },
].forEach((w) => registerWidget(w as DashboardWidget));

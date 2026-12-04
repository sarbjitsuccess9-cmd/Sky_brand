import "server-only";
import { planAtLeast } from "@/features/home/planRank";
import { directoryFacets, listConnections, listDirectory, listIncomingServiceOrders, listMyBookings, listMyServiceOrders, listPipelines, listReorderRules, listServices, listStores, myProducts } from "./queries";
import type { Me } from "./types";

export type SupplySearch = { tab?: string; q?: string; city?: string; category?: string; role?: string; moq?: string };

/** Everything the supply network page needs in one go (shared by /engine/supply and /seller/supply). */
export async function loadSupply(me: Me, sp: SupplySearch) {
  const filters = { q: sp.q?.trim() || undefined, city: sp.city || undefined, category: sp.category || undefined, role: sp.role || undefined, moq: sp.moq === "1" };
  const [directory, facets, connections, pipelines, products, rules, services, orders, incoming, stores, bookings] = await Promise.all([
    listDirectory(me, filters),
    directoryFacets(),
    listConnections(me),
    listPipelines(me),
    myProducts(me),
    listReorderRules(me),
    listServices(me),
    listMyServiceOrders(me),
    listIncomingServiceOrders(me),
    listStores(me),
    listMyBookings(me),
  ]);
  return {
    me,
    tab: ["network", "connections", "pipelines", "services", "warehouse"].includes(sp.tab ?? "") ? (sp.tab as string) : "network",
    filters: { q: filters.q ?? "", city: filters.city ?? "", category: filters.category ?? "", role: filters.role ?? "", moq: filters.moq },
    directory,
    facets,
    connections,
    pipelines,
    products,
    rules,
    services,
    orders,
    incoming,
    stores,
    bookings,
    canPipeline: planAtLeast(me.plan, "ascend"),
  };
}
export type SupplyData = Awaited<ReturnType<typeof loadSupply>>;

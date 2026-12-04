"use client";

import { useState } from "react";
import { Boxes, Network, Users, Warehouse, Workflow } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SupplyData } from "../load";
import { themeFor } from "./theme";
import { Connections, Directory } from "./NetworkTab";
import { PipelineTab } from "./PipelineTab";
import { ServicesTab } from "./ServicesTab";
import { WarehouseTab } from "./WarehouseTab";

const TABS = [
  { id: "network", label: "Find partners", icon: Network },
  { id: "connections", label: "Connections", icon: Users },
  { id: "pipelines", label: "Pipelines", icon: Workflow },
  { id: "services", label: "Automation services", icon: Boxes },
  { id: "warehouse", label: "Warehousing", icon: Warehouse },
] as const;

export function SupplyApp({ data }: { data: SupplyData }) {
  const t = themeFor(data.me.host);
  const [tab, setTab] = useState<string>(data.tab);
  const go = (id: string) => {
    setTab(id);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", id);
    window.history.replaceState(null, "", `?${sp.toString()}`);
  };
  const badge: Record<string, number> = {
    connections: data.connections.filter((c) => (c.status === "pending" && c.incoming) || c.unread > 0).length,
  };

  return (
    <div>
      <div className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist">
        {TABS.map((x) => {
          const Icon = x.icon;
          const on = tab === x.id;
          return (
            <button key={x.id} role="tab" aria-selected={on} onClick={() => go(x.id)} className={cn(on ? t.chipOn : t.chip, "inline-flex shrink-0 items-center gap-1.5")}>
              <Icon className="size-4" /> {x.label}
              {badge[x.id] ? <span className="ml-0.5 grid min-w-5 place-items-center rounded-full bg-sale px-1.5 text-[11px] font-bold text-white">{badge[x.id]}</span> : null}
            </button>
          );
        })}
      </div>

      {tab === "network" && <Directory rows={data.directory} facets={data.facets} filters={data.filters} t={t} onTab={go} />}
      {tab === "connections" && <Connections rows={data.connections} t={t} onTab={go} />}
      {tab === "pipelines" && (
        <PipelineTab allowed={data.canPipeline} host={data.me.host} pipelines={data.pipelines} connections={data.connections} stores={data.stores} services={data.services} products={data.products} rules={data.rules} t={t} />
      )}
      {tab === "services" && <ServicesTab services={data.services} orders={data.orders} incoming={data.incoming} plan={data.me.plan} t={t} />}
      {tab === "warehouse" && <WarehouseTab stores={data.stores} bookings={data.bookings} t={t} />}
    </div>
  );
}

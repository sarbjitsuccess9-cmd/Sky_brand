import { Boxes, Globe, Headset, Lock, Rocket, ShieldCheck, type LucideIcon } from "lucide-react";
import type { Feature } from "@/features/catalog/queries";

const ICONS: Record<string, LucideIcon> = { "shield-check": ShieldCheck, lock: Lock, globe: Globe, boxes: Boxes, headset: Headset, rocket: Rocket };

export function TrustStrip({ features }: { features: Feature[] }) {
  return (
    <div className="no-scrollbar grid auto-cols-[minmax(200px,1fr)] grid-flow-col overflow-x-auto rounded-2xl border border-line bg-white lg:grid-flow-row lg:grid-cols-6">
      {features.map((f, k) => {
        const Icon = ICONS[f.icon] ?? ShieldCheck;
        return (
          <div key={f.id} className={`group flex items-center gap-3 px-5 py-4 transition-colors hover:bg-mist ${k ? "border-l border-line" : ""}`}>
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand transition-all duration-300 group-hover:rotate-[-8deg] group-hover:bg-brand group-hover:text-white">
              <Icon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold leading-tight">{f.title}</span>
              {f.subtitle && <span className="block truncate text-[12px] text-muted">{f.subtitle}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

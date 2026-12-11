import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { RuleBuilder, type RuleInitial } from "@/features/automation/components/RuleBuilder";
import { safeJson } from "@/features/automation/conditions";
import type { ActionDef, ConditionSet } from "@/features/automation/catalog";
import { getRule, listEndpoints } from "@/features/automation/queries";

export const metadata = { title: "Rule builder" };

export default async function RulePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("automation", "view");
  const { id } = await params;
  const [canEdit, canDelete, endpoints] = await Promise.all([can("automation", "edit"), can("automation", "delete"), listEndpoints()]);
  let initial: RuleInitial;
  if (id === "new") {
    initial = { name: "", description: "", enabled: false, event_pattern: "", match: "all", conditions: [], actions: [{ type: "notify", params: { to: "staff_all", topic: "general" } }], priority: 100, once_key: "", max_per_hour: null };
  } else {
    const n = Number(id);
    const r = Number.isInteger(n) && n > 0 ? await getRule(n) : null;
    if (!r) notFound();
    const c = safeJson<ConditionSet | null>(r.conditions, null);
    initial = {
      id: r.id, name: r.name, description: r.description ?? "", enabled: r.enabled === 1, event_pattern: r.event_pattern, match: c?.match ?? "all",
      conditions: (c?.rules ?? []).map((x) => ({ field: x.field, op: x.op, value: x.value ?? "" })), actions: safeJson<ActionDef[]>(r.actions, []),
      priority: r.priority, once_key: r.once_key ?? "", max_per_hour: r.max_per_hour, is_system: r.is_system === 1,
    };
  }
  return (
    <div>
      <Link href="/admin/automation?tab=rules" className="mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink"><ChevronLeft className="size-4" /> All rules</Link>
      <PageHeader title={initial.id ? initial.name : "New rule"} description="When → If → Then. Test it with a pretend event before switching it on." />
      <RuleBuilder key={initial.id ?? "new"} initial={initial} endpoints={endpoints.map((e) => ({ id: e.id, name: e.name }))} canEdit={canEdit} canDelete={canDelete} />
    </div>
  );
}

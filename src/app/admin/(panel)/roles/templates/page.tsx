import Link from "next/link";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { can, requirePermission } from "@/features/admin/access";
import { moduleLabel } from "@/features/admin/modules";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { listTemplates } from "@/features/admin/roles/service";
import { DeleteTemplateForm, UseTemplateForm } from "@/features/admin/roles/components/RoleForms";
import { RolesTabs } from "@/features/admin/roles/components/RolesTabs";

export const metadata = { title: "Role templates" };

export default async function TemplatesPage() {
  await requirePermission("staff", "view");
  const [templates, canEdit] = await Promise.all([listTemplates(), can("staff", "edit")]);
  return (
    <div>
      <PageHeader title="Role templates" description="Ready-made roles for the people a growing company needs. Pick one, rename it if you like, then invite people into it. Nothing here has a password: accounts are created by invite." />
      <RolesTabs active="templates" />
      <ul className="grid gap-4 lg:grid-cols-2">
        {templates.map((t) => (
          <li key={t.id} className="flex flex-col rounded-2xl border border-line bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-display text-lg font-bold tracking-tight">{t.name}</h2>
              <div className="flex gap-1">{t.scope_kind !== "none" && <Badge tone="muted">works by {t.scope_kind}</Badge>}{t.is_system ? <Badge tone="muted">built-in</Badge> : <Badge tone="brand">custom</Badge>}</div>
            </div>
            <p className="mt-1 text-[13.5px] text-muted">{t.description}</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(t.perms).map(([m, acts]) => <li key={m} className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1 text-[12px]"><Check className="size-3 text-ok" />{moduleLabel(m).split(",")[0]?.split("(")[0]?.trim()}<span className="text-faint"> · {acts.length === 1 ? "view" : acts.filter((a) => a !== "view").join("/")}</span></li>)}
            </ul>
            <p className="mt-3 text-[12.5px] text-muted">Lands on <b className="text-ink">{t.landing_route}</b></p>
            {canEdit && <div className="mt-auto"><UseTemplateForm templateId={t.id} defaultName={t.name} />{!t.is_system && <div className="mt-2"><DeleteTemplateForm templateId={t.id} /></div>}</div>}
          </li>
        ))}
      </ul>
      <p className="mt-6 text-[13px] text-muted">After creating a role, <Link href="/admin/roles/people" className="font-semibold text-brand">invite people into it</Link>. Want your own template? Open any role and use “Save as template”.</p>
    </div>
  );
}

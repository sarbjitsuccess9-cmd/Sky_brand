import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader } from "@/features/admin/components/AdminUI";
import { AiTab, EventsTab, JobsTab, OverviewTab, RulesTab, RunsTab, TasksTab, WebhooksTab } from "@/features/automation/components/Tabs";

export const metadata = { title: "Automation & AI" };

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "rules", label: "Rules" },
  { key: "events", label: "Events" },
  { key: "runs", label: "Run history" },
  { key: "webhooks", label: "Webhooks" },
  { key: "ai", label: "AI assistant" },
  { key: "jobs", label: "Jobs" },
  { key: "tasks", label: "Tasks & tags" },
];

export default async function AutomationPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("automation", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "overview";
  const [canEdit, canDelete, canExport, canSettingsEdit] = await Promise.all([can("automation", "edit"), can("automation", "delete"), can("automation", "export"), can("settings", "edit")]);
  return (
    <div>
      <PageHeader
        title="Automation & AI"
        description="When something happens on Sky Brand, decide what should happen next — tell the team, create a task, call another system, or let AI draft a reply."
      />
      <LinkTabs active={tab} items={TABS.map((t) => ({ key: t.key, label: t.label, href: t.key === "overview" ? "/admin/automation" : `/admin/automation?tab=${t.key}` }))} />
      {tab === "overview" && <OverviewTab canExport={canExport} />}
      {tab === "rules" && <RulesTab sp={sp} canEdit={canEdit} canDelete={canDelete} />}
      {tab === "events" && <EventsTab sp={sp} canExport={canExport} />}
      {tab === "runs" && <RunsTab sp={sp} canExport={canExport} />}
      {tab === "webhooks" && <WebhooksTab sp={sp} canEdit={canEdit} canDelete={canDelete} canExport={canExport} />}
      {tab === "ai" && <AiTab sp={sp} canEdit={canEdit} canSettingsEdit={canSettingsEdit} canExport={canExport} />}
      {tab === "jobs" && <JobsTab canEdit={canEdit} />}
      {tab === "tasks" && <TasksTab sp={sp} canEdit={canEdit} />}
    </div>
  );
}

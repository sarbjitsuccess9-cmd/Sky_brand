import { Plus } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { FLAG_SCOPES, listFlags } from "@/features/admin/flags";
import { deleteFlag, saveFlag } from "@/features/admin/flagActions";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { FlagSwitch } from "@/features/admin/components/FlagControls";
import { Badge } from "@/components/ui/Bits";
import { Field, Input, Select } from "@/components/ui/Form";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Feature switches" };

const SCOPE_LABEL: Record<string, string> = { global: "Everyone", customer: "Shoppers", engine: "Entrepreneurs", seller: "Sellers", network: "Network", admin: "Staff" };

export default async function FlagsPage() {
  await requirePermission("settings", "view");
  const [flags, canEdit, canDelete] = await Promise.all([listFlags(), can("settings", "edit"), can("settings", "delete")]);
  return (
    <div>
      <PageHeader title="Feature switches" description="Turn parts of the platform on or off without a deploy. Code reads a switch with flag(&quot;key&quot;); changes apply within seconds." />
      <ul className="mb-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
        {flags.map((f) => (
          <li key={f.flag_key} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:flex-nowrap">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-[14px] font-semibold">{f.label}</p>
                <Badge tone="muted">{SCOPE_LABEL[f.scope] ?? f.scope}</Badge>
                {f.is_system ? <Badge tone="brand">built-in</Badge> : null}
              </div>
              {f.description && <p className="mt-0.5 text-[13px] text-muted">{f.description}</p>}
              <p className="mt-1 font-mono text-[11px] text-faint">flag(&quot;{f.flag_key}&quot;) · changed {timeAgo(f.updated_at)}</p>
            </div>
            <FlagSwitch flagKey={f.flag_key} label={f.label} enabled={f.enabled === 1} disabled={!canEdit} />
            {canDelete && !f.is_system && (
              <ActionForm action={deleteFlag}><input type="hidden" name="key" value={f.flag_key} /><ConfirmButton confirmLabel="Delete?">Delete</ConfirmButton></ActionForm>
            )}
          </li>
        ))}
        {flags.length === 0 && <li className="p-6 text-sm text-muted">No switches yet.</li>}
      </ul>
      {canEdit && (
        <Panel title="Add a switch" action={<Plus className="size-4 text-faint" />}>
          <ActionForm action={saveFlag} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="is_new" value="1" />
            <Field label="Key" htmlFor="f-key" hint="Used in code: flag(&quot;this_key&quot;)."><Input id="f-key" name="key" required placeholder="new_checkout" pattern="[a-z][a-z0-9_]{1,59}" /></Field>
            <Field label="Name" htmlFor="f-label"><Input id="f-label" name="label" required placeholder="New checkout flow" /></Field>
            <Field label="What it does" htmlFor="f-desc" className="sm:col-span-2"><Input id="f-desc" name="description" placeholder="One line a colleague would understand." /></Field>
            <Field label="Who it affects" htmlFor="f-scope"><Select id="f-scope" name="scope" defaultValue="global">{FLAG_SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}</Select></Field>
            <label className="flex items-center gap-2 self-end pb-3 text-[13px]"><input type="checkbox" name="enabled" value="1" className="size-4 accent-brand" /> Start switched on</label>
            <div className="sm:col-span-2"><SubmitButton>Add switch</SubmitButton></div>
          </ActionForm>
        </Panel>
      )}
    </div>
  );
}

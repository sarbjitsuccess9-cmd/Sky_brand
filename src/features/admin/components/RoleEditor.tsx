import { Copy, Trash2 } from "lucide-react";
import { Field, Input, Textarea } from "@/components/ui/Form";
import { ADMIN_MODULES, ALL_PERMS, type PermSet } from "../modules";
import { cloneRole, deleteRole, saveRole } from "../staff/actions";
import { ActionForm, ConfirmButton, SubmitButton } from "./ActionForm";
import { RoleMatrix } from "./PermMatrix";

type Role = { id: number; name: string; description: string | null; is_system: number; is_all: number; members: number };

/** Server wrapper: name + description + the permission matrix, with copy / delete for roles nobody uses. */
export function RoleEditor({ role, perms, grantable, canEdit }: { role: Role | null; perms: Record<string, PermSet>; grantable: Record<string, PermSet>; canEdit: boolean }) {
  const locked = Boolean(role?.is_all);
  const readOnly = locked || !canEdit;
  return (
    <div className="space-y-4">
      <ActionForm action={saveRole} className="space-y-4">
        <input type="hidden" name="id" value={role?.id ?? 0} />
        <div className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2">
          <Field label="Role name" htmlFor="r-name" hint={role?.is_system ? "Built-in role names are fixed." : undefined}>
            <Input id="r-name" name="name" defaultValue={role?.name ?? ""} required maxLength={80} readOnly={Boolean(role?.is_system) || readOnly} placeholder="e.g. Regional manager" />
          </Field>
          <Field label="What is this role for?" htmlFor="r-desc"><Textarea id="r-desc" name="description" defaultValue={role?.description ?? ""} className="min-h-[44px]" rows={2} readOnly={readOnly} placeholder="One line staff will see when picking a role." /></Field>
        </div>
        <RoleMatrix initial={perms} grantable={grantable} locked={readOnly} />
        {!readOnly && (
          <div className="sticky bottom-3 z-10 flex justify-end">
            <div className="rounded-full bg-white/90 p-1.5 shadow-lift backdrop-blur"><SubmitButton>{role ? "Save role" : "Create role"}</SubmitButton></div>
          </div>
        )}
      </ActionForm>
      {role && canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          {!role.is_all && <ActionForm action={cloneRole}><input type="hidden" name="id" value={role.id} /><SubmitButton variant="outline" size="sm"><Copy className="size-3.5" /> Copy as a new role</SubmitButton></ActionForm>}
          {!role.is_system && (role.members === 0 ? (
            <ActionForm action={deleteRole}><input type="hidden" name="id" value={role.id} /><ConfirmButton confirmLabel="Click again to delete the role"><Trash2 className="size-3.5" /> Delete role</ConfirmButton></ActionForm>
          ) : <span className="text-[12px] text-muted">{role.members} staff use this role — move them before deleting it.</span>)}
        </div>
      )}
    </div>
  );
}

export const emptyPerms = (): Record<string, PermSet> => Object.fromEntries(ADMIN_MODULES.map((m) => [m.key, { view: false, edit: false, delete: false, export: false }]));
export const allPerms = (): Record<string, PermSet> => Object.fromEntries(ADMIN_MODULES.map((m) => [m.key, { ...ALL_PERMS }]));

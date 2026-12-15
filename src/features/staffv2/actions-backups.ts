"use server";

import { unlink } from "node:fs/promises";
import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { actor, fail, int, num, ok } from "./common";
import { saveSetting } from "./settings";
import { backupPath, CLASSES, runRetention, writeBackup } from "./retention";

const P = "/admin/backups";
const summary = (r: Awaited<ReturnType<typeof runRetention>>["result"]) => Object.entries(r).map(([k, v]) => `${k}: ${v.error ? "failed" : v.skipped ?? v.rows}`).join(", ");

export async function saveRetentionClass(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("backups", "edit");
  const key = field(fd, "class_key");
  if (!CLASSES.some((c) => c.key === key)) return fail("Unknown data class.");
  const days = Math.round(num(fd, "days"));
  if (days < 7 || days > 3650) return fail("Keep data between 7 and 3650 days.");
  await exec("UPDATE sky_retention_classes SET days = ?, enabled = ?, backup_first = ?, updated_by = ? WHERE class_key = ?", [days, field(fd, "enabled") ? 1 : 0, field(fd, "backup_first") ? 1 : 0, g.uid, key]);
  await audit({ action: "retention.class_save", module: "backups", targetType: "retention_class", targetId: key, detail: `${days} days, ${field(fd, "enabled") ? "on" : "off"}, backup first ${field(fd, "backup_first") ? "yes" : "no"}` });
  return ok("Saved.", P);
}

export async function saveBackupSettings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("backups", "edit");
  const keep = Math.round(num(fd, "backup_keep_days"));
  if (keep < 7 || keep > 3650) return fail("Keep backups between 7 and 3650 days.");
  await saveSetting("backup_keep_days", String(keep));
  await saveSetting("dual_control", field(fd, "dual_control") ? "1" : "0");
  await audit({ action: "retention.settings", module: "backups", detail: `Backups kept ${keep} days; second-person approval ${field(fd, "dual_control") ? "on" : "off"}` });
  return ok("Saved.", P);
}

export async function dryRunAction(): Promise<ActionResult> {
  const g = await actor("backups", "view");
  const r = await runRetention({ mode: "dry", trigger: "manual", by: g.uid });
  await audit({ action: "retention.dry_run", module: "backups", targetType: "retention_run", targetId: r.runId, detail: summary(r.result).slice(0, 400) });
  return ok(`Dry run done — nothing was deleted. ${summary(r.result)}`, P);
}

export async function purgeNowAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("backups", "delete");
  const only = field(fd, "class_key") || undefined;
  if (only && !CLASSES.some((c) => c.key === only)) return fail("Unknown data class.");
  const r = await runRetention({ mode: "live", trigger: "manual", by: g.uid, only });
  await audit({ action: "retention.purge", module: "backups", targetType: "retention_run", targetId: r.runId, detail: summary(r.result).slice(0, 400) });
  return ok(`Purge finished. ${summary(r.result)}`, P);
}

export async function backupNowAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("backups", "edit");
  const c = CLASSES.find((x) => x.key === field(fd, "class_key"));
  if (!c) return fail("Pick a data class.");
  const b = await writeBackup(c, null, "manual", g.uid, null);
  if (!b) return fail("Nothing to back up.");
  await audit({ action: "backup.create", module: "backups", targetType: "backup", targetId: b.id, detail: `${c.key}: ${b.rows} rows` });
  return ok(`Backup #${b.id} saved (${b.rows} rows).`, P);
}

export async function deleteBackupAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("backups", "delete");
  const id = int(fd, "id");
  const b = await one<{ file_name: string; deleted_at: string | null }>("SELECT file_name, deleted_at FROM sky_backups WHERE id = ?", [id]);
  if (!b || b.deleted_at) return fail("That backup is already gone.");
  await unlink(backupPath(b.file_name)).catch(() => undefined);
  await exec("UPDATE sky_backups SET deleted_at = NOW() WHERE id = ?", [id]);
  await audit({ action: "backup.delete", module: "backups", targetType: "backup", targetId: id });
  return ok("Backup file deleted. The record stays.", P);
}

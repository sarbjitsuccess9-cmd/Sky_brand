"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { clearFlagCache, getFlag } from "@/features/admin/flags";
import type { ActionResult } from "@/features/admin/types";
import { field } from "@/lib/utils";
import { refreshMarket } from "./aggregate";
import { getConfig, saveConfig } from "./config";
import { clearMarketCache, listSeries } from "./queries";
import { METRICS, PANELS } from "./shared";

const ok = (message: string): ActionResult => { clearMarketCache(); revalidatePath("/admin/market"); revalidatePath("/market"); return { ok: true, message, ts: Date.now() }; };
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const SWITCHES = ["market_chart", ...PANELS.map((p) => p.flag)];

/** Global "turn that view off for everyone" and the per-panel switches. */
export async function setMarketSwitch(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("market", "edit");
  const key = field(fd, "key");
  const on = field(fd, "enabled") === "1";
  if (!SWITCHES.includes(key)) return fail("That is not a market switch.");
  const f = await getFlag(key);
  if (!f) return fail("The switch is missing — run the database update (npm run db:migrate).");
  await exec("UPDATE sky_feature_flags SET enabled = ?, updated_by = ? WHERE flag_key = ?", [on ? 1 : 0, s.uid, key]);
  clearFlagCache();
  await audit({ action: "market.switch", module: "market", targetType: "flag", targetId: key, detail: `${f.label}: ${on ? "ON" : "OFF"}`, before: { enabled: !!f.enabled }, after: { enabled: on } });
  return ok(key === "market_chart" ? (on ? "The Sky market chart is on again everywhere." : "The Sky market chart is now off for everyone.") : `${f.label} is now ${on ? "on" : "off"}.`);
}

const n = (fd: FormData, k: string, lo: number, hi: number) => { const v = Number(field(fd, k)); return Number.isFinite(v) && field(fd, k) !== "" ? Math.min(hi, Math.max(lo, v)) : null; };

export async function saveIndexSettings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("market", "edit");
  const before = await getConfig();
  const weights = { ...before.weights };
  for (const m of METRICS) { const v = n(fd, `w_${m}`, 0, 100); if (v === null) return fail(`Give "${m}" a weight between 0 and 100.`); weights[m] = Math.round(v); }
  if (Object.values(weights).every((w) => w === 0)) return fail("At least one metric needs a weight above zero.");
  const win = n(fd, "window_hours", 6, 336), sm = n(fd, "smoothing", 0.05, 1), base = n(fd, "base_days", 7, 180), back = n(fd, "backfill_days", 7, 120);
  const refresh = n(fd, "refresh_minutes", 5, 1440), cl = n(fd, "client_refresh_sec", 0, 3600), minA = n(fd, "min_activity", 0, 10000), tmax = n(fd, "ticker_max", 0, 20);
  if ([win, sm, base, back, refresh, cl, minA, tmax].some((x) => x === null)) return fail("One of the numbers is empty or out of range.");
  const next = { weights, windowHours: Math.round(win!), smoothing: sm!, baseDays: Math.round(base!), backfillDays: Math.round(back!), refreshMinutes: Math.round(refresh!), clientRefreshSec: Math.round(cl!), minActivity: Math.round(minA!), tickerMax: Math.round(tmax!) };
  await saveConfig(next, s.uid);
  await audit({ action: "market.settings", module: "market", detail: "Index definition / refresh settings saved", before, after: next });
  return ok("Saved. New weights apply to new hours; use “Rebuild history” to re-draw the past with them.");
}

export async function saveTicker(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("market", "edit");
  const list = await listSeries();
  for (const s of list) {
    const ticker = field(fd, `t:${s.series}`) === "1" ? 1 : 0;
    const enabled = field(fd, `e:${s.series}`) === "1" ? 1 : 0;
    const order = Math.max(0, Math.min(999, Number(field(fd, `o:${s.series}`)) || 0));
    if (s.series === "index") { await exec("UPDATE sky_market_series SET ticker = ?, sort_order = ? WHERE series = 'index'", [ticker, order]); continue; }
    await exec("UPDATE sky_market_series SET ticker = ?, enabled = ?, sort_order = ? WHERE series = ?", [ticker, enabled, order, s.series]);
  }
  await audit({ action: "market.ticker", module: "market", detail: `Ticker items: ${list.filter((s) => field(fd, `t:${s.series}`) === "1").map((s) => s.series).join(", ")}` });
  return ok("Ticker and sector list saved.");
}

export async function refreshNow(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("market", "edit");
  const rebuild = field(fd, "rebuild") === "1";
  const r = await refreshMarket({ rebuild, staffId: s.uid });
  await audit({ action: rebuild ? "market.rebuild" : "market.refresh", module: "market", detail: r.skipped ?? r.note });
  if (r.skipped) return fail(r.skipped);
  return r.ok ? ok(rebuild ? `History rebuilt: ${r.ticks.toLocaleString("en-IN")} hourly points.` : `Refreshed: ${r.ticks} hourly points written.`) : fail(`Refresh failed: ${r.note}`);
}

/** Removes the illustrative starter history (and, with it, any starter series that never got real data). */
export async function purgeIllustrative(): Promise<ActionResult> {
  await requirePermission("market", "delete");
  const real = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_market_ticks WHERE series = 'index' AND is_seed = 0");
  if (Number(real?.n ?? 0) === 0) return fail("There is no real history yet — keep the illustrative curve until the first real refresh.");
  const r = await exec("DELETE FROM sky_market_ticks WHERE is_seed = 1");
  await audit({ action: "market.purge_seed", module: "market", detail: `Deleted ${r.affectedRows} illustrative ticks` });
  return ok(`Removed ${r.affectedRows.toLocaleString("en-IN")} illustrative points.`);
}

"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { clearFlagCache, getFlag } from "@/features/admin/flags";
import type { ActionResult } from "@/features/admin/types";
import { field } from "@/lib/utils";
import { refreshMarket } from "./aggregate";
import { getConfig, getDisplayConfig, saveConfig, saveDisplayConfig } from "./config";
import { affectedFrom, LIMITS, validateKeys, type KeyInput, type Keyframe } from "./display";
import { activeKeyframes, advanceDisplay, mapRevision, platformNow } from "./map";
import { clearMarketCache, listSeries } from "./queries";
import { METRICS, PANELS, toNaive } from "./shared";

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
  await advanceDisplay(rebuild ? { rebuildFrom: "all" } : {}).catch(() => {}); // a rebuilt real history re-draws the user line too (the map is kept)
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
  await advanceDisplay({ rebuildFrom: "all" }).catch(() => {});
  await audit({ action: "market.purge_seed", module: "market", detail: `Deleted ${r.affectedRows} illustrative ticks` });
  return ok(`Removed ${r.affectedRows.toLocaleString("en-IN")} illustrative points.`);
}

/* ── the map: keyframes the admin draws, applied to what users see ──────────────────────────────── */
const nowOrFrom = (from: number | null, nowH: number, redrawPast: boolean) => (from === null ? null : redrawPast ? from : Math.max(from, nowH));

/** Replace the active map with what the editor sends. Only hours from the first changed keyframe on are re-drawn (and, unless "re-draw history" is ticked, only from now on). */
export async function saveMap(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("market", "edit");
  let raw: unknown;
  try { raw = JSON.parse(field(fd, "keys") || "[]"); } catch { return fail("The map could not be read — reload the page and try again."); }
  const nowH = await platformNow();
  const v = validateKeys(raw, nowH);
  if (!v.ok) return fail(v.error);
  if ((await mapRevision()) !== field(fd, "rev")) return fail("Another admin changed the map while you were editing. Reload the page to see their version, then redo your change.");
  const before = await activeKeyframes();
  const byId = new Map(before.map((k) => [k.id, k]));
  const sig = (k: KeyInput | Keyframe) => `${k.kind}|${k.at}|${k.until ?? ""}|${k.value ?? ""}|${k.ease}|${k.note ?? ""}`;
  const keep = new Set<number>();
  const nz = (ms: number | null) => (ms === null ? null : toNaive(ms));
  for (const k of v.keys) {
    const old = k.id !== undefined ? byId.get(k.id) : undefined;
    if (old) {
      keep.add(old.id);
      if (sig(old) !== sig(k)) await exec("UPDATE sky_market_keyframes SET kind = ?, at_time = ?, until_time = ?, value = ?, ease = ?, note = ?, updated_by = ? WHERE id = ? AND status = 'active'", [k.kind, toNaive(k.at), nz(k.until), k.value, k.ease, k.note ?? null, s.uid, old.id]);
    } else {
      await exec("INSERT INTO sky_market_keyframes (series, kind, at_time, until_time, value, ease, note, created_by, updated_by) VALUES ('index', ?, ?, ?, ?, ?, ?, ?, ?)", [k.kind, toNaive(k.at), nz(k.until), k.value, k.ease, k.note ?? null, s.uid, s.uid]);
    }
  }
  for (const k of before) if (!keep.has(k.id)) await exec("UPDATE sky_market_keyframes SET status = 'cleared', cleared_at = NOW(), updated_by = ? WHERE id = ?", [s.uid, k.id]);
  const after = await activeKeyframes();
  const from = nowOrFrom(affectedFrom(before, after), nowH, field(fd, "redraw") === "1");
  const brief = (a: Keyframe[]) => a.map((k) => ({ kind: k.kind, at: toNaive(k.at), until: k.until ? toNaive(k.until) : undefined, value: k.value ?? undefined, ease: k.kind === "point" ? k.ease : undefined }));
  await audit({ action: "market.map.save", module: "market", targetType: "chart", targetId: "index", detail: from === null ? "Map saved (no change)" : `Map saved: ${after.length} keyframes, user line re-drawn from ${toNaive(from)}`, before: brief(before), after: brief(after) });
  if (from !== null) await advanceDisplay({ rebuildFrom: from });
  return ok(from === null ? "Nothing changed." : `Map saved. Users' line glides to it — no jumps (${after.length} keyframe${after.length === 1 ? "" : "s"} active).`);
}

/** "Reset to real": clears every keyframe; the user line glides back to the real index. */
export async function resetMapToReal(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("market", "edit");
  const before = await activeKeyframes();
  if (!before.length) return fail("The map is already empty — users already see the real index.");
  await exec("UPDATE sky_market_keyframes SET status = 'cleared', cleared_at = NOW(), updated_by = ? WHERE series = 'index' AND status = 'active'", [s.uid]);
  const nowH = await platformNow();
  const from = nowOrFrom(affectedFrom(before, []), nowH, field(fd, "redraw") === "1");
  await audit({ action: "market.map.reset", module: "market", targetType: "chart", targetId: "index", detail: `Reset to real: ${before.length} keyframes cleared`, before: before.map((k) => ({ kind: k.kind, at: toNaive(k.at), value: k.value })), after: [] });
  if (from !== null) await advanceDisplay({ rebuildFrom: from });
  return ok("Reset to real data. Users' line glides back to the real index.");
}

export async function saveDisplaySettings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("market", "edit");
  const before = await getDisplayConfig();
  const step = n(fd, "max_step_pct", LIMITS.stepPct[0], LIMITS.stepPct[1]), day = n(fd, "max_day_pct", LIMITS.dayPct[0], LIMITS.dayPct[1]), noise = n(fd, "noise_pct", LIMITS.noisePct[0], LIMITS.noisePct[1]);
  if (step === null || day === null || noise === null) return fail("One of the numbers is empty or out of range.");
  if (day < step * 2) return fail("The 24-hour cap must be at least twice the hourly cap, or the line could never move.");
  const next = { mapEnabled: field(fd, "map_enabled") === "1", maxStepPct: step, maxDayPct: day, noisePct: noise };
  await saveDisplayConfig(next, s.uid);
  await audit({ action: "market.map.settings", module: "market", detail: `Map ${next.mapEnabled ? "on" : "off"} · max ${step}%/h · ${day}%/24 h · wobble ${noise}%`, before, after: next });
  await advanceDisplay({ rebuildFrom: await platformNow() }); // history stays; the new rules apply from this hour on
  return ok(next.mapEnabled === before.mapEnabled ? "Display rules saved. They apply from this hour on." : next.mapEnabled ? "The map is on again — users' line glides to it." : "The map is off — users' line glides back to the real index.");
}

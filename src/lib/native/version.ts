import { isNative, platform, plugin } from "./platform";

export type UpdateInfo = {
  required: boolean; // below min_version → block the app until updated
  available: boolean; // below latest_version → gentle nudge
  latest: string;
  min: string;
  message: string;
  store_url: string;
  maintenance: { on: boolean; message: string; until: string };
};

/** "1.10.0" > "1.9.2". Missing parts count as 0; non-numeric parts are ignored. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** Version of the installed native shell ("1.0.0"), or null on the web. */
export async function nativeAppVersion(): Promise<string | null> {
  try {
    const info = (await plugin<{ getInfo(): Promise<{ version: string }> }>("App")?.getInfo()) ?? null;
    return info?.version ?? null;
  } catch {
    return null;
  }
}

/** Asks GET /api/v1/config whether this installed app must / may update. Returns null on the web or when offline. */
export async function checkAppVersion(): Promise<UpdateInfo | null> {
  if (!isNative()) return null;
  try {
    const v = (await nativeAppVersion()) ?? "0.0.0";
    const res = await fetch(`/api/v1/config?platform=${platform()}&v=${encodeURIComponent(v)}`, { cache: "no-store" });
    if (!res.ok) return null;
    const j = (await res.json()) as { data?: { update?: UpdateInfo; maintenance?: { app: boolean; message: string; until: string } } };
    const u = j.data?.update;
    if (!u) return null;
    return { ...u, maintenance: { on: Boolean(j.data?.maintenance?.app), message: j.data?.maintenance?.message ?? "", until: j.data?.maintenance?.until ?? "" } };
  } catch {
    return null;
  }
}

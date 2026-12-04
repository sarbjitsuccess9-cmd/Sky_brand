import { STATE_TILES, stateCode } from "../states";
import type { StateCount } from "../queries";

/** Tile map of India: one tile per state, brighter = more members in your team. */
export function StatesMap({ data, compact }: { data: StateCount[]; compact?: boolean }) {
  const byCode = new Map<string, StateCount>();
  for (const d of data) {
    const c = stateCode(d.state);
    if (!c) continue;
    const prev = byCode.get(c);
    byCode.set(c, prev ? { state: c, members: prev.members + d.members, cities: [...new Set([...prev.cities, ...d.cities])] } : { ...d, state: c });
  }
  const max = Math.max(1, ...[...byCode.values()].map((d) => d.members));
  const cols = 9;
  const rows = 7;
  const size = compact ? 34 : 52;
  const gap = compact ? 4 : 6;
  return (
    <div className="overflow-x-auto">
      <div className="relative mx-auto" style={{ width: cols * (size + gap), height: rows * (size + gap) }}>
        {STATE_TILES.map((t) => {
          const d = byCode.get(t.code);
          const k = d ? 0.25 + 0.75 * (d.members / max) : 0;
          return (
            <div
              key={t.code}
              title={`${t.name}: ${d ? `${d.members} member${d.members === 1 ? "" : "s"}${d.cities.length ? ` · ${d.cities.join(", ")}` : ""}` : "nobody yet"}`}
              className="group absolute grid place-items-center rounded-lg border text-center transition duration-300 hover:z-10 hover:scale-110"
              style={{
                left: t.col * (size + gap),
                top: t.row * (size + gap),
                width: size,
                height: size,
                background: d ? `rgba(34, 211, 238, ${k})` : "rgba(255,255,255,0.04)",
                borderColor: d ? `rgba(34, 211, 238, ${Math.min(1, k + 0.2)})` : "rgba(255,255,255,0.08)",
                boxShadow: d ? `0 0 ${Math.round(24 * k)}px rgba(34,211,238,${k * 0.7})` : undefined,
              }}
            >
              <span className={`font-mono font-bold ${compact ? "text-[9px]" : "text-[11px]"} ${d && k > 0.55 ? "text-ink" : "text-white/80"}`}>{t.code}</span>
              {!compact && d && <span className={`-mt-2 text-[10px] font-semibold ${k > 0.55 ? "text-ink/80" : "text-white/70"}`}>{d.members}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

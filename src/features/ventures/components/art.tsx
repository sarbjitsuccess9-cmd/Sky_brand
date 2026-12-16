import { AUTO_LABEL, INFRA_LABEL } from "../lib";

// Generated SVG illustrations & diagrams. Pure functions of the venture data, so a staff edit redraws them: no image files to keep in step.
const BRAND = "#1463FF";
const GLOW = "#22D3EE";
const NIGHT = "#070B16";
const NIGHT2 = "#0E1630";

const wrap = (s: string, max: number, lines = 2): string[] => {
  const words = s.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) {
      out.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const keep = out.slice(0, lines);
    keep[lines - 1] = keep[lines - 1]!.slice(0, Math.max(1, max - 1)).replace(/\s+\S*$/, "") + "…";
    return keep;
  }
  return out;
};

/* ── Scene art ─────────────────────────────────────────────────────────────────────────────── */
function Scene({ motif }: { motif: string }) {
  switch (motif) {
    case "drone":
      return (
        <g>
          <path d="M0 300 L120 250 L240 285 L380 230 L520 275 L640 240 V360 H0Z" fill="#101C3D" />
          <g transform="translate(250 90)">
            <rect x="46" y="38" width="48" height="20" rx="8" fill="#fff" />
            <path d="M70 58 V86" stroke={GLOW} strokeWidth="3" />
            <rect x="52" y="86" width="36" height="28" rx="4" fill={BRAND} />
            <path d="M0 24 H44 M96 24 H140" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
            <ellipse cx="6" cy="18" rx="30" ry="4" fill={GLOW} opacity=".5" />
            <ellipse cx="134" cy="18" rx="30" ry="4" fill={GLOW} opacity=".5" />
            <path d="M20 24 L48 44 M120 24 L92 44" stroke="#fff" strokeWidth="3" />
          </g>
          <path d="M70 280 C 200 200, 300 230, 330 200 S 500 150, 580 120" fill="none" stroke={GLOW} strokeWidth="2" strokeDasharray="6 8" />
          <rect x="52" y="262" width="36" height="22" rx="3" fill={BRAND} /><rect x="560" y="106" width="40" height="24" rx="3" fill={BRAND} />
        </g>
      );
    case "factory":
      return (
        <g>
          <rect x="60" y="170" width="520" height="130" fill="#12204A" />
          <path d="M60 170 L130 130 V170 M130 170 L200 130 V170 M200 170 L270 130 V170" fill="#12204A" stroke="#1B2E66" strokeWidth="2" />
          <rect x="440" y="90" width="26" height="80" fill="#1B2E66" /><circle cx="454" cy="80" r="10" fill="#fff" opacity=".15" /><circle cx="470" cy="60" r="14" fill="#fff" opacity=".1" />
          <path d="M60 290 H580" stroke={GLOW} strokeWidth="6" strokeDasharray="14 8" />
          <g stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none"><path d="M180 290 V220 L240 200" /><path d="M400 290 V230 L340 210" /></g>
          <circle cx="180" cy="220" r="9" fill={BRAND} /><circle cx="400" cy="230" r="9" fill={BRAND} />
          {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={90 + i * 80} y="188" width="40" height="22" rx="3" fill={i % 2 ? "#f5c451" : GLOW} opacity=".55" />)}
        </g>
      );
    case "cold":
      return (
        <g>
          <rect x="120" y="100" width="400" height="190" rx="14" fill="#12204A" stroke="#1B2E66" strokeWidth="3" />
          <path d="M320 130 V260 M262 160 L378 230 M262 230 L378 160" stroke={GLOW} strokeWidth="5" strokeLinecap="round" />
          <circle cx="320" cy="195" r="10" fill="#fff" />
          <rect x="150" y="268" width="90" height="12" rx="3" fill="#fff" opacity=".2" /><rect x="400" y="268" width="90" height="12" rx="3" fill="#fff" opacity=".2" />
          <g transform="translate(470 60)"><rect width="110" height="40" rx="8" fill={BRAND} /><text x="55" y="26" textAnchor="middle" fontSize="18" fontWeight="700" fill="#fff">-18 °C</text></g>
        </g>
      );
    case "shelves":
      return (
        <g>
          {[0, 1, 2].map((r) => (
            <g key={r}>
              <rect x="60" y={110 + r * 70} width="360" height="6" fill="#1B2E66" />
              {[0, 1, 2, 3, 4].map((c) => <rect key={c} x={74 + c * 68} y={76 + r * 70} width="54" height="34" rx="3" fill={(r + c) % 2 ? GLOW : BRAND} opacity=".75" />)}
            </g>
          ))}
          <g transform="translate(450 190)"><rect width="110" height="60" rx="10" fill="#fff" /><rect x="14" y="-26" width="34" height="26" rx="3" fill={BRAND} /><circle cx="26" cy="68" r="12" fill={NIGHT2} stroke="#fff" strokeWidth="3" /><circle cx="86" cy="68" r="12" fill={NIGHT2} stroke="#fff" strokeWidth="3" /><circle cx="94" cy="20" r="5" fill={GLOW} /></g>
          <path d="M60 300 H580" stroke={GLOW} strokeDasharray="8 8" />
        </g>
      );
    case "ev":
      return (
        <g>
          <path d="M0 290 H640" stroke="#1B2E66" strokeWidth="6" />
          <g transform="translate(150 150)"><path d="M0 100 V60 L40 20 H200 L240 60 V100Z" fill="#fff" /><rect x="50" y="30" width="60" height="30" fill={NIGHT2} opacity=".7" /><rect x="120" y="30" width="60" height="30" fill={NIGHT2} opacity=".7" /><circle cx="56" cy="104" r="22" fill={NIGHT2} stroke="#fff" strokeWidth="5" /><circle cx="184" cy="104" r="22" fill={NIGHT2} stroke="#fff" strokeWidth="5" /></g>
          <path d="M480 290 V170 H520 V290" fill="#12204A" /><rect x="470" y="150" width="60" height="50" rx="8" fill={BRAND} />
          <path d="M498 162 L488 182 H500 L494 198 L512 174 H500Z" fill="#fff" />
          <path d="M400 220 C 440 220, 440 190, 470 190" stroke={GLOW} strokeWidth="4" fill="none" />
        </g>
      );
    case "ai":
      return (
        <g>
          <rect x="190" y="90" width="260" height="170" rx="18" fill="#12204A" stroke={BRAND} strokeWidth="3" />
          <g fill="none" stroke={GLOW} strokeWidth="3"><path d="M230 150 H280 L300 120 H350 L370 150 H410" /><path d="M230 200 H300 L320 230 H410" /></g>
          {[[230, 150], [300, 120], [350, 120], [410, 150], [230, 200], [320, 230], [410, 230]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="8" fill={i % 2 ? "#fff" : BRAND} />)}
          <g stroke="#fff" strokeWidth="3" opacity=".5">{[120, 160, 200, 240].map((y) => <path key={y} d={`M170 ${y} H190 M450 ${y} H470`} />)}</g>
          <text x="320" y="190" textAnchor="middle" fontSize="38" fontWeight="800" fill="#fff" opacity=".9">AI</text>
        </g>
      );
    case "headset":
      return (
        <g>
          <path d="M220 200 V160 a100 100 0 0 1 200 0 V200" fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" />
          <rect x="196" y="190" width="42" height="74" rx="16" fill={BRAND} /><rect x="402" y="190" width="42" height="74" rx="16" fill={BRAND} />
          <path d="M424 262 C 424 300, 380 300, 340 300" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" /><circle cx="334" cy="300" r="12" fill={GLOW} />
          <g transform="translate(470 70)"><rect width="130" height="50" rx="14" fill="#fff" /><circle cx="30" cy="25" r="5" fill={BRAND} /><circle cx="50" cy="25" r="5" fill={BRAND} opacity=".6" /><circle cx="70" cy="25" r="5" fill={BRAND} opacity=".3" /></g>
          <g transform="translate(40 100)"><rect width="130" height="50" rx="14" fill={GLOW} opacity=".8" /><path d="M24 25 H106" stroke={NIGHT} strokeWidth="4" strokeLinecap="round" /></g>
        </g>
      );
    case "farm":
      return (
        <g>
          {[0, 1, 2].map((r) => (
            <g key={r}>
              <rect x="120" y={90 + r * 66} width="400" height="12" rx="3" fill="#1B2E66" />
              <rect x="120" y={80 + r * 66} width="400" height="4" fill="#d946ef" opacity=".7" />
              {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => <path key={c} d={`M${146 + c * 46} ${90 + r * 66} v-14 m-8 0 q8 -14 16 0`} stroke="#4ade80" strokeWidth="4" fill="none" strokeLinecap="round" />)}
            </g>
          ))}
          <circle cx="570" cy="80" r="26" fill={GLOW} opacity=".25" /><path d="M570 62 V98 M552 80 H588" stroke={GLOW} strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    case "kitchen":
      return (
        <g>
          <rect x="80" y="210" width="480" height="70" rx="8" fill="#12204A" />
          <g transform="translate(140 130)"><ellipse cx="60" cy="70" rx="64" ry="12" fill="#1B2E66" /><path d="M0 60 H120 V40 a60 40 0 0 0 -120 0Z" fill="#fff" /><circle cx="60" cy="0" r="8" fill={GLOW} /></g>
          <g transform="translate(330 120)"><rect width="150" height="90" rx="10" fill={NIGHT2} stroke={BRAND} strokeWidth="3" /><rect x="14" y="14" width="56" height="30" rx="4" fill={GLOW} opacity=".7" /><rect x="80" y="14" width="56" height="30" rx="4" fill="#fff" opacity=".5" /><rect x="14" y="54" width="122" height="10" rx="3" fill="#fff" opacity=".3" /></g>
          <path d="M100 100 q10 -20 0 -40 M130 100 q10 -20 0 -40" stroke="#fff" strokeWidth="3" opacity=".3" fill="none" />
        </g>
      );
    case "print":
      return (
        <g>
          <rect x="190" y="90" width="260" height="190" rx="12" fill="none" stroke="#fff" strokeWidth="6" />
          <rect x="190" y="130" width="260" height="10" fill={BRAND} /><rect x="296" y="116" width="48" height="38" rx="6" fill="#fff" />
          <path d="M320 154 V172" stroke={GLOW} strokeWidth="4" />
          <rect x="250" y="236" width="140" height="44" rx="6" fill={GLOW} opacity=".8" />
          {[0, 1, 2, 3].map((i) => <path key={i} d={`M250 ${244 + i * 9} H390`} stroke={NIGHT} strokeWidth="2" opacity=".3" />)}
          <rect x="190" y="280" width="260" height="10" rx="3" fill="#1B2E66" />
        </g>
      );
    case "solar":
      return (
        <g>
          <circle cx="540" cy="70" r="34" fill="#f5c451" opacity=".9" />
          <g stroke="#f5c451" strokeWidth="4" strokeLinecap="round" opacity=".6">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M540 22 V12" transform={`rotate(${a} 540 70)`} />)}</g>
          <g transform="translate(110 150) skewX(-18)">{[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) => <rect key={`${r}${c}`} x={c * 72} y={r * 44} width="66" height="38" rx="3" fill={(r + c) % 2 ? BRAND : "#1B46C9"} stroke="#fff" strokeOpacity=".4" />))}</g>
          <path d="M120 300 H540" stroke="#1B2E66" strokeWidth="6" />
        </g>
      );
    case "store":
      return (
        <g>
          <rect x="140" y="130" width="360" height="160" fill="#12204A" />
          <path d="M120 130 H520 L500 90 H140Z" fill={BRAND} />
          {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${140 + i * 72} 130 q36 24 72 0`} fill="#fff" opacity=".85" />)}
          <rect x="190" y="180" width="90" height="110" fill={NIGHT2} stroke={GLOW} strokeWidth="3" /><rect x="330" y="180" width="130" height="64" fill={GLOW} opacity=".25" />
          <g transform="translate(380 200)"><rect width="30" height="20" rx="4" fill="#fff" /><path d="M-10 -4 H0 L6 14" stroke="#fff" strokeWidth="3" fill="none" /></g>
          <circle cx="235" cy="235" r="8" fill={GLOW} />
        </g>
      );
    default:
      return (
        <g>
          <rect x="140" y="100" width="360" height="180" rx="20" fill="#12204A" stroke={BRAND} strokeWidth="3" />
          <circle cx="320" cy="190" r="46" fill={BRAND} opacity=".6" /><circle cx="320" cy="190" r="22" fill="#fff" />
        </g>
      );
  }
}

/** Night-sky card with a generated scene. 16:9, scales to any width. */
export function VentureArt({ motif, className, label }: { motif?: string | null; className?: string; label?: string }) {
  const m = motif || "grid";
  return (
    <svg viewBox="0 0 640 360" className={className} role="img" aria-label={label || "Illustration"} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`bg-${m}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={NIGHT} /><stop offset="1" stopColor={NIGHT2} /></linearGradient>
        <pattern id={`gr-${m}`} width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0 H0 V32" fill="none" stroke="#fff" strokeOpacity=".05" /></pattern>
      </defs>
      <rect width="640" height="360" fill={`url(#bg-${m})`} />
      <rect width="640" height="360" fill={`url(#gr-${m})`} />
      <circle cx="90" cy="60" r="120" fill={BRAND} opacity=".18" />
      <Scene motif={m} />
    </svg>
  );
}

/* ── Workflow diagram ──────────────────────────────────────────────────────────────────────── */
const LEVEL_FILL: Record<string, string> = { manual: "#E2E8F0", assisted: "#BFDBFE", automated: "#60A5FA", autonomous: BRAND };
const LEVEL_TEXT: Record<string, string> = { manual: "#0F172A", assisted: "#0F172A", automated: "#0F172A", autonomous: "#fff" };

type S = { step_no: number; title: string; automation: string; duration: string | null; role: string | null };

function Flow({ stages, cols, w }: { stages: S[]; cols: number; w: number }) {
  const gapX = 28, gapY = 44, nodeH = 104;
  const nodeW = (w - gapX * (cols - 1) - 8) / cols;
  const rows = Math.ceil(stages.length / cols);
  const h = rows * nodeH + (rows - 1) * gapY + 8;
  const pos = (i: number) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const col = r % 2 === 0 ? c : cols - 1 - c; // snake so arrows stay short
    return { x: 4 + col * (nodeW + gapX), y: 4 + r * (nodeH + gapY) };
  };
  const maxChars = Math.max(10, Math.floor((nodeW - 20) / 7.2));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Workflow stages in order">
      <defs><marker id="fv-arr" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8Z" fill="#94A3B8" /></marker></defs>
      {stages.map((s, i) => {
        const p = pos(i);
        const n = stages[i + 1] && pos(i + 1);
        const sameRow = n && n.y === p.y;
        const goingRight = n && n.x > p.x;
        return (
          <g key={s.step_no}>
            {n && (sameRow ? (
              <path d={goingRight ? `M${p.x + nodeW} ${p.y + nodeH / 2} H${n.x - 3}` : `M${p.x} ${p.y + nodeH / 2} H${n.x + nodeW + 3}`} stroke="#94A3B8" strokeWidth="2" markerEnd="url(#fv-arr)" />
            ) : (
              <path d={`M${p.x + nodeW / 2} ${p.y + nodeH} V${n.y - 3}`} stroke="#94A3B8" strokeWidth="2" markerEnd="url(#fv-arr)" />
            ))}
            <rect x={p.x} y={p.y} width={nodeW} height={nodeH} rx="16" fill={LEVEL_FILL[s.automation] ?? "#E2E8F0"} />
            <circle cx={p.x + 22} cy={p.y + 22} r="13" fill={NIGHT} />
            <text x={p.x + 22} y={p.y + 27} textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">{s.step_no}</text>
            <text x={p.x + nodeW - 12} y={p.y + 26} textAnchor="end" fontSize="10" fontWeight="600" fill={LEVEL_TEXT[s.automation]} opacity=".8">{(AUTO_LABEL[s.automation] ?? s.automation).toUpperCase()}</text>
            {wrap(s.title, maxChars, 2).map((l, k) => <text key={k} x={p.x + 14} y={p.y + 58 + k * 17} fontSize="14" fontWeight="700" fill={LEVEL_TEXT[s.automation]}>{l}</text>)}
            <text x={p.x + 14} y={p.y + nodeH - 12} fontSize="11" fill={LEVEL_TEXT[s.automation]} opacity=".75">{[s.duration, ].filter(Boolean).join("").slice(0, maxChars + 4)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function WorkflowDiagram({ stages }: { stages: S[] }) {
  if (!stages.length) return null;
  return (
    <div>
      <div className="hidden sm:block"><Flow stages={stages} cols={Math.min(4, stages.length)} w={960} /></div>
      <div className="sm:hidden"><Flow stages={stages} cols={1} w={340} /></div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted" aria-label="Automation level">
        {(["manual", "assisted", "automated", "autonomous"] as const).map((k) => (
          <li key={k} className="inline-flex items-center gap-1.5"><span className="size-3 rounded" style={{ background: LEVEL_FILL[k] }} />{AUTO_LABEL[k]}</li>
        ))}
      </ul>
    </div>
  );
}

/* ── Infrastructure diagram: a stack of layers, utilities at the base, people on top ───────── */
const LAYERS = ["people", "software", "equipment", "space", "utility"];
const LAYER_FILL: Record<string, string> = { people: "#0F172A", software: BRAND, equipment: "#3B82F6", space: "#93C5FD", utility: "#CBD5E1" };
const LAYER_TEXT: Record<string, string> = { people: "#fff", software: "#fff", equipment: "#fff", space: "#0F172A", utility: "#0F172A" };

type I = { kind: string; name: string; qty: string | null };
function Stack({ infra, w }: { infra: I[]; w: number }) {
  const chipH = 30, pad = 14, head = 22;
  const layers = LAYERS.map((k) => ({ k, items: infra.filter((x) => x.kind === k) })).filter((l) => l.items.length);
  let y = 4;
  const out: React.ReactNode[] = [];
  layers.forEach((l) => {
    let x = pad, row = 0;
    const chips = l.items.map((it) => {
      const text = it.name.length > 38 ? it.name.slice(0, 37) + "…" : it.name;
      const cw = Math.min(w - pad * 2, text.length * 6.6 + 24);
      if (x + cw > w - pad) { x = pad; row++; }
      const c = { text, x, row, cw };
      x += cw + 8;
      return c;
    });
    const rows = (chips.at(-1)?.row ?? 0) + 1;
    const h = head + rows * (chipH + 8) + pad - 4;
    out.push(
      <g key={l.k}>
        <rect x="0" y={y} width={w} height={h} rx="16" fill={LAYER_FILL[l.k]} opacity={l.k === "space" || l.k === "utility" ? 0.9 : 1} />
        <text x={pad} y={y + 17} fontSize="10.5" fontWeight="700" letterSpacing="1.2" fill={LAYER_TEXT[l.k]} opacity=".85">{INFRA_LABEL[l.k]!.toUpperCase()}</text>
        {chips.map((c, i) => (
          <g key={i}>
            <rect x={c.x} y={y + head + c.row * (chipH + 8)} width={c.cw} height={chipH} rx="9" fill="#fff" opacity=".95" />
            <text x={c.x + 12} y={y + head + c.row * (chipH + 8) + 19.5} fontSize="12" fontWeight="600" fill="#0F172A">{c.text}</text>
          </g>
        ))}
      </g>,
    );
    y += h + 8;
  });
  return <svg viewBox={`0 0 ${w} ${y}`} className="w-full" role="img" aria-label="Infrastructure layers">{out}</svg>;
}

export function InfraDiagram({ infra }: { infra: I[] }) {
  if (!infra.length) return null;
  return (
    <div>
      <div className="hidden sm:block"><Stack infra={infra} w={880} /></div>
      <div className="sm:hidden"><Stack infra={infra} w={340} /></div>
      <p className="mt-2 text-[12px] text-muted">Layers read from the ground up: power and utilities carry the space, the space holds the equipment, software runs the equipment and people run it all.</p>
    </div>
  );
}

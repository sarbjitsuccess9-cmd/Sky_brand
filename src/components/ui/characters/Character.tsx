import { useId } from "react";
import { cn } from "@/lib/utils";
import "./characters.css";

/**
 * SKYE & FRIENDS — original inline-SVG mascot family. One friendly cloud-bulb "bot" in four colourways (sky / sunny / mint / violet),
 * eight poses and six expressions. Colours come from the brand tokens (CSS variables in globals.css), so it works on light and dark panels;
 * motion (bobbing, waving, blinking, confetti) only plays when the visitor has not asked for reduced motion.
 *
 *   <Character pose="wave" size={120} />                       // decorative by default (aria-hidden) — put the words next to it
 *   <Character pose="shield" mood="calm" tone="mint" label="Skye holding a shield" />   // meaningful: role="img" + <title>
 *
 * Used as the guide in tours, the help drawer, the tutorial hub and empty states. Docs: docs/modules/tutorials.md
 */
export const CHARACTER_POSES = ["wave", "think", "point", "celebrate", "confused", "read", "rocket", "shield"] as const;
export type CharacterPose = (typeof CHARACTER_POSES)[number];
export const CHARACTER_MOODS = ["happy", "cheer", "wow", "wink", "calm", "worried"] as const;
export type CharacterMood = (typeof CHARACTER_MOODS)[number];
export const CHARACTER_TONES = ["sky", "sunny", "mint", "violet"] as const;
export type CharacterTone = (typeof CHARACTER_TONES)[number];

export const POSE_LABEL: Record<CharacterPose, string> = {
  wave: "Waving hello",
  think: "Thinking",
  point: "Pointing the way",
  celebrate: "Celebrating",
  confused: "Puzzled",
  read: "Reading a guide",
  rocket: "Blasting off",
  shield: "Holding a safety shield",
};
export const POSE_MOOD: Record<CharacterPose, CharacterMood> = { wave: "happy", think: "calm", point: "happy", celebrate: "cheer", confused: "worried", read: "calm", rocket: "wow", shield: "happy" };
export const TONE_NAME: Record<CharacterTone, string> = { sky: "Skye", sunny: "Sunny", mint: "Minty", violet: "Vee" };

export const isPose = (v: unknown): v is CharacterPose => typeof v === "string" && (CHARACTER_POSES as readonly string[]).includes(v);
export const isMood = (v: unknown): v is CharacterMood => typeof v === "string" && (CHARACTER_MOODS as readonly string[]).includes(v);

type Look = { dx: number; dy: number };

function Face({ mood, look }: { mood: CharacterMood; look: Look }) {
  const { dx, dy } = look;
  const eye = (cx: number, r = 7.5) => (
    <g className="sk-eye">
      <circle cx={cx + dx} cy={112 + dy} r={r} className="sk-ink" />
      <circle cx={cx + dx + 2.4} cy={112 + dy - 2.8} r={r * 0.3} className="sk-white" />
    </g>
  );
  const arcEye = (cx: number) => <path d={`M${cx - 8} 115 q8 -9 16 0`} className="sk-line" />;
  return (
    <g>
      <rect x="52" y="84" width="96" height="64" rx="30" className="sk-face" />
      <ellipse cx="67" cy="127" rx="9" ry="6" className="sk-cheek" />
      <ellipse cx="133" cy="127" rx="9" ry="6" className="sk-cheek" />
      {mood === "happy" && <>{eye(80)}{eye(120)}<path d="M88 130 Q100 142 112 130" className="sk-line" /></>}
      {mood === "cheer" && <>{arcEye(80)}{arcEye(120)}<path d="M84 126 Q100 152 116 126 Z" className="sk-ink" /><path d="M92 139 Q100 146 108 139 Q100 134 92 139 Z" className="sk-sale" /></>}
      {mood === "wow" && <>{eye(80, 9)}{eye(120, 9)}<ellipse cx="100" cy="135" rx="6" ry="8" className="sk-ink" /></>}
      {mood === "wink" && <>{eye(80)}<path d="M113 114 q7 -8 14 0" className="sk-line" /><path d="M88 129 Q102 143 114 128" className="sk-line" /></>}
      {mood === "calm" && <>{eye(80)}{eye(120)}<path d="M92 131 Q100 137 108 131" className="sk-line" /></>}
      {mood === "worried" && <>{eye(80)}{eye(120)}<path d="M69 99 L90 92" className="sk-line-thin" /><path d="M110 92 L131 99" className="sk-line-thin" /><path d="M90 138 Q95 130 100 134 Q105 138 110 131" className="sk-line-thin" /></>}
    </g>
  );
}

const Hand = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="8.5" className="sk-hand" />;
const Arm = ({ d, hand, className }: { d: string; hand: [number, number]; className?: string }) => (
  <g className={className}>
    <path d={d} className="sk-arm" />
    <Hand x={hand[0]} y={hand[1]} />
  </g>
);
const Sparkle = ({ x, y, s = 1, className = "sk-spark" }: { x: number; y: number; s?: number; className?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className={cn(className, "sk-twinkle")} d="M0 -9 Q1.4 -1.4 9 0 Q1.4 1.4 0 9 Q-1.4 1.4 -9 0 Q-1.4 -1.4 0 -9 Z" />
  </g>
);

type PoseParts = { behind?: React.ReactNode; front?: React.ReactNode; look?: Look; around?: React.ReactNode; bodyClass?: string; groupTransform?: string };

function poseParts(pose: CharacterPose): PoseParts {
  switch (pose) {
    case "wave":
      return {
        behind: (
          <>
            <Arm d="M38 126 Q22 142 28 160" hand={[28, 162]} />
            <Arm d="M162 122 Q186 106 184 76" hand={[184, 70]} className="sk-wave" />
            <path d="M196 62 q7 7 0 15" className="sk-spark-line" />
            <path d="M203 56 q12 12 0 27" className="sk-spark-line" opacity="0.6" />
          </>
        ),
        look: { dx: 0, dy: 0 },
      };
    case "think":
      return {
        behind: <Arm d="M38 126 Q22 142 28 160" hand={[28, 162]} />,
        front: <Arm d="M162 128 Q186 152 150 150" hand={[146, 148]} />,
        around: (
          <g>
            <circle cx="138" cy="60" r="4" className="sk-cloud" />
            <circle cx="148" cy="48" r="6" className="sk-cloud" />
            <circle cx="160" cy="34" r="12" className="sk-cloud" />
            <circle cx="175" cy="29" r="14" className="sk-cloud" />
            <circle cx="190" cy="35" r="11" className="sk-cloud" />
            <rect x="162" y="30" width="28" height="14" className="sk-face" stroke="none" />
            <circle cx="165" cy="37" r="2.6" className="sk-prop-a" />
            <circle cx="175" cy="37" r="2.6" className="sk-prop-a" />
            <circle cx="185" cy="37" r="2.6" className="sk-prop-a" />
          </g>
        ),
        look: { dx: 3, dy: -3 },
      };
    case "point":
      return {
        behind: <Arm d="M38 126 Q14 134 34 152" hand={[36, 152]} />,
        front: (
          <>
            <Arm d="M162 124 Q184 120 198 108" hand={[200, 106]} />
            <path d="M213 94 l9 -4 M215 106 l11 0 M211 118 l9 5" className="sk-spark-line" />
          </>
        ),
        look: { dx: 4, dy: 0 },
      };
    case "celebrate":
      return {
        behind: (
          <>
            <Arm d="M38 124 Q12 104 22 72" hand={[22, 66]} />
            <Arm d="M162 124 Q188 104 178 72" hand={[178, 66]} />
          </>
        ),
        around: (
          <g>
            <g transform="rotate(25 50 24)"><rect className="sk-conf sk-gold" x="46" y="22" width="9" height="5" rx="1.5" /></g>
            <g transform="rotate(-30 154 16)"><rect className="sk-conf sk-violet" x="150" y="14" width="9" height="5" rx="1.5" /></g>
            <circle className="sk-conf sk-glow" cx="12" cy="36" r="4" />
            <circle className="sk-conf sk-sale" cx="190" cy="40" r="4" />
            <g transform="rotate(50 124 10)"><rect className="sk-conf sk-ok" x="120" y="8" width="8" height="5" rx="1.5" /></g>
            <g transform="rotate(-20 72 8)"><rect className="sk-conf sk-sale" x="68" y="6" width="8" height="5" rx="1.5" /></g>
            <Sparkle x={8} y={104} s={0.9} />
            <Sparkle x={194} y={112} s={1.1} />
          </g>
        ),
        bodyClass: "sk-jump",
      };
    case "confused":
      return {
        behind: <Arm d="M162 128 Q182 144 176 162" hand={[176, 164]} />,
        front: <Arm d="M38 122 Q2 98 38 60" hand={[42, 58]} />,
        around: (
          <g>
            <path d="M164 38 C164 22 192 20 192 38 C192 50 178 50 178 62" className="sk-qmark" />
            <circle cx="178" cy="76" r="4.2" className="sk-spark" />
          </g>
        ),
        look: { dx: -2, dy: -2 },
      };
    case "read":
      return {
        behind: (
          <>
            <Arm d="M38 126 Q30 156 60 168" hand={[62, 168]} />
            <Arm d="M162 126 Q170 156 140 168" hand={[138, 168]} />
          </>
        ),
        front: (
          <g>
            <path d="M58 152 Q80 146 100 156 L100 194 Q80 184 58 190 Z" className="sk-page" />
            <path d="M142 152 Q120 146 100 156 L100 194 Q120 184 142 190 Z" className="sk-page" />
            <path d="M58 152 Q80 146 100 156 Q120 146 142 152" className="sk-line-thin" strokeWidth="3" />
            <path d="M68 164 Q80 160 92 166 M68 174 Q80 170 92 176 M108 166 Q120 160 132 164 M108 176 Q120 170 132 174" className="sk-page-line" fill="none" />
            <path d="M54 190 Q78 180 100 194 Q122 180 146 190" className="sk-spine" />
            <Hand x={62} y={168} />
            <Hand x={138} y={168} />
          </g>
        ),
        look: { dx: 0, dy: 4 },
      };
    case "rocket":
      return {
        groupTransform: "rotate(-9 100 120)",
        behind: (
          <>
            <g className="sk-flame">
              <path d="M78 176 Q100 232 122 176 Z" className="sk-flame-out" />
              <path d="M90 176 Q100 210 110 176 Z" className="sk-flame-in" />
            </g>
            <path d="M44 146 L22 178 L58 170 Z" className="sk-prop-c" />
            <path d="M156 146 L178 178 L142 170 Z" className="sk-prop-c" />
            <Arm d="M38 124 Q16 136 12 158" hand={[12, 160]} />
            <Arm d="M162 120 Q188 98 194 70" hand={[194, 64]} />
          </>
        ),
        around: (
          <g>
            <path d="M-6 84 h18 M-12 104 h14 M-4 124 h16" className="sk-spark-line" opacity="0.55" />
            <Sparkle x={206} y={110} s={0.9} />
            <Sparkle x={-4} y={40} s={0.8} className="sk-glow" />
            <Sparkle x={178} y={22} s={0.7} />
          </g>
        ),
        look: { dx: 0, dy: -1 },
      };
    case "shield":
      return {
        behind: <Arm d="M38 126 Q22 142 28 160" hand={[28, 162]} />,
        front: (
          <g>
            <Arm d="M162 126 Q172 142 154 150" hand={[150, 150]} />
            <path d="M148 104 L180 115 V143 C180 163 166 174 148 182 C130 174 116 163 116 143 V115 Z" className="sk-ok" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
            <path d="M132 143 l12 12 l22 -26" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
            <Hand x={149} y={150} />
          </g>
        ),
        look: { dx: -2, dy: 0 },
      };
  }
}

/** The mascot. `size` is the rendered height in px (width follows). */
export function Character({
  pose = "wave", mood, tone = "sky", size = 120, label, decorative, animate = true, className,
}: {
  pose?: CharacterPose; mood?: CharacterMood; tone?: CharacterTone; size?: number;
  /** Accessible name. Leave empty on purely decorative uses (the default) — the words beside the character say it all. */
  label?: string; decorative?: boolean; animate?: boolean; className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const p = poseParts(pose);
  const m = mood ?? POSE_MOOD[pose];
  const hide = decorative ?? !label;
  const name = label || `${TONE_NAME[tone]}, ${POSE_LABEL[pose].toLowerCase()}`;
  const gid = `sk-g-${uid}`;
  return (
    <svg
      viewBox="-14 -6 228 224"
      width={(size * 228) / 224}
      height={size}
      className={cn("sk", `sk-tone-${tone}`, animate && "sk-anim", className)}
      role={hide ? undefined : "img"}
      aria-hidden={hide ? true : undefined}
      aria-labelledby={hide ? undefined : `${gid}-t`}
      focusable="false"
    >
      {!hide && <title id={`${gid}-t`}>{name}</title>}
      <defs>
        <linearGradient id={gid} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" className="sk-stop-a" />
          <stop offset="0.55" className="sk-stop-b" />
          <stop offset="1" className="sk-stop-c" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="190" rx="54" ry="7" className="sk-shadow" />
      <g transform={p.groupTransform}>
        <g className={p.bodyClass ?? "sk-bob"}>
          {p.behind}
          <ellipse cx="76" cy="176" rx="15" ry="8" className="sk-feet" />
          <ellipse cx="124" cy="176" rx="15" ry="8" className="sk-feet" />
          <path d="M100 56 L100 36" className="sk-antenna" />
          <g className="sk-twinkle"><circle cx="100" cy="29" r="8" className="sk-bulb" /></g>
          <path d="M100 52 C150 52 170 82 170 118 C170 158 142 174 100 174 C58 174 30 158 30 118 C30 82 50 52 100 52 Z" style={{ fill: `url(#${gid})` }} />
          <ellipse cx="62" cy="80" rx="17" ry="8" transform="rotate(-32 62 80)" className="sk-gloss" />
          <Face mood={m} look={p.look ?? { dx: 0, dy: 0 }} />
          {p.front}
        </g>
        {p.around}
      </g>
    </svg>
  );
}

/** A character with a speech bubble — drawer, tour cards, hub, empty states. */
export function CharacterSays({
  pose, mood, tone, size = 84, children, className, flip,
}: { pose?: CharacterPose; mood?: CharacterMood; tone?: CharacterTone; size?: number; children: React.ReactNode; className?: string; flip?: boolean }) {
  return (
    <div className={cn("flex items-end gap-3", flip && "flex-row-reverse", className)}>
      <Character pose={pose} mood={mood} tone={tone} size={size} className="shrink-0" />
      <div className="relative min-w-0 flex-1 rounded-2xl border border-line bg-white px-4 py-3 text-[14px] leading-relaxed text-ink shadow-card">
        <span aria-hidden className={cn("absolute bottom-4 size-3 rotate-45 border-line bg-white", flip ? "-right-1.5 border-r border-t" : "-left-1.5 border-b border-l")} />
        {children}
      </div>
    </div>
  );
}

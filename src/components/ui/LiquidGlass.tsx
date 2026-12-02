"use client";

import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/* Liquid glass controls. Styles: ./liquid-glass.css (imported from globals.css).
   <LiquidToggle checked onChange={setOn} label="Dark mode" />
   <LiquidSlider value={v} onChange={setV} label="Volume" start={<VolumeX/>} end={<Volume2/>} />
   Colour: set --lq-checked / --lq-unchecked / --lq-surface on it or any parent, e.g. className="[--lq-checked:var(--color-glow)]". */

const cleanId = (id: string) => `lq${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;

/** Per-instance SVG filter: blur + alpha threshold = melted, blobby edges. */
function Goo({ id, deviation = 2, alpha = 16 }: { id: string; deviation?: number; alpha?: number }) {
  return (
    <svg className="lq-svg" aria-hidden focusable="false">
      <defs>
        <filter id={id}>
          <feGaussianBlur in="SourceGraphic" stdDeviation={deviation} result="b" />
          <feColorMatrix in="b" type="matrix" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${alpha} -10`} result="g" />
          <feComposite in="SourceGraphic" in2="g" operator="atop" />
        </filter>
      </defs>
    </svg>
  );
}

function Knob({ goo }: { goo: string }) {
  return (
    <span className="lq-knob" aria-hidden>
      <span className="lq-lens">
        <span className="lq-liquid" style={{ filter: `url(#${goo})` }} />
      </span>
      <span className="lq-rim" />
      <span className="lq-cover" />
    </span>
  );
}

/** Tracks press state + horizontal drag speed (squashes the lens like a droplet). */
function usePress() {
  const [active, setActive] = useState(false);
  const ref = useRef<HTMLElement | null>(null);
  const start = (el: HTMLElement) => {
    ref.current = el;
    setActive(true);
    const move = (e: PointerEvent) => el.style.setProperty("--lq-delta", String(Math.min(Math.abs(e.movementX), 5)));
    const end = () => {
      el.style.setProperty("--lq-delta", "0");
      setActive(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  return { active, start };
}

type ToggleProps = {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  name?: string;
};

export function LiquidToggle({ checked, onChange, label, className, style, disabled, name }: ToggleProps) {
  const goo = cleanId(useId());
  const { active, start } = usePress();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      data-active={active}
      onPointerDown={(e) => start(e.currentTarget)}
      onClick={() => onChange(!checked)}
      className={cn("lq lq-toggle disabled:cursor-not-allowed disabled:opacity-50", className)}
      style={{ ...style, ["--lq-complete" as string]: checked ? 100 : 0 }}
    >
      <Goo id={goo} />
      <span className="lq-track" aria-hidden />
      <Knob goo={goo} />
      {name && <input type="hidden" name={name} value={checked ? "1" : "0"} />}
    </button>
  );
}

type SliderProps = {
  value: number;
  onChange: (v: number) => void;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  start?: React.ReactNode;
  end?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  name?: string;
};

export function LiquidSlider({ value, onChange, label, min = 0, max = 100, step = 1, start, end, className, style, name }: SliderProps) {
  const goo = cleanId(useId());
  const { active, start: press } = usePress();
  const [bounce, setBounce] = useState<null | "min" | "max">(null);
  const pct = max === min ? 0 : ((value - min) / (max - min)) * 100;

  const set = (v: number) => {
    if ((v === max || v === min) && v !== value) {
      setBounce(v === max ? "max" : "min");
      setTimeout(() => setBounce(null), 340);
    }
    onChange(v);
  };

  return (
    <div className={cn("flex items-center gap-3", className)} style={style}>
      {start && <span className="shrink-0 opacity-60" aria-hidden>{start}</span>}
      <div
        className="lq lq-slider"
        data-active={active}
        data-bounce={bounce ?? undefined}
        style={{ ["--lq-complete" as string]: pct }}
        onPointerDown={(e) => press(e.currentTarget)}
      >
        <Goo id={goo} deviation={3} alpha={14} />
        <span className="lq-bar" aria-hidden />
        <Knob goo={goo} />
        <input
          type="range"
          aria-label={label}
          name={name}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => set(Number(e.target.value))}
        />
      </div>
      {end && <span className="shrink-0 opacity-60" aria-hidden>{end}</span>}
    </div>
  );
}

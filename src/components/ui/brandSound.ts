"use client";

// Sky Brand "new ID created" chime, synthesised with the Web Audio API. Original sound (a short rising sparkle over a soft
// pad), no audio files and nothing sampled. The mute choice is remembered in localStorage.

const KEY = "sky:chime-muted";
let ctx: AudioContext | null = null;

export function isChimeMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function setChimeMuted(muted: boolean) {
  try {
    localStorage.setItem(KEY, muted ? "1" : "0");
  } catch {}
}

/** Call inside a click/submit handler: browsers only let audio start after a user gesture. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {}
}

/** Plays the chime (about 1.9 s). Returns false when muted or when the browser still blocks audio. */
export async function playChime(): Promise<boolean> {
  if (isChimeMuted()) return false;
  try {
    unlockAudio();
    if (!ctx) return false;
    if (ctx.state === "suspended") await ctx.resume();
    if (ctx.state !== "running") return false;
    const c = ctx;
    const t0 = c.currentTime + 0.05;

    const master = c.createGain();
    master.gain.value = 0.55;
    const tone = c.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 5200;
    // a soft echo for space
    const echo = c.createDelay(0.5);
    echo.delayTime.value = 0.21;
    const fb = c.createGain();
    fb.gain.value = 0.28;
    const wet = c.createGain();
    wet.gain.value = 0.35;
    master.connect(tone);
    tone.connect(c.destination);
    tone.connect(echo);
    echo.connect(fb);
    fb.connect(echo);
    echo.connect(wet);
    wet.connect(c.destination);

    const note = (freq: number, at: number, dur: number, peak: number, type: OscillatorType = "sine") => {
      const o = c.createOscillator();
      const o2 = c.createOscillator(); // slightly detuned partner = gentle shimmer
      const g = c.createGain();
      o.type = type;
      o2.type = "triangle";
      o.frequency.value = freq;
      o2.frequency.value = freq * 2.003;
      const g2 = c.createGain();
      g2.gain.value = 0.18;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(peak, t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g);
      o2.connect(g2);
      g2.connect(g);
      g.connect(master);
      o.start(t0 + at);
      o2.start(t0 + at);
      o.stop(t0 + at + dur + 0.05);
      o2.stop(t0 + at + dur + 0.05);
    };

    // pad: open fifth + octave that swells under the sparkle
    [261.63, 392, 523.25].forEach((f, i) => note(f, 0.05 + i * 0.02, 1.7, 0.09));
    // sparkle: rising pentatonic run, the last note rings
    [523.25, 659.25, 783.99, 1174.66, 1567.98].forEach((f, i) => note(f, 0.22 + i * 0.13, i === 4 ? 1.2 : 0.55, 0.2 - i * 0.012));
    return true;
  } catch {
    return false;
  }
}

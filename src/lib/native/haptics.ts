import { plugin } from "./platform";

// Haptic feedback. Native: @capacitor/haptics. Web: navigator.vibrate on Android browsers, otherwise nothing.
type Haptics = { impact(o: { style: string }): Promise<void>; notification(o: { type: string }): Promise<void>; selectionChanged(): Promise<void> };

const buzz = (ms: number | number[]) => {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
  } catch {}
};

export const haptics = {
  /** Light tap — buttons, tab switches. */
  tap() {
    const h = plugin<Haptics>("Haptics");
    if (h) return void h.impact({ style: "LIGHT" }).catch(() => {});
    buzz(8);
  },
  /** Medium thud — add to cart, toggles. */
  impact() {
    const h = plugin<Haptics>("Haptics");
    if (h) return void h.impact({ style: "MEDIUM" }).catch(() => {});
    buzz(15);
  },
  selection() {
    const h = plugin<Haptics>("Haptics");
    if (h) return void h.selectionChanged().catch(() => {});
    buzz(5);
  },
  success() {
    const h = plugin<Haptics>("Haptics");
    if (h) return void h.notification({ type: "SUCCESS" }).catch(() => {});
    buzz([10, 40, 10]);
  },
  warning() {
    const h = plugin<Haptics>("Haptics");
    if (h) return void h.notification({ type: "WARNING" }).catch(() => {});
    buzz([20, 30, 20]);
  },
  error() {
    const h = plugin<Haptics>("Haptics");
    if (h) return void h.notification({ type: "ERROR" }).catch(() => {});
    buzz([30, 40, 30, 40, 30]);
  },
};

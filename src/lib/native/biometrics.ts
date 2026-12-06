import { plugin } from "./platform";

// PLACEHOLDER for "unlock with fingerprint / Face ID". Nothing calls this yet.
// To enable: `npm i capacitor-native-biometric && npx cap sync`, add NSFaceIDUsageDescription to ios/App/App/Info.plist
// (see docs/MOBILE.md), then call biometricUnlock() before showing sensitive screens (Engine billing, payouts, wallet).
// The check is a convenience lock only — real authorisation stays on the server session.
type Bio = { isAvailable(): Promise<{ isAvailable: boolean }>; verifyIdentity(o: { reason?: string; title?: string }): Promise<void> };

export async function biometricsAvailable(): Promise<boolean> {
  try {
    return Boolean((await plugin<Bio>("NativeBiometric")?.isAvailable())?.isAvailable);
  } catch {
    return false;
  }
}

/** Resolves true when the user passed the prompt; false on cancel / not available. */
export async function biometricUnlock(reason = "Unlock Sky Brand"): Promise<boolean> {
  const p = plugin<Bio>("NativeBiometric");
  if (!p) return false;
  try {
    await p.verifyIdentity({ reason, title: "Sky Brand" });
    return true;
  } catch {
    return false;
  }
}

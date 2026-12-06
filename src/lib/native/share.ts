import { plugin } from "./platform";

export type ShareInput = { title?: string; text?: string; url?: string };
export type ShareResult = "shared" | "copied" | "cancelled" | "unsupported";

/** Native share sheet → Web Share API → copy the link. Never throws. */
export async function share(input: ShareInput): Promise<ShareResult> {
  const url = input.url ? new URL(input.url, location.href).toString() : undefined;
  try {
    const p = plugin<{ share(o: object): Promise<unknown> }>("Share");
    if (p) {
      await p.share({ title: input.title, text: input.text, url, dialogTitle: input.title });
      return "shared";
    }
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ title: input.title, text: input.text, url });
      return "shared";
    }
    const clip = [input.text, url].filter(Boolean).join(" ");
    if (clip && navigator.clipboard) {
      await navigator.clipboard.writeText(clip);
      return "copied";
    }
  } catch (e) {
    if ((e as Error)?.name === "AbortError" || /cancel/i.test(String((e as Error)?.message))) return "cancelled";
  }
  return "unsupported";
}

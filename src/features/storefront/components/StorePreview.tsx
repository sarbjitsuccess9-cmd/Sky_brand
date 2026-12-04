"use client";

import { useEffect, useMemo, useState } from "react";
import { themeFor } from "../theme";
import { parseTokens, type ThemeTokens } from "../tokens";
import type { StorefrontSettings } from "../types";
import type { Store } from "../queries";
import { StoreFrame } from "./StoreFrame";
import { StoreSections, type StoreData } from "./StoreSections";

export type PreviewMessage = { type: "sky-preview"; settings: StorefrontSettings; tokens: ThemeTokens; heroOverride?: string | null };

/**
 * Live preview for Engine → Storefront (loaded in an iframe so phone/desktop breakpoints are real).
 * The editor posts { settings, tokens } on every change; we rebuild the theme and re-render the same
 * StoreFrame + StoreSections the public store uses — nothing is saved until the owner presses Save.
 */
export function StorePreview({ store, data, configs }: { store: Store; data: Omit<StoreData, "store" | "isOwner">; configs: Record<string, string | null> }) {
  const [settings, setSettings] = useState<StorefrontSettings>(store.settings);
  const [tokens, setTokens] = useState<ThemeTokens>(store.tokens);
  const [hero, setHero] = useState<string | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const m = e.data as PreviewMessage;
      if (m?.type !== "sky-preview") return;
      setSettings(m.settings);
      setTokens(parseTokens(m.tokens));
      setHero(m.heroOverride ?? null);
    };
    window.addEventListener("message", onMessage);
    window.parent?.postMessage({ type: "sky-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const live: Store = useMemo(() => {
    const slug = configs[settings.template] !== undefined ? settings.template : store.settings.template;
    const s = { ...settings, template: slug, heroImage: hero ?? settings.heroImage };
    return { ...store, settings: s, tokens, theme: themeFor(slug, configs[slug], s.accent, tokens) };
  }, [store, settings, tokens, hero, configs]);

  return (
    // Links don't navigate inside the preview.
    <div onClickCapture={(e) => (e.target as Element).closest("a") && e.preventDefault()}>
      <StoreFrame store={live} isOwner={false} templates={[]}>
        <StoreSections d={{ ...data, store: live, isOwner: false }} />
      </StoreFrame>
    </div>
  );
}

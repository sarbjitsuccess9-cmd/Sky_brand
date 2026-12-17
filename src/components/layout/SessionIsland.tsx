"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { inboxPath } from "@/features/notifications/types";
import type { Role } from "@/lib/session";

// Public pages are generated once and shared by every visitor (ISR), so nothing in them may depend on who is looking.
// The header therefore starts as the signed-out view and this island swaps in the member view in the browser:
//   1. `sky_u` cookie (readable flag set at sign-in, cleared at sign-out) says whether anyone is signed in;
//   2. the last answer is remembered in localStorage so the header is right on the very first paint after hydration;
//   3. /api/me (no-store, per cookie) confirms it. Anything the server does not confirm is dropped.
export type Me = { role: Role; name: string; email: string };

const Ctx = createContext<Me | null>(null);
export const useMe = () => useContext(Ctx);

const KEY = "sky_me_v1";
const flag = () => {
  try {
    return /(?:^|;\s*)sky_u=([^;]+)/.exec(document.cookie)?.[1] ?? null;
  } catch {
    return null;
  }
};
const remembered = (tag: string): Me | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { tag: string; me: Me } | null;
    return v && v.tag === tag ? v.me : null;
  } catch {
    return null;
  }
};
const remember = (tag: string | null, me: Me | null) => {
  try {
    if (tag && me) localStorage.setItem(KEY, JSON.stringify({ tag, me }));
    else localStorage.removeItem(KEY);
  } catch {
    /* private window */
  }
};

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const first = useRef(true);
  useEffect(() => {
    const tag = flag();
    const confirm = first.current; // once per full page load; client-side navigations trust the remembered answer
    first.current = false;
    if (!tag) {
      setMe(null);
      remember(null, null);
      return;
    }
    const cached = remembered(tag);
    if (cached) setMe(cached);
    if (cached && !confirm) return;
    let live = true;
    fetch("/api/me", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { session: Me | null } | null) => {
        if (!live || !j) return;
        setMe(j.session);
        remember(flag(), j.session);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [path]);
  return <Ctx.Provider value={me}>{children}</Ctx.Provider>;
}

/** The notification bell for the signed-in member (renders nothing for visitors). */
export function HeaderBell({ className }: { className?: string }) {
  const me = useMe();
  if (!me) return null;
  return <NotificationBell inboxHref={inboxPath(me.role)} tone="light" className={className} />;
}

"use client";

import { useEffect, useState } from "react";
import { useMe } from "@/components/layout/SessionIsland";

/**
 * A spot in a cached, shared page whose content differs for a signed-in member (your own review box, your MLM commission…).
 * `children` is what the server rendered for everybody (the visitor view). When the browser knows somebody is signed in, `load`
 * (a server action that renders the member view for THAT cookie) is called and its result replaces the visitor view.
 * Visitors never call anything; nothing private is ever in the cached HTML.
 */
export function MemberSwap({ load, roles, children }: { load: () => Promise<React.ReactNode>; roles?: string[]; children: React.ReactNode }) {
  const me = useMe();
  const key = me && (!roles || roles.includes(me.role)) ? `${me.role}:${me.email}` : null;
  const [mine, setMine] = useState<{ key: string; node: React.ReactNode } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    load()
      .then((node) => live && setMine({ key, node }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <>{key && mine?.key === key ? mine.node : children}</>;
}

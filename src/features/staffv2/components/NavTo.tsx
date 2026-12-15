"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Server actions that open a conversation answer with its address in `message`; ActionForm shows it as a toast, so watch the toast text and follow it. */
export function NavTo() {
  const router = useRouter();
  useEffect(() => {
    const obs = new MutationObserver(() => {
      const el = [...document.querySelectorAll("[role=status],[role=alert],li,div")].find((n) => n.children.length === 0 && /^\/admin\/team-chat\?c=\d+$/.test(n.textContent?.trim() ?? ""));
      if (el) { const href = el.textContent!.trim(); el.remove(); router.push(href); }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, [router]);
  return null;
}

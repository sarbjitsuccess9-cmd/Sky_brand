"use server";

import { ReviewList } from "./components/ReviewList";
import { MlmNote } from "@/features/catalog/components/PdpSections";
import { getProduct } from "@/features/catalog/queries";
import { getSession } from "@/lib/session";
import type { TargetRef } from "./types";

// Member views of pieces of cached, shared pages (called by components/MemberSwap.tsx after the page has loaded). They read the
// caller's own session cookie, so each answer is private to that caller and is never stored in the shared page cache.
export async function reviewsForMe(target: TargetRef, path: string, title: string) {
  return <ReviewList target={target} path={path} title={title} />;
}

export async function mlmNoteForMe(productId: number) {
  const s = await getSession();
  if (s?.role !== "network") return <MlmNote commission={null} kind={null} />;
  const p = await getProduct(Number(productId));
  return <MlmNote commission={p?.mlm_commission != null ? Number(p.mlm_commission) : null} kind={null} />;
}

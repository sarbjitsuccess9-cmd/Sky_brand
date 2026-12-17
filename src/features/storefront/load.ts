import "server-only";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getStoreBySlug, listTemplates, type Store } from "./queries";
import { samplesVisible } from "@/features/business/samples";
import type { TemplateLite } from "./components/StoreClient";

/** Loads a store for a public page. 404 when it doesn't exist or is hidden — unless the owner is looking. */
export async function loadStore(slug: string): Promise<{ store: Store; isOwner: boolean; templates: TemplateLite[] }> {
  const [store, session] = await Promise.all([getStoreBySlug(slug), getSession()]);
  if (!store) notFound();
  const isOwner = session?.role === "entrepreneur" && session.uid === store.ownerId;
  if (store.isSample) {
    if (!(await samplesVisible())) notFound(); // admin switched the sample brands off
  } else if ((!store.isPublished || !store.isActive) && !isOwner) notFound();
  const templates = isOwner
    ? (await listTemplates()).map((t) => ({ slug: t.slug, name: t.name, description: t.description, preview_image: t.preview_image, category: t.category, is_premium: t.is_premium }))
    : [];
  return { store, isOwner, templates };
}

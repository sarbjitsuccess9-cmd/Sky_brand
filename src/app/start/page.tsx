import { getSession } from "@/lib/session";
import { listBusinessModules, listCategories } from "@/features/catalog/queries";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { Wizard } from "@/features/onboarding/components/Wizard";

// /start — the Business Engine wizard. ?type=<business_modules.module_key> preselects a type, ?resume=1 after Google sign-in.
export default async function StartPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [modules, categories, session] = await Promise.all([listBusinessModules(), listCategories(), getSession()]);
  const me = session?.role === "entrepreneur" ? await getEntrepreneur(session.uid) : null;
  const pre = sp.type ? modules.find((m) => m.module_key === sp.type) : undefined;

  return (
    <Wizard
      modules={modules.map((m) => ({ id: m.id, key: m.module_key, name: m.name, description: m.description, category: m.category, featured: m.is_featured === 1 }))}
      categories={categories.map((c) => ({ id: c.id, name: c.name, image: c.image }))}
      signedIn={me ? { name: me.name, email: me.email } : null}
      initialType={pre ? { key: pre.module_key, id: pre.id, name: pre.name, category: pre.category } : null}
      resume={sp.resume === "1"}
    />
  );
}

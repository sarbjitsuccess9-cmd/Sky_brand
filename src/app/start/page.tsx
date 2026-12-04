import { getSession } from "@/lib/session";
import { listBusinessModules, listCategories } from "@/features/catalog/queries";
import { listBusinessTypes, listSectors } from "@/features/business/queries";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { isProgramRole } from "@/features/programs/programs";
import { Wizard } from "@/features/onboarding/components/Wizard";
import type { ModuleLite } from "@/features/onboarding/components/StepsA";

// /start — the Business Engine wizard.
// ?type=<sky_business_types.slug | business_modules.module_key> preselects a type, ?resume=1 after Google sign-in.
export default async function StartPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [types, sectors, legacy, categories, session] = await Promise.all([listBusinessTypes(), listSectors(), listBusinessModules(), listCategories(), getSession()]);
  const me = session?.role === "entrepreneur" ? await getEntrepreneur(session.uid) : null;
  // Signed in with another program (seller, network, franchise, shopper)? Tell them before they fill the wizard.
  const existingProgram = session && isProgramRole(session.role) && session.role !== "entrepreneur" ? session.role : null;
  const sectorName = new Map(sectors.map((s) => [s.slug, s.name]));

  // The directory (sky_business_types) when it's installed; the PHP business_modules list otherwise.
  const modules: ModuleLite[] = types.length
    ? types.map((t) => ({
        id: t.id,
        key: t.slug,
        name: t.name,
        description: t.tagline,
        category: t.sector,
        categoryLabel: sectorName.get(t.sector) ?? t.sector_name,
        featured: t.is_featured === 1,
        image: t.image,
        mode: t.mode,
        keywords: t.keywords,
      }))
    : legacy.map((m) => ({ id: m.id, key: m.module_key, name: m.name, description: m.description, category: m.category, featured: m.is_featured === 1 }));

  const pre = sp.type ? (modules.find((m) => m.key === sp.type) ?? legacy.map((m) => ({ id: m.id, key: m.module_key, name: m.name, category: m.category })).find((m) => m.key === sp.type)) : undefined;

  return (
    <Wizard
      modules={modules}
      categories={categories.map((c) => ({ id: c.id, name: c.name, image: c.image }))}
      signedIn={me ? { name: me.name, email: me.email } : null}
      initialType={pre ? { key: pre.key, id: pre.id, name: pre.name, category: pre.category } : null}
      resume={sp.resume === "1"}
      existingProgram={existingProgram}
    />
  );
}

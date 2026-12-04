import { logoutAction } from "@/features/auth/actions";
import { LogOut } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { savedCountryCode, savedPlatforms, parsePreference, setupDone } from "../complete";
import { loadSetupRows, suggestTypeSlugs, typeChoices } from "../queries";
import { SetupFlow } from "./SetupFlow";

/** The mandatory setup stepper in its own bare page (no Engine navigation until it's done). */
export async function SetupScreen() {
  const { me } = await getEngine();
  const rows = await loadSetupRows(me.id);
  const pref = parsePreference(rows.business_preference);
  const idea = rows.business_subcategory || pref.idea || "";
  const [types, suggestions] = await Promise.all([typeChoices(), suggestTypeSlugs(idea)]);
  return (
    <div className="min-h-dvh bg-white">
      <header className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-8">
        <span className="font-display text-[17px] font-bold tracking-tight">Sky Brand <span className="font-serif font-normal italic text-brand">Business Engine</span></span>
        <form action={logoutAction}>
          <button className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-muted hover:bg-mist hover:text-ink"><LogOut className="size-4" /> Sign out</button>
        </form>
      </header>
      <SetupFlow
        types={types.map(({ keywords: _k, ...t }) => t)}
        init={{
          firstName: me.name.split(" ")[0] ?? "",
          done: setupDone(rows),
          idea,
          typeKey: pref.businessType ?? pref.typeKey ?? (rows.business_category === "custom_idea" ? "custom_idea" : ""),
          brand: rows.business_name ?? "",
          logo: rows.profile_image,
          country: savedCountryCode(rows),
          state: rows.business_state ?? "",
          city: rows.business_city ?? "",
          platforms: savedPlatforms(rows),
          phone: rows.mobile ?? "",
          suggestions,
        }}
      />
    </div>
  );
}

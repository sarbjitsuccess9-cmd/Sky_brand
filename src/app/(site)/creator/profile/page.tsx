import { requireRole } from "@/lib/session";
import { CREATOR_ROLES } from "@/features/influencers/config";
import { myCreator } from "@/features/influencers/queries";
import { ProfileForm, RatesForm } from "@/features/influencers/components/CreatorForms";

export default async function CreatorProfilePage() {
  const s = await requireRole(CREATOR_ROLES, "/creator");
  const c = (await myCreator(s.role, s.uid))!;
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-7"><h2 className="mb-4 font-display text-[19px] font-bold">Rate card</h2><RatesForm c={c} /></section>
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-7"><h2 className="mb-4 font-display text-[19px] font-bold">Profile</h2><ProfileForm c={c} /></section>
    </div>
  );
}

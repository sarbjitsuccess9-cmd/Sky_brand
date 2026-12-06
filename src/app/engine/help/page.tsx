import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { ContactHubServer } from "@/features/support/components/ContactHubServer";

export const metadata = { title: "Talk to us" };

// Every way to reach Sky Brand, straight from the contact registry (Admin → Support → Contact options).
export default async function EngineHelpPage() {
  await getEngine();
  return (
    <>
      <PageHeader eyebrow="Account · Help" title="Talk to us" description="Chat, call-backs, a CA for your documents, a personal meeting with a motivator — pick what you need and the right person picks it up." />
      <ContactHubServer />
    </>
  );
}

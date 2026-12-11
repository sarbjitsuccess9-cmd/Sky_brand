import { headers } from "next/headers";
import { Store } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { listTemplates } from "@/features/engine/storefront/queries";
import { getStoreTokens, listFonts } from "@/features/storefront/queries";
import { StorefrontEditor } from "@/features/engine/storefront/StorefrontEditor";
import { createStorefrontAction } from "@/features/engine/storefront/actions";
import { parseSettings } from "@/features/storefront/types";
import { StorefrontSeoEditor } from "@/features/seo/components/StorefrontSeoEditor";
import { EmptyState } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";

export const metadata = { title: "Storefront" };

export default async function StorefrontPage() {
  const { me, site } = await getEngine();
  if (!site) {
    return (
      <>
        <PageHeader eyebrow="Build · Storefront" title="Your storefront" />
        <EmptyState
          icon={<Store className="size-5" />}
          title="Open your storefront"
          body="We'll create a beautiful store with your brand name and products. You can change the design any time."
          action={
            <form action={createStorefrontAction}>
              <Button type="submit" arrow>Create my storefront</Button>
            </form>
          }
        />
      </>
    );
  }
  const templates = await listTemplates();
  const [initialTokens, fonts] = await Promise.all([getStoreTokens(site.id), listFonts()]);
  const settings = parseSettings(site.settings, { headline: me.business_name ?? "", template: templates.find((t) => t.id === site.template_id)?.slug });
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
  return (
    <>
      <PageHeader eyebrow="Build · Storefront" title="Design your storefront" description="This is your Stage — the shop your customers see. Change the look, the words and the order of sections without touching code." />
      <StorefrontEditor
        initial={settings}
        initialTokens={initialTokens}
        templates={templates}
        fonts={fonts}
        subdomain={site.subdomain}
        title={site.title || me.business_name || "My store"}
        published={site.is_published === 1}
        origin={origin}
      />
      <div className="mt-8">
        <StorefrontSeoEditor ownerId={me.id} websiteId={site.id} />
      </div>
    </>
  );
}

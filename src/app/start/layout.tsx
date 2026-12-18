import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";

export const metadata = buildMetadata({
  title: "Start your business",
  description: "Turn your idea into a business in five steps: pick a business type, set up your brand, documents and storefront, and get ready for your first orders.",
  path: "/start",
  kicker: "Business Engine",
});

// Full-screen wizard: no site header/footer, app-like on phones.
export default function StartLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-mist">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Start your business", path: "/start" }])} />
      <h1 className="sr-only">Start your business on Sky Brand</h1>
      {children}
    </div>
  );
}

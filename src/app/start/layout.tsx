import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Start your business",
  description: "Turn your idea into a business in five steps — brand, documents, storefront and first orders. Up to 2 months free.",
};

// Full-screen wizard: no site header/footer, app-like on phones.
export default function StartLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-mist">{children}</div>;
}

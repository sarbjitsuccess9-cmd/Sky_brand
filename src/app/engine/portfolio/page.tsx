import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel } from "@/features/engine/shared/ui";
import { portfolioOf } from "@/features/portfolio/server";
import { emptyPortfolio } from "@/features/portfolio/types";
import { PortfolioEditor } from "@/features/portfolio/components/PortfolioEditor";

export const metadata = { title: "Portfolio & resume" };

export default async function PortfolioPage() {
  const { me } = await getEngine();
  const row = await portfolioOf(me.id);
  const initial = row?.data ?? { ...emptyPortfolio(), name: me.name ?? "", email: me.email ?? "" };
  return (
    <>
      <PageHeader eyebrow="Build" title="Portfolio & resume" description="One page that shows your work, plus a clean resume anyone can print or save as a PDF. Both have their own link you can share." />
      <Panel><PortfolioEditor initial={initial} kind={row?.kind ?? "person"} published={row?.is_published === 1} slug={row?.slug ?? null} /></Panel>
    </>
  );
}

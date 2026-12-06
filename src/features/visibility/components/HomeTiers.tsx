import { SectionHeading } from "@/components/ui/Bits";
import { getTieredListing } from "../listing";
import { KindTabs } from "./KindTabs";
import { SectionsView } from "./TieredSections";

/** Home page block: highlighted → most viewed & used → top sellers → new sellers, for products, services and courses. */
export async function HomeTiers() {
  const [products, services, courses] = await Promise.all([getTieredListing({ kind: "product" }), getTieredListing({ kind: "service" }), getTieredListing({ kind: "course" })]);
  return (
    <section className="wrap">
      <SectionHeading eyebrow="Seen first, for a reason" title="Featured, popular &" accent="rising" description="Highlighted picks first, then what people view and use most, the top sellers and the newest brands." />
      <KindTabs
        panels={[
          { value: "product", label: "Products", node: <SectionsView sections={products} /> },
          { value: "service", label: "Services", node: <SectionsView sections={services} /> },
          { value: "course", label: "Courses", node: <SectionsView sections={courses} /> },
        ]}
      />
    </section>
  );
}

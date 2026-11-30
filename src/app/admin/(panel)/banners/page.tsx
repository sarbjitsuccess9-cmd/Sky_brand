import Link from "next/link";
import { listAllBanners } from "@/features/admin/queries";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { AddPanel, BannerDelete, BannerForm } from "@/features/admin/components/ContentForms";
import { Badge } from "@/components/ui/Bits";

export const metadata = { title: "Banners" };

const ZONES = [
  { key: "hero", title: "Hero slider", note: "Big rotating slides at the top of the home page." },
  { key: "spotlight", title: "Spotlight cards", note: "B2B, private label and partner promos." },
  { key: "advert", title: "Advert banners", note: "Education, network and affiliate banners lower on the page." },
] as const;

export default async function BannersPage() {
  const banners = await listAllBanners();
  return (
    <div>
      <PageHeader
        title="Home banners"
        description="What shoppers see first. Lower order numbers show first; hidden banners stay saved."
        actions={
          <Link href="/" target="_blank" className="inline-flex h-10 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">
            Preview home
          </Link>
        }
      />
      <AddPanel title="Add a banner">
        <BannerForm />
      </AddPanel>
      <div className="space-y-6">
        {ZONES.map((z) => {
          const list = banners.filter((b) => b.zone === z.key);
          return (
            <section key={z.key}>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="font-display text-lg font-bold">{z.title}</h2>
                <span className="text-[13px] text-muted">
                  {list.filter((b) => b.status === 1).length} live · {z.note}
                </span>
              </div>
              <div className="grid gap-3 2xl:grid-cols-2">
                {list.map((b) => (
                  <article key={b.id} className={`rounded-2xl border bg-white p-4 ${b.status ? "border-line" : "border-dashed border-line opacity-70"}`}>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-[11px] text-faint">#{b.id}</span>
                        <p className="truncate text-[13px] font-semibold">{b.title}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {b.status ? <Badge tone="ok">Live</Badge> : <Badge tone="muted">Hidden</Badge>}
                        <BannerDelete id={b.id} />
                      </div>
                    </div>
                    <BannerForm b={b} />
                  </article>
                ))}
                {list.length === 0 && <p className="text-[13px] text-muted">No banners in this zone yet.</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

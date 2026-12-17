import Link from "next/link";

const TABS = [["/admin/seo", "Overview & health"], ["/admin/seo/content", "Content & calendar"], ["/admin/seo/questions", "Question bank"], ["/admin/seo/compare", "Comparisons & facts"], ["/admin/seo/pages", "Pages & legal"], ["/admin/seo/testimonials", "Testimonials"], ["/admin/seo/samples", "Sample content"], ["/admin/seo/settings", "Settings & social"]];

export default function SeoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <h1 className="font-display text-2xl font-bold tracking-tight">SEO &amp; content engine</h1>
      <p className="mt-1 max-w-3xl text-[13px] text-muted">Good technical SEO and useful content make pages easy to find and understand. No one can guarantee a ranking: search engines and AI assistants decide that.</p>
      <nav className="mt-4 flex flex-wrap gap-2">
        {TABS.map(([h, l]) => <Link key={h} href={h!} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] font-medium hover:border-brand hover:text-brand">{l}</Link>)}
      </nav>
      <div className="mt-5 space-y-5">{children}</div>
    </div>
  );
}

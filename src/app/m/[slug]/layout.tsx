import Link from "next/link";
import { notFound } from "next/navigation";
import { getProgramBySlug } from "@/features/mlmbiz/queries";
import { getMember } from "@/features/mlmbiz/member/session";
import { memberLogoutAction } from "@/features/mlmbiz/member/actions";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProgramBySlug((await params).slug);
  return { title: p ? { default: p.name, template: `%s · ${p.name}` } : "Network", robots: { index: false } };
}

// Member site of one brand's programme. Brand-neutral chrome; the brand's own name leads.
export default async function MemberLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const program = await getProgramBySlug(slug);
  if (!program || !["live", "paused"].includes(program.status)) notFound();
  const me = await getMember(program.id);
  return (
    <div className="min-h-dvh bg-mist">
      <header className="border-b border-line bg-white">
        <div className="wrap flex h-16 items-center justify-between gap-3">
          <Link href={`/m/${slug}`} className="font-display text-lg font-bold tracking-tight">{program.name}</Link>
          <nav className="flex items-center gap-2 text-[14px] font-semibold">
            {me ? (
              <>
                <Link href={`/m/${slug}/panel`} className="rounded-full px-4 py-2 hover:bg-mist">My panel</Link>
                <form action={memberLogoutAction.bind(null, slug)}><button className="rounded-full px-4 py-2 text-muted hover:bg-mist">Sign out</button></form>
              </>
            ) : (
              <Link href={`/m/${slug}/login`} className="rounded-full border border-line px-4 py-2 hover:border-ink">Sign in</Link>
            )}
          </nav>
        </div>
      </header>
      <main className="wrap py-8">{children}</main>
      <footer className="wrap pb-10 text-[12px] text-muted">Powered by Sky Brand. Earnings depend on genuine product sales and are never guaranteed.</footer>
    </div>
  );
}

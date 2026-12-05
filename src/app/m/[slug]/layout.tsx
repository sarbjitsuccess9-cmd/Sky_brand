import Link from "next/link";
import { notFound } from "next/navigation";
import { getProgramBySlug } from "@/features/mlmbiz/queries";
import { getMember } from "@/features/mlmbiz/member/session";
import { memberLogoutAction } from "@/features/mlmbiz/member/actions";
import { MemberLang } from "@/features/mlmbiz/components/MemberLang";
import { serverT } from "@/features/mlmbiz/i18n/server";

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
  const { lang, t } = await serverT();
  return (
    <div className="min-h-dvh bg-mist">
      <header className="border-b border-line bg-white">
        <div className="wrap flex h-16 items-center justify-between gap-3">
          <Link href={`/m/${slug}`} className="font-display text-lg font-bold tracking-tight">{program.name}</Link>
          <nav className="flex items-center gap-2 text-[14px] font-semibold">
            <MemberLang lang={lang} />
            {me ? (
              <>
                <Link href={`/m/${slug}/panel`} className="rounded-full px-4 py-2 hover:bg-mist">{t("m.panel")}</Link>
                <form action={memberLogoutAction.bind(null, slug)}><button className="rounded-full px-4 py-2 text-muted hover:bg-mist">{t("m.signout")}</button></form>
              </>
            ) : (
              <Link href={`/m/${slug}/login`} className="rounded-full border border-line px-4 py-2 hover:border-ink">{t("m.signin")}</Link>
            )}
          </nav>
        </div>
      </header>
      <main className="wrap py-8">{children}</main>
      <footer className="wrap pb-10 text-[12px] text-muted">{t("m.footer")}</footer>
    </div>
  );
}

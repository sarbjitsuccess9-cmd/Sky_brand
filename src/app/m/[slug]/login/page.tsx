import { redirect } from "next/navigation";
import { LoginForm } from "@/features/mlmbiz/components/MemberForms";
import { getProgramBySlug } from "@/features/mlmbiz/queries";
import { getMember } from "@/features/mlmbiz/member/session";

export const metadata = { title: "Sign in" };

export default async function MemberLogin({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const program = (await getProgramBySlug(slug))!;
  if (await getMember(program.id)) redirect(`/m/${slug}/panel`);
  return (
    <div className="mx-auto max-w-md rounded-3xl border border-line bg-white p-6 shadow-card">
      <h1 className="mb-4 font-display text-2xl font-bold">Welcome back</h1>
      <LoginForm slug={slug} />
      <p className="mt-4 text-center text-[13px] text-muted">New here? <a className="font-semibold text-brand" href={`/m/${slug}`}>Join {program.name}</a></p>
    </div>
  );
}

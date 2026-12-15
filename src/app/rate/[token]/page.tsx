import { findInvite } from "@/features/staffv2/scoring";
import { RateForm } from "./RateForm";

export const metadata = { title: "Rate your help", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function RatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await findInvite(token.slice(0, 80));
  const first = inv?.staff?.split(" ")[0] ?? "";
  return (
    <main className="wrap flex min-h-[70vh] items-center justify-center py-12">
      <div className="w-full max-w-md rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8">
        {!inv ? (
          <div className="text-center"><h1 className="font-display text-xl font-bold">This link isn't valid</h1><p className="mt-2 text-sm text-muted">It may have been mistyped. Your chat is safe — you can always write to us from the Support page.</p></div>
        ) : inv.status !== "pending" ? (
          <div className="text-center"><h1 className="font-display text-xl font-bold">Already rated</h1><p className="mt-2 text-sm text-muted">Thanks — we have your feedback about {first}.</p></div>
        ) : (
          <>
            <p className="eyebrow text-center">One quick thing</p>
            <h1 className="mt-1 text-center font-display text-2xl font-bold">How was {first || "your agent"}?</h1>
            <p className="mb-5 mt-2 text-center text-sm text-muted">Your rating helps us look after you better. It takes five seconds.</p>
            <RateForm token={token} name={first || "Your agent"} />
          </>
        )}
      </div>
    </main>
  );
}

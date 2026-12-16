import Link from "next/link";
import { Character } from "@/components/ui/characters";

// TV: friendly 404 with Skye (the guide) — links back to the places people usually wanted.
export const metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-mist px-6 py-16 text-center">
      <div className="max-w-md">
        <div className="flex justify-center"><Character pose="confused" size={170} /></div>
        <p className="eyebrow mt-4">Error 404</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Hmm, we can&apos;t find that page</h1>
        <p className="mt-2 text-muted">The link may be old or mistyped. Here are a few good places to start again.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link href="/" className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-[14px] font-semibold text-white shadow-glow hover:bg-brand-600">Back to home</Link>
          <Link href="/shop" className="inline-flex h-11 items-center rounded-full border border-line bg-white px-5 text-[14px] font-semibold hover:border-ink">Shop</Link>
          <Link href="/help/tutorials" className="inline-flex h-11 items-center rounded-full border border-line bg-white px-5 text-[14px] font-semibold hover:border-ink">Help & tutorials</Link>
        </div>
      </div>
    </main>
  );
}

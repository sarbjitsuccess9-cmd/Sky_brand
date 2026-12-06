import Link from "next/link";
import { ArrowRight, Clapperboard, Megaphone, Play, Sparkles, Video } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";
import { cn } from "@/lib/utils";

// One reusable "Become an influencer" highlight, in the sizes the site needs.
//   <BecomeInfluencerBanner variant="home" />    US home page (big, image)
//   <BecomeInfluencerBanner variant="you" />     /you landing (dark, kinetic)
//   <BecomeInfluencerBanner variant="panel" />   inside Engine / Seller Hub / MLM member dashboards ("Earn by making videos for brands")
//   <BecomeInfluencerBanner variant="strip" />   thin utility strip in the header
//   <BecomeInfluencerBanner variant="footer" />  footer call-out
// Server component: no state, only CSS motion. `href` defaults to /influencers/apply (creators) — brands use /influencers.
export type BannerVariant = "home" | "you" | "panel" | "strip" | "footer";

export function BecomeInfluencerBanner({ variant = "panel", className, href = "/influencers/apply" }: { variant?: BannerVariant; className?: string; href?: string }) {
  if (variant === "strip") {
    return (
      <Link href="/influencers" className={cn("group inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand to-violet px-3 py-1 text-[11.5px] font-bold text-white shadow-glow transition hover:brightness-110", className)}>
        <Video className="size-3.5" /> Become an influencer <span className="font-normal opacity-85">· earn from videos</span>
        <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
      </Link>
    );
  }

  if (variant === "footer") {
    return (
      <Link href="/influencers" className={cn("group flex items-center gap-4 rounded-2xl bg-gradient-to-r from-brand to-violet p-4 text-white transition hover:shadow-glow", className)}>
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15"><Clapperboard className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[16px] font-extrabold leading-tight">Become an influencer</span>
          <span className="block text-[12.5px] text-white/80">Make videos for brands. Get paid.</span>
        </span>
        <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
      </Link>
    );
  }

  if (variant === "panel") {
    return (
      <div className={cn("group relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B1230] via-[#13245f] to-[#3b1d8f] p-5 text-white", className)}>
        <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-glow/25 blur-3xl transition-transform duration-700 group-hover:scale-125" />
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="grid size-12 shrink-0 animate-float place-items-center rounded-2xl bg-white/12 ring-1 ring-white/20"><Video className="size-6" /></span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-glow">Creators · new</p>
            <h3 className="font-display text-[19px] font-extrabold leading-tight tracking-tight">Earn by making videos for brands</h3>
            <p className="mt-0.5 text-[13px] text-white/70">Join Sky&apos;s creator network, pick campaigns, publish, get paid. Or hire a creator to grow your own brand.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={href} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-bold text-ink transition hover:bg-glow">Become an influencer <ArrowRight className="size-4" /></Link>
            <Link href="/influencers" className="inline-flex h-10 items-center rounded-full border border-white/25 px-4 text-[13px] font-semibold text-white transition hover:bg-white/10">See creators</Link>
          </div>
        </div>
      </div>
    );
  }

  const home = variant === "home";
  return (
    <Link href="/influencers" className={cn("group relative isolate flex overflow-hidden rounded-3xl bg-night text-white", home ? "min-h-[300px]" : "min-h-[260px]", className)}>
      <Img src={home ? media.banner.studio : media.banner.workspaceGlow} alt="" className="absolute inset-0 -z-10 size-full transition-transform duration-[1.6s] ease-out group-hover:scale-105" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/10" />
      <div className="pointer-events-none absolute -bottom-16 left-1/3 -z-10 size-72 rounded-full bg-violet/30 blur-3xl" />
      <div className="flex flex-1 flex-col justify-center p-7 sm:p-10">
        <p className="eyebrow inline-flex items-center gap-1.5 text-glow"><Sparkles className="size-3.5" /> Sky creators</p>
        <h2 className="mt-2 max-w-xl font-display text-[30px] font-extrabold leading-[1.04] tracking-tight sm:text-[44px]">
          Become an <span className="font-serif font-normal italic text-glow">influencer</span>
        </h2>
        <p className="mt-2 max-w-md text-[15px] text-white/75">Make videos that grow brands you like — and get paid for every one. Or hire a creator to grow yours.</p>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <span className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold shadow-glow transition group-hover:bg-brand-600">
            Apply as a creator <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
          <span className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-5 text-sm font-semibold">
            <Megaphone className="size-4" /> Hire creators
          </span>
        </div>
      </div>
      <div className="absolute right-8 top-1/2 hidden -translate-y-1/2 items-center gap-3 lg:flex">
        {[0, 1, 2].map((i) => (
          <span key={i} className="grid h-40 w-24 animate-float place-items-center rounded-2xl border border-white/20 bg-white/10 backdrop-blur" style={{ animationDelay: `${i * 0.6}s`, marginTop: i === 1 ? 36 : 0 }}>
            <Play className="size-6 fill-white text-white" />
          </span>
        ))}
      </div>
    </Link>
  );
}

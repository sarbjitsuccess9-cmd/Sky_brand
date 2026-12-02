import { CheckCircle2 } from "lucide-react";
import { Img } from "@/components/ui/Bits";

/** Split-screen frame for sign-in / sign-up: visual story on the left, form on the right. */
export function AuthShell({ title, subtitle, image, children }: { title: string; subtitle: string; image: string; children: React.ReactNode }) {
  return (
    <div className="wrap py-6 lg:py-10">
      <div className="grid overflow-hidden rounded-3xl border border-line bg-white shadow-card lg:grid-cols-[1.05fr_1fr]">
        <div className="relative hidden min-h-[640px] overflow-hidden bg-night lg:block">
          <Img src={image} alt="" className="absolute inset-0 size-full animate-pan opacity-80" loading="eager" />
          <div className="absolute inset-0 bg-gradient-to-t from-night via-night/50 to-night/10" />
          <div className="absolute inset-x-0 bottom-0 p-10 text-white">
            <p className="eyebrow text-glow">Sky Brand · one login</p>
            <h2 className="mt-3 font-display text-4xl font-bold leading-[1.05] tracking-tight">
              Shop it. Learn it. <span className="font-serif font-normal italic text-gradient">Build it.</span>
            </h2>
            <ul className="mt-6 space-y-2.5 text-[15px] text-white/80">
              {["Shoppers, founders, sellers, network partners and franchise owners", "Your password is stored encrypted — never in plain text", "Sign in with Google in one tap"].map((t) => (
                <li key={t} className="flex items-center gap-2.5">
                  <CheckCircle2 className="size-5 text-glow" /> {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex items-center justify-center p-6 sm:p-10 lg:p-14">
          <div className="w-full max-w-md">
            <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
            <p className="mt-1.5 text-[15px] text-muted">{subtitle}</p>
            <div className="mt-7">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

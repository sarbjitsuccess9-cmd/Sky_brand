import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { Reveal } from "@/components/motion/Motion";
import { media } from "@/lib/media";

const P = media.people;
const PERSONAS = [
  { img: P.startup, label: "The 2 AM ideator", line: "You've sketched it on a hundred napkins. Tonight it gets a name." },
  { img: P.professional, label: "The 9-to-5er", line: "Keep the salary. Build something that's yours on weekends." },
  { img: P.homemaker, label: "The home-run founder", line: "Your kitchen, your craft, your customers — from home." },
  { img: P.student, label: "The student", line: "Start small, learn by doing, graduate with a business." },
  { img: P.jobSeeker, label: "Between chapters", line: "The job hunt is quiet. Your idea doesn't have to be." },
  { img: P.employee, label: "The insider", line: "Twelve years in an industry? You already know the playbook." },
  { img: P.distributor, label: "The trader", line: "Turn your network and your godown into a brand." },
  { img: P.investor, label: "The backer", line: "Fund founders, franchises and green assets you believe in." },
];

/** Emotional "this is for you" wall — photo cards with one honest line each. */
export function PersonaWall() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {PERSONAS.map((p, k) => (
        <Reveal key={p.label} delay={(k % 4) * 0.06}>
          <Link href="/start" className="group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-night text-white">
            <Img src={p.img} alt="" className="absolute inset-0 size-full grayscale-[35%] transition-all duration-700 group-hover:scale-110 group-hover:grayscale-0" />
            <div className="absolute inset-0 bg-gradient-to-t from-night via-night/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-glow">0{k + 1}</p>
              <p className="mt-1 font-display text-lg font-bold leading-tight sm:text-xl">{p.label}</p>
              <p className="mt-1.5 text-[12.5px] leading-snug text-white/75 sm:text-[13.5px]">{p.line}</p>
              <span className="mt-3 flex max-h-0 items-center gap-1 overflow-hidden text-[13px] font-semibold text-glow opacity-0 transition-all duration-300 group-hover:max-h-6 group-hover:opacity-100">
                This is my path <ArrowRight className="size-4" />
              </span>
            </div>
          </Link>
        </Reveal>
      ))}
    </div>
  );
}

import "server-only";
import { absUrl } from "@/features/seo/site";
import { stepText, tourText, type TourDTO } from "./types";

/** schema.org HowTo for a public tutorial (steps in the reader's language). */
export function howToLd(t: TourDTO, lang: string) {
  const tt = tourText(t, lang);
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: tt.title,
    description: tt.summary || tt.title,
    inLanguage: lang === "hi" ? "hi-IN" : "en-IN",
    totalTime: `PT${Math.max(1, t.minutes)}M`,
    url: absUrl(`/help/tutorials/${t.slug}`),
    step: t.steps.map((s, i) => {
      const x = stepText(s, lang);
      return { "@type": "HowToStep", position: i + 1, name: x.title, text: [x.body, ...x.checklist].join(" ") };
    }),
  };
}

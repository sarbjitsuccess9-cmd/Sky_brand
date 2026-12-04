import { cn } from "@/lib/utils";
import { fontStack } from "../fonts";
import type { TemplateConfig } from "../theme";

/**
 * Miniature of a template's real layout — header style, hero type and product layout drawn in its own colours and
 * heading font — so owners compare designs, not just colour chips. Pure markup (works in server or client trees).
 */
export function TemplateThumb({ c, image, name, className }: { c: TemplateConfig; image?: string | null; name: string; className?: string }) {
  const r = c.radius === "none" ? "0px" : c.radius === "sm" ? "3px" : c.radius === "md" ? "5px" : "8px";
  const heading = c.headingFont ? fontStack(c.headingFont) : c.font === "serif" ? "var(--font-serif, Georgia), serif" : "inherit";
  const line = `color-mix(in srgb, ${c.ink} 18%, transparent)`;
  const img = image ? `url(${image})` : `linear-gradient(135deg, ${c.soft}, ${c.accent})`;
  const bar = (w: string, o = 0.85) => <span className="block h-[3px] rounded-full" style={{ width: w, background: c.ink, opacity: o }} />;
  const hero = c.hero;
  const full = ["full", "fullbleed", "cover", "gallery", "industrial", "tech"].includes(hero);
  const header = c.header ?? "classic";

  return (
    <div className={cn("relative flex aspect-[4/3] flex-col overflow-hidden text-left", className)} style={{ background: c.bg, color: c.ink }}>
      {/* header */}
      <div
        className={cn("relative z-10 flex h-[13%] items-center gap-1.5 px-2", header === "centered" && "justify-center", full && header === "transparent" && "absolute inset-x-0 top-0")}
        style={{
          borderBottom: header === "brutal" ? `2px solid ${c.ink}` : header === "split" ? `1px solid ${c.ink}` : header === "transparent" ? "none" : `1px solid ${line}`,
          color: full && header === "transparent" ? "#fff" : c.ink,
        }}
      >
        <span className="truncate text-[9px] font-bold" style={{ fontFamily: heading, background: header === "brutal" ? c.accent : undefined, padding: header === "brutal" ? "0 3px" : undefined }}>
          {name}
        </span>
        {header !== "centered" && <span className="ml-auto flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="block h-[2px] w-3 rounded-full" style={{ background: "currentColor", opacity: 0.5 }} />)}</span>}
      </div>

      {/* hero */}
      {full ? (
        <div className="relative h-[52%] bg-cover bg-center" style={{ backgroundImage: img }}>
          <div className="absolute inset-0" style={{ background: "linear-gradient(to top, rgb(0 0 0 / 0.65), transparent)" }} />
          <div className={cn("absolute inset-x-2 bottom-2 text-white", hero === "fullbleed" && "inset-x-0 text-center")}>
            <p className="text-[13px] leading-none" style={{ fontFamily: heading }}>
              {hero === "cover" ? name : "The collection"}
            </p>
          </div>
        </div>
      ) : hero === "minimal" || hero === "swiss" || hero === "brutal" ? (
        <div className="grid h-[52%] grid-cols-[1.2fr_1fr] gap-1.5 p-2" style={{ borderBottom: hero === "swiss" ? `1px solid ${c.ink}` : undefined }}>
          <div className="flex flex-col justify-center gap-1">
            <p className={cn("text-[15px] font-bold leading-[0.9]", (hero === "brutal" || c.headingCase === "upper") && "uppercase")} style={{ fontFamily: heading, background: hero === "brutal" ? c.accent : undefined }}>
              Big idea.
            </p>
            {bar("70%", 0.3)}
            <span className="mt-0.5 block h-2 w-8" style={{ background: c.accent, borderRadius: r, boxShadow: hero === "brutal" ? `2px 2px 0 ${c.ink}` : undefined }} />
          </div>
          <div className="bg-cover bg-center" style={{ backgroundImage: img, borderRadius: r, border: hero === "brutal" ? `2px solid ${c.ink}` : undefined }} />
        </div>
      ) : hero === "airy" ? (
        <div className="flex h-[52%] flex-col items-center justify-center gap-1 p-2">
          <p className="text-[12px] leading-none" style={{ fontFamily: heading }}>Slow living</p>
          <div className="mt-1 grid w-3/4 grid-cols-3 items-end gap-1">
            {["70%", "100%", "70%"].map((h, i) => (
              <span key={i} className="block bg-cover bg-center" style={{ height: `${parseInt(h) * 0.38}px`, backgroundImage: img, borderRadius: r }} />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid h-[52%] grid-cols-2 items-center gap-2 p-2">
          <div className="space-y-1">
            <p className="text-[12px] font-semibold leading-tight" style={{ fontFamily: heading }}>
              Your story
            </p>
            {bar("80%", 0.3)}
            {bar("60%", 0.3)}
            <span className="mt-1 block h-2 w-8" style={{ background: c.accent, borderRadius: c.radius === "none" ? 0 : 999 }} />
          </div>
          <div className="h-full bg-cover bg-center" style={{ backgroundImage: img, borderRadius: hero === "blob" ? "58% 42% 38% 62% / 52% 38% 62% 48%" : r }} />
        </div>
      )}

      {/* products */}
      <div className="flex-1 p-2">
        {c.productLayout === "list" || c.productLayout === "index" ? (
          <div className="space-y-1">
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center gap-1.5 pt-1" style={{ borderTop: `1px solid ${c.productLayout === "index" ? c.ink : line}` }}>
                <span className="text-[6px] opacity-60">0{i + 1}</span>
                <span className="block size-3 bg-cover" style={{ backgroundImage: img }} />
                {bar("40%", 0.6)}
              </div>
            ))}
          </div>
        ) : (
          <div className={cn("grid h-full gap-1", c.productLayout === "bleed" ? "grid-cols-4 gap-px" : "grid-cols-4")}>
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className="block bg-cover bg-center"
                style={{
                  backgroundImage: i % 2 ? `linear-gradient(${c.soft}, ${c.soft})` : img,
                  borderRadius: r,
                  height: c.productLayout === "masonry" ? (i % 2 ? "70%" : "100%") : "100%",
                  border: c.button === "brutal" ? `1.5px solid ${c.ink}` : undefined,
                  boxShadow: c.button === "brutal" ? `2px 2px 0 ${c.ink}` : undefined,
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

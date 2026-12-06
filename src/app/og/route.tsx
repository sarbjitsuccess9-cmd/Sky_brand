import { ImageResponse } from "next/og";

export const dynamic = "force-dynamic";

// /og?title=…&kicker=… — generated 1200×630 social card (lengths capped, text only; no remote fetches).
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const title = (sp.get("title") || "Shop. Learn. Build. Grow.").slice(0, 100);
  const kicker = (sp.get("kicker") || "Sky Brand").slice(0, 40);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg,#05070D 0%,#0B1B4D 55%,#1463FF 130%)", color: "white" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 700, letterSpacing: 1 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "#1463FF", display: "flex" }} />
          SKY BRAND
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 28, color: "#22D3EE", textTransform: "uppercase", letterSpacing: 4 }}>{kicker}</div>
          <div style={{ fontSize: title.length > 60 ? 56 : 72, fontWeight: 800, lineHeight: 1.08, display: "flex" }}>{title}</div>
        </div>
        <div style={{ fontSize: 26, color: "rgba(255,255,255,.7)", display: "flex" }}>Marketplace · Business Engine · Academy</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" } },
  );
}

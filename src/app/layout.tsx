import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import { ToastProvider } from "@/components/ui/Toast";
import { NativeBridge } from "@/features/appsupport/components/NativeBridge";
import { TrackBeacon } from "@/features/users360/track/Beacon";
import { HelpLauncherGate } from "@/features/tutorials/components/HelpLauncherGate";
import "./globals.css";

// No route-wide "force-dynamic": public pages are static / ISR (see docs/perf/FRONTEND.md); anything personal opts itself into
// dynamic rendering by reading cookies()/searchParams, and admin / engine / seller / API routes set their own `dynamic`.

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const instrument = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: { default: "Sky Brand — Shop. Learn. Build. Grow.", template: "%s · Sky Brand" },
  description:
    "Sky Brand is one place to shop 100+ categories, learn, and turn your idea into a business with the Business Engine — brand, documents, storefront and first orders.",
  applicationName: "Sky Brand",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/media/brand/mark.svg", apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: { images: ["/media/brand/og-image.jpg"], siteName: "Sky Brand", type: "website" },
  appleWebApp: { capable: true, title: "Sky Brand", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#070b16" }, { media: "(prefers-color-scheme: dark)", color: "#070b16" }],
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning className={`${bricolage.variable} ${inter.variable} ${instrument.variable} ${jetbrains.variable}`}>
      <body>
        <ToastProvider>{children}</ToastProvider>
        <NativeBridge />
        <TrackBeacon />
        <HelpLauncherGate /> {/* TV: "?" help drawer + guided tours in every panel (src/features/tutorials) */}
      </body>
    </html>
  );
}

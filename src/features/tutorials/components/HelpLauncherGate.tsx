"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { panelOfPath } from "../types";

// The help drawer + tour runner are only for the member panels (Engine, Seller Hub, Network, Admin…). The public website never shows them,
// so their code (≈10 KB gzipped plus the guide characters) is not shipped to visitors: it loads the first time a panel page is opened.
const HelpLauncher = dynamic(() => import("./HelpLauncher").then((m) => m.HelpLauncher), { ssr: false });

export function HelpLauncherGate() {
  const panel = panelOfPath(usePathname());
  return panel && panel !== "site" ? <HelpLauncher /> : null;
}

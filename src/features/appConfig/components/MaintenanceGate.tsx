"use client";

import { useMe } from "@/components/layout/SessionIsland";

/**
 * While the site is in maintenance everyone sees the maintenance screen except signed-in staff, who see the site with a red banner.
 * The shared (cached) page cannot know who is looking, so the browser decides: the screen is what the server sends, staff swap to the site.
 */
export function MaintenanceGate({ screen, children }: { screen: React.ReactNode; children: React.ReactNode }) {
  const me = useMe();
  if (me?.role !== "admin") return <>{screen}</>;
  return (
    <>
      <div className="bg-sale px-4 py-1.5 text-center text-[12px] font-semibold text-white">Maintenance mode is ON — visitors see the maintenance screen. Turn it off in Admin → App settings.</div>
      {children}
    </>
  );
}

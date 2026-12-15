import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { getPro, getType, type Pro, type ProType } from "./queries";

/** The signed-in professional (redirects when not one). Cached per request; rejected / suspended accounts go back to /pro where the layout explains. */
export const currentPro = cache(async (path = "/pro"): Promise<{ pro: Pro; type: ProType | null }> => {
  const s = await requireRole("pro", path);
  const pro = await getPro(s.uid);
  if (!pro) redirect("/login?as=pro");
  if (pro.status === "rejected" || pro.status === "suspended") redirect("/pro");
  return { pro, type: await getType(pro.type_key) };
});

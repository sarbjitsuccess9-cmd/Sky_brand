import type { ReactNode } from "react";
import { adminInvoicing, engineInvoicing, type InvoicingAccess } from "../owner";
import { InvoicingLocked } from "./Locked";

/** Engine screens: Ignite+ sees the page, everyone else the preview + upgrade screen. */
export async function engineGate(path: string, render: (a: InvoicingAccess) => Promise<ReactNode> | ReactNode): Promise<ReactNode> {
  const a = await engineInvoicing(path);
  if (!a.allowed) return <InvoicingLocked plan={a.plan} />;
  return render(a);
}
/** Admin screens: staff only (Sky Brand's own bill generator, owner = ('admin', 0)). */
export async function adminGate(path: string, render: (a: InvoicingAccess) => Promise<ReactNode> | ReactNode): Promise<ReactNode> {
  return render(await adminInvoicing(path));
}

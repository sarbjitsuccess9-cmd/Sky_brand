import { notFound } from "next/navigation";
import { getEngine } from "@/features/engine/shared/context";
import { getTopupFor } from "@/features/ads/queries";
import { Receipt } from "@/features/ads/components/Receipt";

export const metadata = { title: "Ad wallet receipt", robots: { index: false } };

export default async function EngineReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ me }, { id }] = await Promise.all([getEngine(), params]);
  const r = await getTopupFor(Number(id), { role: "entrepreneur", id: me.id });
  if (!r) notFound();
  return <Receipt topup={r.topup} advertiser={r.advertiser} back="/engine/ads?tab=wallet" />;
}

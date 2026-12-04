import { Lock } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { listGateways } from "@/features/gateways/queries";
import { GatewayCards } from "@/features/gateways/components/GatewayCards";
import { env } from "@/lib/env";

export const metadata = { title: "Payment gateways" };

export default async function GatewaysPage() {
  const { me } = await getEngine();
  const views = await listGateways(me.id);
  return (
    <>
      <PageHeader
        eyebrow="Run · Payments"
        title="Get paid straight into your own account"
        description="Connect Razorpay, Cashfree or Paytm and your storefront takes payments directly — the money lands with you, not with us."
      />
      <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-mist px-3.5 py-1.5 text-[12.5px] text-muted">
        <Lock className="size-3.5" /> Secrets are encrypted (AES-256) and never shown again. Only the last 4 characters appear here.
      </p>
      <GatewayCards views={views} origin={env.appUrl} />
    </>
  );
}

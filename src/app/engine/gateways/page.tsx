import { Lock } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { listGateways } from "@/features/gateways/queries";
import { GatewayCards } from "@/features/gateways/components/GatewayCards";
import { env } from "@/lib/env";
import { ownGatewayAllowed } from "@/features/gateways/access";
import { ButtonLink } from "@/components/ui/Button";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";

export const metadata = { title: "Payment gateways" };

export default async function GatewaysPage() {
  const { me } = await getEngine();
  const views = await listGateways(me.id);
  if (!(await ownGatewayAllowed(me.id))) {
    return (
      <>
        <PageHeader eyebrow="Run · Payments" title="Get paid straight into your own account" description="Connect Razorpay, Cashfree or Paytm so your storefront's money lands with you directly." />
        <div className="max-w-2xl rounded-3xl bg-night p-6 text-white sm:p-8">
          <Lock className="size-6 text-glow" />
          <p className="mt-3 font-display text-2xl font-bold">Your own payment gateway starts at the Summit plan</p>
          <p className="mt-2 text-[14.5px] text-white/70">
            Until then your storefront takes payments through Sky&apos;s checkout, or cash on delivery. Upgrade to Summit and you can connect your own gateway in a minute, or ask us to help you register one.
          </p>
          {views.length > 0 && <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-[13px]">Your saved gateway details are safe and paused. They switch back on when you move to Summit or higher.</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            <ButtonLink href="/engine/billing" arrow>See plans &amp; upgrade</ButtonLink>
            <CallbackButton topic="gateway:upgrade" label="Call me" variant="outline" />
            <LiveChatButton topic="gateway:upgrade" label="Chat with us" variant="ghost" className="text-white hover:bg-white/10" />
          </div>
        </div>
      </>
    );
  }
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

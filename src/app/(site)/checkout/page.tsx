import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/session";
import { getCustomer } from "@/features/accounts/customers";
import { razorpayEnabled } from "@/features/orders/razorpay";
import { anyMerchantRazorpay } from "@/features/gateways/storeCheckout";
import { CheckoutForm } from "@/features/shop/components/CheckoutForm";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const session = await getSession();
  const c = session?.role === "customer" ? await getCustomer(session.uid) : null;
  const prefill = {
    name: c ? `${c.firstname} ${c.lastname}`.trim() : "",
    email: c?.email ?? "",
    phone: c?.contact ?? "",
    address: c?.address ?? "",
  };
  return (
    <section className="wrap pb-16 pt-6 sm:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-brand">Step 2 of 3 · Checkout</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">
            Nearly there. <span className="font-serif font-normal italic text-brand">Where should it go?</span>
          </h1>
        </div>
        <p className="flex items-center gap-2 text-[13px] text-muted"><ShieldCheck className="size-4 text-ok" /> Encrypted checkout · your details stay private</p>
      </div>
      <div className="mt-6 sm:mt-8">
        <CheckoutForm prefill={prefill} razorpay={razorpayEnabled() || (await anyMerchantRazorpay())} signedIn={Boolean(c)} />
      </div>
    </section>
  );
}

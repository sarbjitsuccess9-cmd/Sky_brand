import { Clock, HeadphonesIcon, MessageCircle, PhoneCall, ShieldCheck } from "lucide-react";
import { getSetting } from "@/lib/settings";
import { requireRole } from "@/lib/session";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { Glass, PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Network support" };

const FAQ = [
  ["How is my income calculated?", "Each MLM product carries a commission. When anyone below you buys it, that commission is added to your left or right leg. Left and right are matched 1:1 and the matched amount goes to your wallet; the extra waits on the stronger side for its partner. There is no limit on levels."],
  ["What is the direct bonus?", "Some products also pay a one-time direct bonus to the sponsor of the buyer. It's shown on the product card. Not every product has one."],
  ["Why do I need a referral ID?", "Every member joins through a sponsor, so their team and income stay connected. Share your referral link — your ID is already in it."],
  ["When can I withdraw?", "Any time your balance is above the minimum and your KYC (PAN + Aadhaar) and UPI or bank account are in place. Payouts usually land within 2 working days."],
  ["Can I order for someone else?", "Yes — at checkout switch on “Send it to someone else” and add their address. Commission works the same way."],
  ["Can I join another Sky program too?", "You can be in one Sky program at a time. If you move to another, your network data is kept for 15 days and then cleared; an agent can help recover it within that time."],
];

export default async function NetworkSupport() {
  await requireRole("network", "/network/support");
  const [phone, hours] = await Promise.all([getSetting("mlm_support_phone", "+91 11 4000 0000"), getSetting("mlm_support_hours", "Mon–Sat, 9 AM – 8 PM")]);
  return (
    <>
      <PageTitle eyebrow="Your support team" title="Real people who know" accent="your network." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Glass className="bg-gradient-to-br from-brand/25 to-transparent lg:col-span-2">
          <HeadphonesIcon className="size-9 text-glow" />
          <h2 className="mt-3 font-display text-2xl font-bold">Talk to the network team</h2>
          <p className="mt-1 max-w-xl text-[14px] text-white/65">Orders, payouts, KYC, placement questions or a product you want to recommend — your dedicated network team handles it end to end.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <LiveChatButton topic="mlm" label="Start live chat" />
            <CallbackButton topic="mlm" label="Request a call" variant="outline" className="text-ink" />
          </div>
        </Glass>
        <Glass className="space-y-3 text-[14px]">
          <p className="flex items-center gap-2"><PhoneCall className="size-4 text-glow" /> {phone}</p>
          <p className="flex items-center gap-2"><Clock className="size-4 text-glow" /> {hours}</p>
          <p className="flex items-center gap-2"><MessageCircle className="size-4 text-glow" /> Chat replies in minutes during hours</p>
          <p className="flex items-center gap-2"><ShieldCheck className="size-4 text-glow" /> Sky will never ask for your password or OTP</p>
        </Glass>
      </div>
      <Glass className="mt-5">
        <h2 className="font-display text-xl font-bold">Questions people ask</h2>
        <div className="mt-3 divide-y divide-white/10">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-3">
              <summary className="cursor-pointer list-none font-semibold marker:hidden">{q}</summary>
              <p className="mt-2 text-[14px] leading-relaxed text-white/65">{a}</p>
            </details>
          ))}
        </div>
      </Glass>
    </>
  );
}

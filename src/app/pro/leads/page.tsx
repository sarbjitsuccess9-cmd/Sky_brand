import { currentPro } from "@/features/pros/session";
import { Card, Empty, Heading, Pill, when } from "@/features/pros/components/ui";
import { creditsFor, listOffers } from "@/features/pros/enquiryAdapter";
import { PickButtons } from "@/features/pros/components/Forms";
import { BUDGET_LABEL, URGENCY_LABEL } from "@/features/pros/types";

export const metadata = { title: "Enquiries" };

export default async function ProLeads() {
  const { pro } = await currentPro("/pro/leads");
  const [offers, credits] = await Promise.all([pro.status === "verified" ? listOffers(pro.id) : [], creditsFor(pro.id)]);
  return (
    <div className="space-y-4">
      <Heading title="Enquiries for you" sub={`You see a first name, what they need, the city and a budget band. Pick one to start the recorded chat. You have ${credits.left} credit${credits.left === 1 ? "" : "s"} left this month.`} />
      {pro.status !== "verified" ? (
        <Empty title="Enquiries open once you're verified" body="Finish your profile and upload a paper — we check it within 48 hours." href="/pro/profile" cta="Finish my profile" />
      ) : !pro.accepting ? (
        <Empty title="New enquiries are paused" body="Switch them back on from Home to see what's waiting." href="/pro" cta="Go to Home" />
      ) : offers.length === 0 ? (
        <Empty title="Nothing waiting right now" body="New enquiries that match your type, city and kinds of work show up here as soon as they arrive. A fuller profile gets you matched more often." href="/pro/profile" cta="Improve my profile" />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {offers.map((o) => (
            <li key={o.enquiry_id}>
              <Card className="h-full">
                <div className="flex flex-wrap items-center gap-2"><Pill tone="brand">{o.category_label}</Pill>{o.direct && <Pill tone="ok">Asked for you</Pill>}{o.urgency && <Pill tone={o.urgency === "now" ? "sale" : "muted"}>{URGENCY_LABEL[o.urgency] ?? o.urgency}</Pill>}</div>
                <p className="mt-3 font-display text-lg font-bold">{o.first_name}{o.city ? ` · ${o.city}` : ""}{o.state ? `, ${o.state}` : ""}</p>
                <p className="mt-1.5 whitespace-pre-line text-[14.5px] text-muted">{o.need_text}</p>
                <p className="mt-3 text-[13px] text-faint">{o.budget_band ? `Budget ${BUDGET_LABEL[o.budget_band] ?? o.budget_band} · ` : ""}sent {when(o.offered_at)}{o.expires_at ? ` · open until ${when(o.expires_at)}` : ""}</p>
                <div className="mt-4"><PickButtons enquiryId={o.enquiry_id} credits={o.credits} /></div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

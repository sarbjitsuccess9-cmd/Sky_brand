import { Badge } from "@/components/ui/Bits";
import { formatINR } from "@/lib/format";
import { showWhen } from "../calc";
import { auctionView, campaignStats, listBids } from "../more";
import type { Offer } from "../types";
import { AwardButton } from "./BookingControls";

/** Engine panel under an auction or tender: every bid with the bidder's contact (owner only), and the award buttons. */
export async function AuctionPanel({ offer, uid }: { offer: Offer; uid: number }) {
  const [bids, view] = await Promise.all([listBids(uid, offer.id), auctionView(offer)]);
  const live = bids.filter((b) => b.status !== "void");
  const d = offer.data;
  return (
    <div className="space-y-3">
      <p className="text-[14px]">
        {live.length} bid{live.length === 1 ? "" : "s"} · {view.ended ? <b>bidding closed</b> : d.ends_at ? <>closes <b>{showWhen(d.ends_at.replace("T", " "))}</b></> : "open"}
        {d.tender ? " · sealed tender: pick the bid you want" : live[0] ? <> · top bid <b>{formatINR(Number(live[0].amount))}</b></> : null}
        {d.reserve ? ` · reserve ${formatINR(d.reserve)}` : ""}
      </p>
      {live.length === 0 ? <p className="text-[13px] text-muted">No bids yet.</p> : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-white text-[14px]">
          {live.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <b className="w-28 text-[15px]">{formatINR(Number(b.amount))}</b>
              <span className="min-w-0 flex-1"><span className="font-medium">{b.name}</span> · <a className="text-brand" href={`tel:${b.phone}`}>{b.phone}</a>{b.note ? <span className="block text-[12.5px] text-muted">{b.note}</span> : null}</span>
              {b.status === "won" ? <Badge tone="ok">Awarded</Badge> : !d.closed && <AwardButton offerId={offer.id} bidId={b.id} label="Award this bid" variant="primary" />}
            </li>
          ))}
        </ul>
      )}
      {d.closed ? <p className="text-[13px] text-muted">{d.winner_code ? <>Closed and awarded. The sale is in Bookings as <span className="font-mono">{d.winner_code}</span>.</> : "Closed."}</p>
        : !d.tender && <AwardButton offerId={offer.id} label="Close bidding and award the top bid" variant="dark" />}
    </div>
  );
}

export async function CampaignPanel({ offer }: { offer: Offer }) {
  const c = await campaignStats(offer);
  const pct = c.goal ? Math.min(100, Math.round((c.pledged / c.goal) * 100)) : 0;
  return (
    <div className="space-y-2">
      <p className="text-[15px]"><b className="font-display text-2xl">{formatINR(c.pledged)}</b> pledged{c.goal ? ` of ${formatINR(c.goal)} (${pct}%)` : ""} · <b>{formatINR(c.received)}</b> received · {c.supporters} supporter{c.supporters === 1 ? "" : "s"}</p>
      {c.goal > 0 && <div className="h-2 w-full overflow-hidden rounded-full bg-mist"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>}
      <p className="text-[12.5px] text-muted">Pledged counts every promise. Received counts only gifts you marked as received in Supporters (Bookings). Money moves outside Sky Brand.</p>
    </div>
  );
}

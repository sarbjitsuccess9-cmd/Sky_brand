import { currentPro } from "@/features/pros/session";
import { Card, Empty, Heading, Stars, when } from "@/features/pros/components/ui";
import { ReplyForm } from "@/features/pros/components/Forms";
import { query } from "@/lib/db";

export const metadata = { title: "Reviews" };

export default async function ProReviews() {
  const { pro } = await currentPro("/pro/reviews");
  const rows = await query<{ id: number; reviewer_name: string; rating: number; body: string | null; reply: string | null; created_at: string }>(
    "SELECT id, reviewer_name, rating, body, reply, created_at FROM sky_pro_reviews WHERE pro_id = ? AND status = 'published' ORDER BY id DESC LIMIT 100", [pro.id]);
  return (
    <div className="space-y-4">
      <Heading title="Ratings & reviews" sub={pro.rating_count ? `${pro.rating.toFixed(1)} from ${pro.rating_count} review${pro.rating_count > 1 ? "s" : ""}` : "Clients can review you after a case closes."} />
      {rows.length === 0 ? <Empty title="No reviews yet" body="Close a case well and ask the client to review you from your profile card." /> : (
        <ul className="space-y-3">{rows.map((r) => (
          <li key={r.id}><Card>
            <div className="flex items-center justify-between gap-3"><span className="text-[14.5px] font-semibold">{r.reviewer_name || "A client"}</span><Stars value={r.rating} /></div>
            <p className="mt-1 text-[12px] text-faint">{when(r.created_at)}</p>
            {r.body && <p className="mt-2 text-[14.5px]">{r.body}</p>}
            {r.reply ? <p className="mt-3 rounded-xl bg-mist px-3 py-2 text-[13.5px] text-muted"><span className="font-semibold text-ink">Your reply:</span> {r.reply}</p> : <ReplyForm id={r.id} />}
          </Card></li>))}</ul>
      )}
    </div>
  );
}

import Link from "next/link";
import { Gift, PartyPopper, Tag } from "lucide-react";
import { getSession } from "@/lib/session";
import { getLinkByToken, linkEligibility } from "@/features/coupons/links";
import { RedeemForm } from "@/features/coupons/components/RedeemForm";
import { planOnSale } from "@/features/coupons/grants";
import { salePlans } from "@/features/coupons/admin/queries";
import { one } from "@/lib/db";
import { describeCoupon, type CouponKind } from "@/features/coupons/types";

export const metadata = { title: "Your Sky Brand offer", robots: { index: false } };

// /c/<token> — a private offer link. Shows what it gives, asks the person to sign in or sign up first, then claims it.
export default async function OfferPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const l = await getLinkByToken(token);
  const s = await getSession();
  const next = encodeURIComponent(`/c/${token}`);
  const as = l?.target_role === "customer" ? "" : "?as=business&";
  const loginHref = `/login${as || "?"}next=${next}`;
  const signupHref = `/signup${as || "?"}next=${next}`;

  let title = "This offer isn't available";
  let body = "The link may be mistyped, switched off or past its date. Ask the person who sent it for a new one.";
  let Icon = Gift;
  let el = l ? await linkEligibility(l, s ? { role: s.role, id: s.uid, email: s.email, name: s.name } : null) : null;
  let plans: { plan_id: string; plan_name: string }[] | undefined;
  let cta = "Claim this offer";

  if (l && (l.status === "active")) {
    if (l.kind === "grant") {
      const p = l.grant_plan ? await planOnSale(l.grant_plan) : null;
      title = `${p?.plan_name ?? "A plan"} for ${l.grant_days} days — on us`;
      body = `Use every ${p?.plan_name ?? ""} feature for ${l.grant_days} days. ${l.after_action === "revert" ? "Then you go back to your current plan." : "When it ends we remind you first, and you can keep going by renewing."}`;
      cta = `Start my ${p?.plan_name ?? ""} plan`;
      Icon = PartyPopper;
    } else if (l.kind === "free_months") {
      const p = l.grant_plan ? await planOnSale(l.grant_plan) : null;
      title = `Your first ${l.free_months} month${Number(l.free_months) === 1 ? "" : "s"} are free`;
      body = `${p ? `${p.plan_name} is free` : "Pick any plan — it's free"} for ${l.free_months} month${Number(l.free_months) === 1 ? "" : "s"}. We remind you before the first payment so there are no surprises.`;
      cta = "Start my free months";
      Icon = PartyPopper;
      if (!p && el?.ok) plans = (await salePlans()).filter((x) => x.plan_id !== "empire" && x.plan_id !== "starter");
    } else {
      const c = l.coupon_id ? await one<{ code: string; title: string; kind: CouponKind; value: number; max_discount: number | null; upgrade_plan: string | null }>("SELECT code, title, kind, value, max_discount, upgrade_plan FROM sky_coupons WHERE id = ? AND deleted_at IS NULL", [l.coupon_id]) : null;
      title = c ? `${describeCoupon(c)} — coupon ${c.code}` : "A coupon for you";
      body = c ? `${c.title}. It's added to your account and applied when you check out.` : "This coupon isn't available any more.";
      cta = "Add it to my account";
      Icon = Tag;
      if (!c) el = { ok: false, error: "This coupon isn't available any more.", reason: "closed" };
    }
  } else if (l) {
    title = l.status === "revoked" ? "This offer was withdrawn" : "This offer is paused";
  }

  return (
    <main className="wrap py-10 sm:py-16">
      <div className="mx-auto max-w-xl rounded-3xl border border-line bg-white p-6 shadow-card sm:p-9" data-offer>
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand"><Icon className="size-7" /></span>
        <p className="eyebrow mt-4 text-brand">{l ? l.label : "Offer link"}</p>
        <h1 className="mt-1 font-display text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        <p className="mt-2 text-[15px] text-muted">{body}</p>

        {l && el?.ok && s && <RedeemForm token={l.token} label={cta} plans={plans} />}
        {l && el && !el.ok && el.reason === "signin" && (
          <div className="mt-6 space-y-2.5">
            <p className="text-[14px] font-medium">Sign in or create your account first — it takes a minute.</p>
            <div className="flex flex-wrap gap-2.5">
              <Link href={signupHref} className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-brand px-6 text-[15px] font-semibold text-white hover:bg-brand-600">Create my account</Link>
              <Link href={loginHref} className="inline-flex h-12 flex-1 items-center justify-center rounded-full border border-line px-6 text-[15px] font-semibold hover:border-ink">I have an account</Link>
            </div>
          </div>
        )}
        {l && el && !el.ok && el.reason !== "signin" && (
          <p role="alert" className="mt-5 rounded-xl bg-sale/10 px-3.5 py-3 text-[14px] font-medium text-sale">
            {el.error}
            {el.reason === "wrong_role" && s && <> <Link href={loginHref} className="underline">Sign in with another account</Link>.</>}
          </p>
        )}
        {l && el?.ok === false && el.reason === "used" && <Link href="/engine/billing" className="mt-4 inline-block text-[14px] font-semibold text-brand">Go to Plan &amp; billing →</Link>}
      </div>
    </main>
  );
}

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exec } from "@/lib/db";
import { env } from "@/lib/env";
import { createSession } from "@/lib/session";
import { createEntrepreneur, findEntrepreneurByEmail, findEntrepreneurByGoogle } from "@/features/accounts/entrepreneurs";
import { createCustomer, findCustomerByEmail, findCustomerByGoogle } from "@/features/accounts/customers";

type GoogleUser = { sub: string; email: string; email_verified?: boolean; name?: string; given_name?: string; family_name?: string; picture?: string };

// Step 2 of Google sign-in: Google sends the user back here with ?code=...
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get("sky_g_state")?.value;
  jar.delete("sky_g_state");
  const state = raw ? (JSON.parse(raw) as { nonce: string; as: "business" | "shop"; next: string }) : null;
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?as=${state?.as ?? "shop"}&error=${reason}`, env.appUrl));

  if (!state || url.searchParams.get("state") !== state.nonce) return fail("google_state");
  const code = url.searchParams.get("code");
  if (!code) return fail("google_cancelled");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.google.clientId,
      client_secret: env.google.clientSecret,
      redirect_uri: `${env.appUrl}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return fail("google_token");
  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${access_token}` } });
  if (!infoRes.ok) return fail("google_profile");
  const g = (await infoRes.json()) as GoogleUser;
  if (!g.email || g.email_verified === false) return fail("google_email");
  const email = g.email.toLowerCase();
  const name = g.name || email.split("@")[0]!;

  if (state.as === "business") {
    let e = (await findEntrepreneurByGoogle(g.sub)) ?? (await findEntrepreneurByEmail(email));
    if (e && !e.google_id) await exec("UPDATE eb_vendor_list SET google_id = ? WHERE id = ?", [g.sub, e.id]);
    const id = e?.id ?? (await createEntrepreneur({ name, email, googleId: g.sub, profileImage: null }));
    await exec("UPDATE eb_vendor_list SET last_login_at = NOW(), email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?", [id]);
    await createSession({ uid: id, role: "entrepreneur", name: e?.name ?? name, email });
  } else {
    const c = (await findCustomerByGoogle(g.sub)) ?? (await findCustomerByEmail(email));
    if (c && !c.google_id) await exec("UPDATE client_list SET google_id = ? WHERE id = ?", [g.sub, c.id]);
    const id = c?.id ?? (await createCustomer({ firstname: g.given_name || name, lastname: g.family_name || "", email, googleId: g.sub, avatar: g.picture }));
    await createSession({ uid: id, role: "customer", name: c ? `${c.firstname} ${c.lastname}`.trim() : name, email });
  }
  const next = state.next.startsWith("/") && !state.next.startsWith("//") ? state.next : "/";
  return NextResponse.redirect(new URL(next, env.appUrl));
}

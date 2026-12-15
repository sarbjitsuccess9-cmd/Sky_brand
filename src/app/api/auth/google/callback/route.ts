import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exec } from "@/lib/db";
import { env } from "@/lib/env";
import { clientIp } from "@/lib/rateLimit";
import { createSession, getSession } from "@/lib/session";
import { parseRole, type PublicRole } from "@/features/auth/userTypes";
import { activeProgramFor } from "@/features/programs/lookup";
import { createFromGoogle, findByEmail, findByGoogle, getAccount, linkGoogle, touchLogin } from "@/features/accounts/registry";

type GoogleUser = { sub: string; email: string; email_verified?: boolean; name?: string; given_name?: string; family_name?: string; picture?: string };

// Step 2 of Google sign-in: Google sends the user back here with ?code=...
// Signed in already as the same type → links Google to that account ("Connect Google" in settings).
// Otherwise: match by Google id, then by email inside that type's table, else create a new account.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get("sky_g_state")?.value;
  jar.delete("sky_g_state");
  let state: { nonce: string; as: PublicRole; next: string } | null = null;
  try {
    const s = raw ? (JSON.parse(raw) as { nonce: string; as: string; next: string }) : null;
    state = s ? { ...s, as: parseRole(s.as) } : null;
  } catch {
    state = null;
  }
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?as=${state?.as ?? "customer"}&error=${reason}`, env.appUrl));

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
  const role = state.as;
  const email = g.email.toLowerCase();
  const name = g.name || email.split("@")[0]!;
  const next = state.next.startsWith("/") && !state.next.startsWith("//") ? state.next : "/";

  // "Connect Google" while signed in: attach to the current account.
  const current = await getSession();
  if (current && current.role === role) {
    const owner = await findByGoogle(role, g.sub);
    if (owner && owner.id !== current.uid) return NextResponse.redirect(new URL(`${next}${next.includes("?") ? "&" : "?"}google=taken`, env.appUrl));
    await linkGoogle(role, current.uid, g.sub);
    return NextResponse.redirect(new URL(next, env.appUrl));
  }

  let account = (await findByGoogle(role, g.sub)) ?? (await findByEmail(role, email));
  if (account && !account.active) return fail("google_blocked");
  if (account && !account.google_id) await linkGoogle(role, account.id, g.sub);
  if (!account) {
    // One program at a time (see src/features/programs).
    const current = role === "pro" ? null : await activeProgramFor(email); // professional partners are not a program
    if (current && current.role !== role) return NextResponse.redirect(new URL(`/login?as=${current.role}&error=google_program`, env.appUrl));
    try {
      const id = await createFromGoogle(role, { sub: g.sub, email, name, givenName: g.given_name, familyName: g.family_name, picture: g.picture });
      account = await getAccount(role, id);
    } catch (err) {
      if (err instanceof Error && err.message === "NO_SHOP_TYPE") return fail("google_vendor_setup");
      throw err;
    }
  }
  if (!account) return fail("google_profile");

  if (role === "entrepreneur") await exec("UPDATE eb_vendor_list SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?", [account.id]);
  if (role === "retailer") await exec("UPDATE b_vendor_list SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?", [account.id]);
  await touchLogin(role, account.id, await clientIp());
  await createSession({ uid: account.id, role, name: account.name || name, email: account.email || email });
  return NextResponse.redirect(new URL(next, env.appUrl));
}

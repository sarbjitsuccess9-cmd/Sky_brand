import "server-only";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { sameOrigin } from "@/lib/origin";
import { currentOwner, designerEnabled, type PdOwner } from "./owner";
import { PdError } from "./service";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Wraps a route handler: signed-in owner required, feature switch respected, PdError → friendly JSON. */
export async function guarded(fn: (o: PdOwner) => Promise<unknown>, status = 200): Promise<NextResponse> {
  try {
    const h = await headers();
    if (!sameOrigin({ headers: h })) return json({ ok: false, error: "Cross-site requests are not allowed." }, 403); // CSRF: these routes act on the signed-in cookie
    const o = await currentOwner();
    if (!o) return json({ ok: false, error: "Please sign in again." }, 401);
    if (!(await designerEnabled())) return json({ ok: false, error: "The PDF designer is switched off for now." }, 403);
    return json({ ok: true, ...(((await fn(o)) as object) ?? {}) }, status);
  } catch (e) {
    if (e instanceof PdError) return json({ ok: false, error: e.message }, e.status);
    console.error("[pdfdesigner]", e);
    return json({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}
export { json };

import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { PROVIDERS, providerKeys, type Provider } from "@/lib/oauth";

/* step 1: send the browser to Google / GitHub */
export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const p = (await params).provider as Provider;
  const base = req.nextUrl.origin;
  const keys = PROVIDERS[p] ? await providerKeys(p) : null;
  if (!keys) return NextResponse.redirect(`${base}/login?error=${encodeURIComponent("This login is not set up yet")}`);
  const state = randomBytes(16).toString("hex");
  const url = new URL(PROVIDERS[p].authorize);
  url.search = new URLSearchParams({ client_id: keys.id, redirect_uri: `${base}/api/auth/${p}/callback`, response_type: "code", scope: PROVIDERS[p].scope, state, ...(p === "google" ? { prompt: "select_account" } : {}) }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("ds_oauth", state, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}

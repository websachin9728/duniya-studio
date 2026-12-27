import { NextResponse, type NextRequest } from "next/server";
import { PROVIDERS, loginOrSignup, profile, providerKeys, type Provider } from "@/lib/oauth";

/* step 2: provider sends the user back with a code */
export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const p = (await params).provider as Provider;
  const base = req.nextUrl.origin;
  const back = (msg: string) => NextResponse.redirect(`${base}/login?error=${encodeURIComponent(msg)}`);
  try {
    const q = req.nextUrl.searchParams;
    if (q.get("error")) return back("Login was cancelled");
    if (!q.get("state") || q.get("state") !== req.cookies.get("ds_oauth")?.value) return back("Login expired, please try again");
    const keys = PROVIDERS[p] ? await providerKeys(p) : null;
    if (!keys) return back("This login is not set up yet");
    const r = await fetch(PROVIDERS[p].token, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: keys.id, client_secret: keys.secret, code: q.get("code") || "", redirect_uri: `${base}/api/auth/${p}/callback`, grant_type: "authorization_code" }),
    });
    const tok = await r.json();
    if (!tok.access_token) return back(tok.error_description || tok.error || "Login failed");
    await loginOrSignup(p, await profile(p, tok.access_token));
    const res = NextResponse.redirect(`${base}/dashboard`);
    res.cookies.delete("ds_oauth");
    return res;
  } catch (e: any) {
    return back(e.message || "Login failed");
  }
}

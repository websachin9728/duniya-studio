import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { logActivity } from "@/lib/db";
import { jsonFetch } from "@/lib/google";
import { githubReady, githubSyncKeys } from "@/lib/services";
import { getSetting, setSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const back = (q: string) => { const r = NextResponse.redirect(new URL(`/settings?${q}`, req.url)); r.cookies.delete("ds_gstate"); return r; };
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return back(`error=${encodeURIComponent("Google: " + p.get("error"))}`);
  if (!p.get("state") || p.get("state") !== req.cookies.get("ds_gstate")?.value) return back("error=Login expired, try again");
  try {
    const j = await jsonFetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        code: p.get("code") || "", client_id: await getSetting(user.id, "google_client_id"), client_secret: await getSetting(user.id, "google_client_secret"),
        redirect_uri: `${req.nextUrl.origin}/api/google/callback`, grant_type: "authorization_code",
      }),
    });
    if (!j.refresh_token) throw new Error("Google sent no refresh token, try again");
    await setSetting(user.id, "google_refresh_token", j.refresh_token);
    await setSetting(user.id, "_google_access", "");
    await setSetting(user.id, "_live_cache", "");
    await logActivity(user.id, "settings", "Google reconnected (YouTube + Drive + playlists)");
    let msg = "google=ok";
    if (await githubReady(user.id)) {
      try { await githubSyncKeys(user.id); msg = "google=ok-synced"; } catch (e: any) { msg = `google=ok&error=${encodeURIComponent("Saved, but GitHub sync failed: " + e.message)}`; }
    }
    return back(msg);
  } catch (e: any) {
    return back(`error=${encodeURIComponent(e.message)}`);
  }
}

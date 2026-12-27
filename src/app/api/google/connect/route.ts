import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { currentUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";
const SCOPES = [
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/drive",
];

/* Connect (or reconnect) YouTube + Drive with the user's own Google client: gives a fresh refresh token. */
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const id = await getSetting(user.id, "google_client_id");
  if (!id) return NextResponse.redirect(new URL("/settings?error=Add the Google client ID and secret first", req.url));
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: id, redirect_uri: `${req.nextUrl.origin}/api/google/callback`, response_type: "code",
    scope: SCOPES.join(" "), access_type: "offline", prompt: "consent", state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("ds_gstate", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}

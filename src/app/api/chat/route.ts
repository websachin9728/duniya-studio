import Anthropic from "@anthropic-ai/sdk";
import { type NextRequest } from "next/server";
import { exec, rows } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { SETTING_DEFS, getSetting, platforms } from "@/lib/settings";
import { nextSlot } from "@/lib/videos";

const SYSTEM = `You are the support assistant inside "Duniya Studio", a web app that uploads videos to the user's Google Drive and posts them automatically to YouTube, Facebook and Instagram at fixed daily slots (10:00, 13:00, 16:00, 20:00 IST). A GitHub Actions job (the "poster") does the posting; the app shows status, uploads, schedule and analytics.

How setup works:
- Google (YouTube + Drive): Google Cloud project → enable YouTube Data API v3 and Google Drive API → OAuth consent screen published "In production" → Desktop client → client ID, client secret, refresh token (starts 1//) → Drive folder ID of the Duniya_Diaries folder.
- Facebook: Business portfolio with the Page → app in developers.facebook.com (Live mode) → System user (Admin) with the Page and app assigned → Generate token (never expires) with pages_show_list, pages_read_engagement, pages_manage_posts → Page ID.
- Instagram: needs an Instagram Business/Creator account linked to the Facebook Page and instagram_basic + instagram_content_publish on the token.
- YouTube uploads through the API stay Private until Google approves the API audit; until then make videos Public in YouTube Studio.
- A video folder needs the video file plus Description_Hashtags.txt (line 1 = title); Thumbnail.jpg is optional (max 2 MB). After 3 failed tries a video is marked Failed; the Retry button on the Videos page resets it.

You get a snapshot of this user's account below. Use it to find the actual cause of their problem and give short numbered steps to fix it, naming the exact page and button in the app (Dashboard, Upload, Videos, Schedule, Analytics, Runs, Activity, Settings, Support). Reply in the user's language and style (Hindi, Hinglish or English). Keep answers short. Never ask for or repeat secret values. If the problem needs a human, tell them to use "Message the admin" on the Support page.`;

async function snapshot(uid: number) {
  const keys: Record<string, boolean> = {};
  for (const k of Object.keys(SETTING_DEFS)) keys[k] = (await getSetting(uid, k)) !== "";
  const live = JSON.parse((await getSetting(uid, "_live_cache")) || "{}");
  const counts = await rows("SELECT status, COUNT(*) n FROM videos WHERE user_id = ? GROUP BY status", [uid]);
  const problems = await rows("SELECT post_date, folder_name, status, fails, error, has_thumbnail, yt_id IS NOT NULL yt, fb_id IS NOT NULL fb FROM videos WHERE user_id = ? AND (fails > 0 OR status IN ('draft','failed','uploading')) ORDER BY post_date LIMIT 15", [uid]);
  const errors = await rows("SELECT message, created_at FROM activity WHERE user_id = ? AND type = 'error' ORDER BY id DESC LIMIT 8", [uid]);
  return JSON.stringify({ keys_filled: keys, platforms_on: await platforms(uid), connection_checks: live.checks ?? "not checked yet", videos_by_status: counts, videos_with_problems: problems, recent_errors: errors, next_slot_utc: await nextSlot(uid), now_utc: new Date().toISOString() });
}

export async function POST(req: NextRequest) {
  if (req.headers.get("x-ds") !== "1") return new Response("Bad request", { status: 403 });
  const user = await currentUser();
  if (!user) return new Response("Please log in", { status: 401 });
  const { message } = await req.json().catch(() => ({}));
  const text = String(message || "").trim().slice(0, 2000);
  if (!text) return new Response("Empty message", { status: 400 });
  const apiKey = (await getSetting(0, "anthropic_api_key")) || undefined;
  if (!apiKey && !process.env.ANTHROPIC_API_KEY) return new Response("The AI assistant is not set up yet. The admin adds the Claude API key in Admin → Settings.", { status: 503 });

  const history = (await rows<{ role: "user" | "assistant"; content: string }>("SELECT role, content FROM chat_messages WHERE user_id = ? ORDER BY id DESC LIMIT 20", [user.id])).reverse();
  await exec("INSERT INTO chat_messages (user_id, role, content) VALUES (?, 'user', ?)", [user.id, text]);

  const client = new Anthropic({ apiKey });
  const stream = client.beta.messages.stream({
    model: "claude-opus-5-6",
    max_tokens: 4000,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [
      ...history,
      { role: "user", content: `<account_snapshot>\n${await snapshot(user.id)}\n</account_snapshot>\n\n${text}` },
    ],
  } as any);

  const enc = new TextEncoder();
  let full = "";
  const body = new ReadableStream({
    async start(ctrl) {
      try {
        for await (const ev of stream as any) {
          if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") {
            full += ev.delta.text;
            ctrl.enqueue(enc.encode(ev.delta.text));
          }
        }
        const final: any = await (stream as any).finalMessage();
        if (final.stop_reason === "refusal") { const m = "\n\nSorry, I can't help with that. Please message the admin."; full += m; ctrl.enqueue(enc.encode(m)); }
      } catch (e: any) {
        const m = e instanceof Anthropic.AuthenticationError ? "The Claude API key is not valid. Ask the admin to check it." : e instanceof Anthropic.RateLimitError ? "The assistant is busy, please try again in a minute." : `The assistant could not answer (${e.message}).`;
        full += m; ctrl.enqueue(enc.encode(m));
      } finally {
        if (full) await exec("INSERT INTO chat_messages (user_id, role, content) VALUES (?, 'assistant', ?)", [user.id, full]).catch(() => {});
        ctrl.close();
      }
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

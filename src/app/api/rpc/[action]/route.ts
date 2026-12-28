import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { exec, logActivity, row, rows } from "@/lib/db";
import { createSession, currentUser, destroySession, type User } from "@/lib/auth";
import { Google } from "@/lib/google";
import { facebookPage, facebookVideoStats, githubDispatch, githubReady, githubRuns, githubSyncKeys, instagramAccount } from "@/lib/services";
import { postNow } from "@/lib/runner";
import { APP_DEFS, PLATFORMS, POSTING_DEFAULTS, SETTING_DEFS, getPosting, getSetting, platformOn, platforms, setSetting, signupOpen } from "@/lib/settings";
import { enabledProviders } from "@/lib/oauth";
import { CATEGORIES, DEFAULT_TOPICS, indiaTrending, topicTrending } from "@/lib/trending";
import { VOLUMES, TXT_NAME, createVideo, driveRoot, isDate, nextSlot, planToday, pushConfig, reschedule, schedule, setVideoOptions, slots, syncFromDrive, takenHours, txtBody, videoFor, type Slot, type Video } from "@/lib/videos";
import { encrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";
const CHUNK = 8 * 1024 * 1024;

type Ctx = { body: any; user: User; ip: string };
class ApiError extends Error { constructor(msg: string, public status = 400) { super(msg); } }
const fail = (msg: string, status = 400): never => { throw new ApiError(msg, status); };
const str = (b: any, k: string, max = 5000) => String(b?.[k] ?? "").trim().slice(0, max);

/* ---------- helpers ---------- */
/* after a settings change: settings onto Drive for the poster, keys onto GitHub. Returns a warning, if any. */
async function afterSettings(uid: number, keys = true) {
  const warn: string[] = [];
  try { await pushConfig(uid); } catch (e: any) { warn.push(`Drive: ${e.message}`); }
  if (keys && (await githubReady(uid))) { try { await githubSyncKeys(uid); } catch (e: any) { warn.push(`GitHub sync: ${e.message}`); } }
  return warn.join(" · ");
}
async function counts(uid: number) {
  const c: Record<string, number> = { draft: 0, uploading: 0, ready: 0, posting: 0, posted: 0, failed: 0 };
  for (const r of await rows<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM videos WHERE user_id = ? GROUP BY status", [uid])) c[r.status] = Number(r.n);
  return c;
}

/* account info from every connected service, cached 10 minutes */
async function liveInfo(uid: number, refresh = false) {
  const cache = JSON.parse((await getSetting(uid, "_live_cache")) || "{}");
  if (!refresh && cache.at > Date.now() / 1000 - 600) return cache;
  const info: any = { at: Math.floor(Date.now() / 1000), checks: {} };
  const g = new Google(uid);
  const tryIt = async (key: string, fn: () => Promise<unknown>) => {
    try { info[key] = await fn(); info.checks[key] = { ok: true }; }
    catch (e: any) { info.checks[key] = { ok: false, error: e.message }; }
  };
  const jobs: Promise<void>[] = [];
  if (await g.ready()) {
    jobs.push(tryIt("drive", () => g.quota()));
    if (await platformOn(uid, "youtube")) jobs.push(tryIt("youtube", () => g.channel()));
  } else info.checks.drive = { ok: false, error: "Google not connected" };
  if ((await platformOn(uid, "facebook")) || (await platformOn(uid, "instagram"))) jobs.push(tryIt("facebook", () => facebookPage(uid)));
  if (await platformOn(uid, "instagram")) jobs.push(tryIt("instagram", () => instagramAccount(uid)));
  if (await githubReady(uid)) jobs.push(tryIt("github", async () => ({ runs: (await githubRuns(uid)).slice(0, 5) })));
  await Promise.all(jobs);
  await setSetting(uid, "_live_cache", JSON.stringify(info));
  return info;
}

/* catches the common copy-paste mistakes before they are saved */
function checkFormat(k: string, v: string): string | null {
  const rules: Record<string, [RegExp, string]> = {
    google_client_id: [/^\d+-[\w]+\.apps\.googleusercontent\.com$/, "should end with .apps.googleusercontent.com"],
    google_client_secret: [/^GOCSPX-[\w-]+$/, "should start with GOCSPX-"],
    google_refresh_token: [/^1\/\/[\w-]+$/, "should start with 1//"],
    drive_root_folder_id: [/^[\w-]{20,}$/, "paste the folder link or the ID after /folders/"],
    fb_token: [/^EAA[\w]+$/, "should start with EAA (no spaces)"],
    fb_page_id: [/^\d{6,}$/, "should be only digits"],
    ig_user_id: [/^\d{6,}$/, "should be only digits"],
    github_repo: [/^[\w.-]+\/[\w.-]+$/, "should look like owner/repo"],
    github_token: [/^(github_pat_|ghp_)[\w]+$/, "should start with github_pat_ or ghp_"],
  };
  const r = rules[k];
  return r && !r[0].test(v) ? r[1] : null;
}

/* ---------- actions that need no login ---------- */
const PUBLIC: Record<string, (b: any, ip: string) => Promise<unknown>> = {
  async "auth.state"() {
    const hasUsers = Boolean(await row("SELECT id FROM users LIMIT 1"));
    return { user: await currentUser(), has_users: hasUsers, signup_open: await signupOpen(hasUsers), providers: await enabledProviders(), site_name: (await getSetting(0, "site_name")) || "Duniya Studio" };
  },
  async "auth.signup"(b) {
    const hasUsers = Boolean(await row("SELECT id FROM users LIMIT 1"));
    if (!(await signupOpen(hasUsers))) fail("Sign-ups are closed. Ask the admin for an account.");
    const name = str(b, "name", 100), email = str(b, "email", 190).toLowerCase(), pw = String(b.password || "");
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Enter your name and a valid email");
    if (pw.length < 8) fail("Password must be at least 8 characters");
    if (await row("SELECT id FROM users WHERE email = ?", [email])) fail("This email already has an account. Please log in.");
    const role = hasUsers ? "user" : "admin";
    const r = await exec("INSERT INTO users (name, email, password_hash, role, last_login_at) VALUES (?, ?, ?, ?, NOW())", [name, email, await bcrypt.hash(pw, 12), role]);
    await createSession(r.insertId, b.remember !== false);
    await logActivity(r.insertId, "account", `Account created (${role})`);
    return {};
  },
  async "auth.login"(b, ip) {
    const tries = await row<{ c: number }>("SELECT COUNT(*) c FROM login_attempts WHERE ip = ? AND success = 0 AND created_at > NOW() - INTERVAL 15 MINUTE", [ip]);
    if (Number(tries?.c) >= 8) fail("Too many wrong attempts. Try again in 15 minutes.", 429);
    const u = await row<{ id: number; password_hash: string | null; provider: string; is_active: number }>("SELECT id, password_hash, provider, is_active FROM users WHERE email = ?", [str(b, "email", 190).toLowerCase()]);
    if (u && !u.password_hash) fail(`This account uses ${u.provider === "github" ? "GitHub" : "Google"} login. Use that button.`);
    const ok = Boolean(u && (await bcrypt.compare(String(b.password || ""), u.password_hash!)));
    await exec("INSERT INTO login_attempts (ip, success) VALUES (?, ?)", [ip, ok ? 1 : 0]);
    if (!ok || !u) fail("Wrong email or password");
    if (!u!.is_active) fail("This account is disabled");
    await exec("UPDATE users SET last_login_at = NOW() WHERE id = ?", [u!.id]);
    await createSession(u!.id, Boolean(b.remember));
    return {};
  },
  async "auth.logout"() { await destroySession(); return {}; },
};

/* ---------- actions for signed-in users ---------- */
const PRIVATE: Record<string, (c: Ctx) => Promise<unknown>> = {
  async dashboard({ user, body }) {
    const uid = user.id;
    const g = new Google(uid);
    let sync: unknown = null;
    const configured = (await g.ready()) && Boolean(await getSetting(uid, "drive_root_folder_id"));
    if (configured && Number(await getSetting(uid, "_last_sync")) < Date.now() / 1000 - 300) {
      try { sync = await syncFromDrive(uid); } catch (e: any) { sync = { error: e.message }; }
    }
    const today = await row<{ n: number }>("SELECT COUNT(*) n FROM videos WHERE user_id = ? AND status = 'posted' AND DATE(posted_at) = CURDATE()", [uid]);
    const week = await rows<{ d: string; n: number }>("SELECT DATE(posted_at) d, COUNT(*) n FROM videos WHERE user_id = ? AND status = 'posted' AND posted_at > NOW() - INTERVAL 14 DAY GROUP BY d ORDER BY d", [uid]);
    return {
      counts: await counts(uid), today: Number(today?.n || 0), week, next_slot: await nextSlot(uid), slots: (await planToday(uid)).hours, plan: await planToday(uid),
      schedule: (await schedule(uid)).slice(0, 10),
      activity: await rows("SELECT type, message, created_at FROM activity WHERE user_id = ? ORDER BY id DESC LIMIT 12", [uid]),
      live: configured ? await liveInfo(uid, Boolean(body.refresh)) : null,
      platforms: await platforms(uid), configured, sync, last_sync: Number(await getSetting(uid, "_last_sync")),
    };
  },

  async sync({ user }) {
    const r = await syncFromDrive(user.id);
    if (r.added || r.removed) await logActivity(user.id, "sync", `Synced with Drive: ${r.total} videos (${r.added} new, ${r.removed} removed)`);
    return r;
  },

  async "videos.list"({ user, body }) {
    const where = ["user_id = ?"]; const p: unknown[] = [user.id];
    const st = str(body, "status", 20);
    if (st && st !== "all") { where.push("status = ?"); p.push(st); }
    const s = str(body, "search", 100);
    if (s) { where.push("(title LIKE ? OR description LIKE ?)"); p.push(`%${s}%`, `%${s}%`); }
    const order = st === "posted" ? "posted_at DESC" : "post_date, position, id";
    const list = await rows<Video & { eta?: string | null }>(`SELECT * FROM videos WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT 500`, p);
    const map = await slots(user.id, 60);
    for (const v of list as (Video & { eta?: string | null; slot?: Slot | null })[]) { const sl = map.get(v.id) ?? null; v.slot = sl; v.eta = sl?.state === "scheduled" ? sl.at : null; }
    /* in posting order: by the time each video goes out (or went out) */
    if (st !== "posted") {
      const key = (v: Video & { slot?: Slot | null }) => (v.status === "posted" ? String(v.posted_at ?? "") : v.slot?.at ?? `${v.post_date}T99`) + String(v.position).padStart(3, "0");
      (list as (Video & { slot?: Slot | null })[]).sort((a, b) => key(a).localeCompare(key(b)));
    }
    return { videos: list, counts: await counts(user.id), platforms: await platforms(user.id), posting: await getPosting(user.id), github: await githubReady(user.id) };
  },

  async "videos.create"({ user, body }) {
    const pos = body.position ? Math.max(1, Number(body.position)) : undefined;
    return { video: await createVideo(user.id, str(body, "date", 10), str(body, "title", 300), str(body, "description", 5000), pos) };
  },

  async "videos.update"({ user, body }) {
    const v = await videoFor(user.id, Number(body.id));
    if (v.status === "posted") fail("Already posted, it cannot be changed");
    const g = new Google(user.id);
    const title = str(body, "title", 300) || v.title;
    const desc = "description" in body ? str(body, "description") : v.description || "";
    const date = str(body, "date", 10) || v.post_date;
    const pos = body.position ? Math.max(1, Number(body.position)) : v.position;
    const body2 = txtBody(title, desc);
    if (body2 !== (v.description || "") || title !== v.title) await g.putText(v.drive_folder_id!, TXT_NAME, body2);
    let name = v.folder_name;
    if (pos !== v.position) { name = `${String(pos).padStart(2, "0")}_${v.folder_name.replace(/^\d+_/, "")}`; await g.rename(v.drive_folder_id!, name); }
    if (date !== v.post_date) {
      if (!isDate(date)) fail("Bad date");
      const from = (await g.parents(v.drive_folder_id!))[0];
      await g.move(v.drive_folder_id!, from, await g.folder(date, await driveRoot(user.id)));
    }
    await exec("UPDATE videos SET title = ?, description = ?, post_date = ?, position = ?, folder_name = ? WHERE id = ?", [title, body2, date, pos, name, v.id]);
    if (["playlist", "yt_privacy", "fb_format", "skip", "vid_vol"].some((k) => k in body)) {
      await setVideoOptions(user.id, v, { playlist: body.playlist, yt_privacy: body.yt_privacy, fb_format: body.fb_format, skip: Array.isArray(body.skip) ? body.skip : undefined, vid_vol: body.vid_vol });
    }
    await logActivity(user.id, "edited", `Edited: ${title}`, v.id);
    return { video: await videoFor(user.id, v.id) };
  },

  async "videos.audio.remove"({ user, body }) {
    const v = await videoFor(user.id, Number(body.id));
    if (v.status === "posted") fail("Already posted");
    const g = new Google(user.id);
    for (const f of await g.list(v.drive_folder_id!)) if (f.mimeType.startsWith("audio/")) await g.remove(f.id);
    await exec("UPDATE videos SET audio_name = NULL WHERE id = ?", [v.id]);
    await logActivity(user.id, "edited", `Removed background audio: ${v.title}`, v.id);
    return { video: await videoFor(user.id, v.id) };
  },

  async "videos.delete"({ user, body }) {
    const v = await videoFor(user.id, Number(body.id));
    if (v.drive_folder_id) await new Google(user.id).remove(v.drive_folder_id);
    await exec("DELETE FROM videos WHERE id = ?", [v.id]);
    await exec("DELETE FROM upload_sessions WHERE video_id = ?", [v.id]);
    await logActivity(user.id, "deleted", `Deleted: ${v.title}`);
    return {};
  },

  async "videos.postnow"({ user, body }) {
    const v = await videoFor(user.id, Number(body.id));
    if (v.status === "posted") fail("Already posted");
    if (v.status === "posting") fail("It is being posted right now");
    if (v.status !== "ready" && v.status !== "failed") fail("Upload the video and its description first");
    if (v.status === "failed") await new Google(user.id).setProps(v.drive_folder_id!, { fails: "0" });
    return { via: await postNow(user.id, v) };
  },

  async "videos.reschedule"({ user, body }) {
    const date = body.date ? str(body, "date", 10) : null;
    await reschedule(user.id, Number(body.id), date, date ? Number(body.hour) : null);
    return {};
  },

  async "videos.taken"({ user, body }) {
    const date = str(body, "date", 10);
    if (!isDate(date)) fail("Pick a valid date");
    return { taken: await takenHours(user.id, date), hourNow: new Date(Date.now() + 5.5 * 3600e3).getUTCHours(), today: new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10) };
  },

  async "videos.retry"({ user, body }) {
    const v = await videoFor(user.id, Number(body.id));
    await new Google(user.id).setProps(v.drive_folder_id!, { fails: "0" });
    await exec("UPDATE videos SET fails = 0, status = IF(video_name IS NULL, 'draft', 'ready') WHERE id = ?", [v.id]);
    await logActivity(user.id, "edited", `Retry enabled: ${v.title}`, v.id);
    return {};
  },

  /* browser -> 8 MB chunks -> /api/upload/<session> -> Google */
  async "upload.start"({ user, body }) {
    const v = await videoFor(user.id, Number(body.video_id));
    const kind = str(body, "kind", 10), size = Number(body.size || 0), mime = str(body, "mime", 100) || "application/octet-stream";
    if (!["video", "thumb", "audio"].includes(kind) || size <= 0) fail("Bad file");
    if (kind === "audio" && !mime.startsWith("audio/")) fail("That is not an audio file (use MP3, M4A or WAV)");
    if (kind === "audio" && size > 50 * 1024 * 1024) fail("Audio max 50 MB");
    if (kind === "audio" && v.status === "posted") fail("Already posted");
    if (kind === "video" && !mime.startsWith("video/")) fail("That is not a video file");
    if (kind === "thumb" && !["image/jpeg", "image/png"].includes(mime)) fail("Thumbnail must be JPG or PNG");
    if (kind === "thumb" && size > 2 * 1024 * 1024) fail("Thumbnail max 2 MB (YouTube limit)");
    const ext = (str(body, "name", 200).match(/\.(mp3|m4a|aac|wav)$/i)?.[1] || "mp3").toLowerCase();
    const name = kind === "thumb" ? `Thumbnail.${mime === "image/png" ? "png" : "jpg"}` : kind === "audio" ? `Audio.${ext}` : str(body, "name", 200).replace(/[^\w.\-]+/gu, "_") || "video.mp4";
    const g = new Google(user.id);
    for (const f of await g.list(v.drive_folder_id!)) {
      if ((kind === "video" && f.mimeType.startsWith("video/")) || (kind === "thumb" && f.mimeType.startsWith("image/")) || (kind === "audio" && f.mimeType.startsWith("audio/"))) await g.remove(f.id);
    }
    const url = await g.startUpload(v.drive_folder_id!, name, mime, size);
    await exec("UPDATE upload_sessions SET status = 'replaced' WHERE video_id = ? AND kind = ? AND status = 'open'", [v.id, kind]);
    const r = await exec("INSERT INTO upload_sessions (user_id, video_id, kind, file_name, mime, size, session_url) VALUES (?, ?, ?, ?, ?, ?, ?)", [user.id, v.id, kind, name, mime, size, encrypt(url)]);
    if (kind === "video") await exec("UPDATE videos SET status = 'uploading', video_name = ?, video_size = ? WHERE id = ?", [name, size, v.id]);
    return { session: r.insertId, chunk: CHUNK };
  },

  async schedule({ user }) {
    return {
      slots: (await planToday(user.id)).hours, plan: await planToday(user.id), schedule: await schedule(user.id, 45),
      days: await rows("SELECT post_date d, COUNT(*) n, SUM(status = 'posted') posted, SUM(status = 'ready') ready, SUM(status IN ('draft','uploading')) pending FROM videos WHERE user_id = ? GROUP BY post_date", [user.id]),
    };
  },

  async analytics({ user, body }) {
    const uid = user.id;
    const posted = await rows<Video>("SELECT * FROM videos WHERE user_id = ? AND status = 'posted' ORDER BY posted_at DESC LIMIT 200", [uid]);
    const g = new Google(uid);
    const errors: string[] = [];
    let yt: Record<string, any> = {}, fb: Record<string, any> = {};
    /* fresh numbers at most every 30 minutes, kept daily in video_stats for trends */
    const fresh = Boolean(body.refresh) || Number(await getSetting(uid, "_stats_at")) < Date.now() / 1000 - 1800;
    if (fresh) {
      if ((await g.ready()) && (await platformOn(uid, "youtube"))) { try { yt = await g.videoStats(posted.map((p) => p.yt_id!).filter(Boolean)); } catch (e: any) { errors.push(`YouTube: ${e.message}`); } }
      if (await platformOn(uid, "facebook")) { try { fb = await facebookVideoStats(uid, posted.map((p) => p.fb_id!).filter(Boolean)); } catch (e: any) { errors.push(`Facebook: ${e.message}`); } }
      for (const p of posted) {
        const save = (platform: string, s?: { views: number; likes: number; comments: number }) =>
          s && exec("INSERT INTO video_stats (video_id, platform, views, likes, comments, captured_on) VALUES (?, ?, ?, ?, ?, CURDATE()) ON DUPLICATE KEY UPDATE views = VALUES(views), likes = VALUES(likes), comments = VALUES(comments)", [p.id, platform, s.views, s.likes, s.comments]);
        await save("youtube", p.yt_id ? yt[p.yt_id] : undefined);
        await save("facebook", p.fb_id ? fb[p.fb_id] : undefined);
      }
      await setSetting(uid, "_stats_at", String(Math.floor(Date.now() / 1000)));
    }
    const latest = await rows<{ video_id: number; platform: string; views: number; likes: number; comments: number }>(
      `SELECT s.video_id, s.platform, s.views, s.likes, s.comments FROM video_stats s JOIN videos v ON v.id = s.video_id
       WHERE v.user_id = ? AND s.captured_on = (SELECT MAX(captured_on) FROM video_stats s2 WHERE s2.video_id = s.video_id AND s2.platform = s.platform)`, [uid]);
    const trend = await rows<{ d: string; platform: string; views: number }>(
      `SELECT s.captured_on d, s.platform, SUM(s.views) views FROM video_stats s JOIN videos v ON v.id = s.video_id
       WHERE v.user_id = ? AND s.captured_on > CURDATE() - INTERVAL 30 DAY GROUP BY s.captured_on, s.platform ORDER BY d`, [uid]);
    const perDay = await rows("SELECT DATE(posted_at) d, COUNT(*) n FROM videos WHERE user_id = ? AND status = 'posted' AND posted_at > NOW() - INTERVAL 30 DAY GROUP BY d ORDER BY d", [uid]);
    const platform = { youtube: posted.filter((p) => p.yt_id).length, facebook: posted.filter((p) => p.fb_id).length, instagram: posted.filter((p) => p.ig_id).length };
    const privacy: Record<string, string> = {};
    for (const [id, s] of Object.entries(yt)) privacy[id] = s.privacy;
    return { posted, latest, trend, per_day: perDay, platform, privacy, errors, live: (await g.ready()) ? await liveInfo(uid) : null };
  },

  async activity({ user }) {
    return { activity: await rows("SELECT id, type, message, created_at FROM activity WHERE user_id = ? ORDER BY id DESC LIMIT 300", [user.id]) };
  },

  /* ---------- settings ---------- */
  async "settings.get"({ user }) {
    const out: Record<string, any> = {};
    for (const [k, d] of Object.entries(SETTING_DEFS)) {
      const v = await getSetting(user.id, k);
      out[k] = { ...d, set: v !== "", value: d.secret ? (v ? "••••••••" + v.slice(-4) : "") : v };
    }
    return { settings: out, platforms: await platforms(user.id), slots: (await planToday(user.id)).hours, posting: await getPosting(user.id), github: await githubReady(user.id), user, signup_open: (await getSetting(0, "allow_signup")) !== "0" };
  },
  async "settings.save"({ user, body }) {
    const clean: Record<string, string> = {};
    for (const [k, d] of Object.entries(SETTING_DEFS)) {
      if (!(k in body)) continue;
      let v = String(body[k] ?? "").trim();
      if (d.secret && v.startsWith("••")) continue;
      if (k === "drive_root_folder_id") v = /folders\/([\w-]+)/.exec(v)?.[1] ?? v; /* a pasted folder link works too */
      const err = v && checkFormat(k, v);
      if (err) fail(`${d.label}: ${err}`);
      clean[k] = v;
    }
    for (const [k, v] of Object.entries(clean)) await setSetting(user.id, k, v);
    for (const p of Object.keys(PLATFORMS)) if (`enable_${p}` in body) await setSetting(user.id, `enable_${p}`, body[`enable_${p}`] ? "1" : "0");
    await setSetting(user.id, "_live_cache", "");
    await setSetting(user.id, "_google_access", "");
    await logActivity(user.id, "settings", "Settings updated");
    return { warning: await afterSettings(user.id) };
  },
  async "posting.save"({ user, body }) {
    const HOUR = /^(09|1\d|2[0-2]):00$/;
    const slots = [...new Set(String(body.slots ?? "").split(",").map((s) => s.trim()).filter((s) => HOUR.test(s)))].sort();
    const mode = body.mode === "fixed" ? "fixed" : "auto";
    if (mode === "fixed" && !slots.length) fail("Pick at least one posting time");
    const win = (w: unknown) => { const [a, b] = String(w ?? "").split("-").map(Number); return a >= 9 && b <= 22 && a <= b ? `${a}-${b}` : ""; };
    const window = win(body.window) || POSTING_DEFAULTS.window;
    let special: any[] = [];
    try { special = JSON.parse(String(body.special || "[]")); } catch { fail("Bad special days"); }
    if (!Array.isArray(special) || special.length > 10) fail("Up to 10 special days");
    special = special.map((x: any, i: number) => {
      const from = String(x.from || ""), to = String(x.to || x.from || "");
      if (!isDate(from) || !isDate(to) || to < from) fail(`Special day ${i + 1}: pick a valid date (and end date)`);
      if (x.mode === "fixed") {
        const hours = String(x.hours || "").split(",").map(Number).filter((h) => h >= 9 && h <= 22);
        if (!hours.length) fail(`Special day ${i + 1}: pick at least one time`);
        return { from, to, mode: "fixed", hours: [...new Set(hours)].sort((a, b) => a - b).join(",") };
      }
      return { from, to, mode: "auto", win: win(x.win) || window };
    }).sort((a, b) => a.from.localeCompare(b.from));
    const v: Record<string, string> = {
      mode, window, special: JSON.stringify(special),
      slots: slots.length ? slots.join(",") : POSTING_DEFAULTS.slots,
      yt_privacy: ["public", "unlisted", "private"].includes(body.yt_privacy) ? body.yt_privacy : POSTING_DEFAULTS.yt_privacy,
      yt_category: /^\d{1,3}$/.test(String(body.yt_category)) ? String(body.yt_category) : POSTING_DEFAULTS.yt_category,
      yt_playlist: str(body, "yt_playlist", 100),
      fb_format: ["auto", "reel", "video"].includes(body.fb_format) ? body.fb_format : POSTING_DEFAULTS.fb_format,
      vid_vol: VOLUMES.includes(Number(body.vid_vol)) ? String(Number(body.vid_vol)) : POSTING_DEFAULTS.vid_vol,
      ai: body.ai === "0" ? "0" : "1",
    };
    for (const [k, x] of Object.entries(v)) await setSetting(user.id, `post_${k}`, x);
    await logActivity(user.id, "settings", `Posting settings saved (${mode === "auto" ? `auto, ${window.replace("-", ":00 to ")}:00` : `times ${v.slots}`}${special.length ? `, ${special.length} special day(s)` : ""})`);
    return { warning: await afterSettings(user.id, false) };
  },
  async trending({ user, body }) {
    const kind = body.kind === "topic" ? "topic" : "india";
    const refresh = Boolean(body.refresh);
    const topics = JSON.parse((await getSetting(user.id, "trend_topics")) || "null") ?? DEFAULT_TOPICS;
    try {
      if (kind === "india") {
        const cat = CATEGORIES.some(([id]) => id === String(body.category)) ? String(body.category) : "0";
        return { topics, result: await indiaTrending(user.id, cat, refresh) };
      }
      const topic = str(body, "topic", 80) || topics[0] || "Hanuman";
      const days = [1, 3, 7, 30].includes(Number(body.days)) ? Number(body.days) : 7;
      return { topics, result: await topicTrending(user.id, topic, days, refresh) };
    } catch (e: any) {
      fail(/quota/i.test(e.message) ? "YouTube's daily limit is used up. Try again tomorrow (cached results still show)." : /not connected|refresh token|invalid_grant/i.test(e.message) ? "Connect Google in Settings first" : e.message);
    }
  },
  async "trending.topics"({ user, body }) {
    const list = Array.isArray(body.topics) ? [...new Set(body.topics.map((t: unknown) => String(t).trim().slice(0, 40)).filter(Boolean))].slice(0, 15) : [];
    await setSetting(user.id, "trend_topics", JSON.stringify(list));
    return { topics: list };
  },
  async "yt.playlists"({ user }) {
    try {
      const g = new Google(user.id);
      const [list, can] = await Promise.all([g.playlists(), g.canManagePlaylists()]);
      return { playlists: list, error: can ? undefined : "reconnect" };
    }
    catch (e: any) { return { playlists: [], error: /insufficient|scope|403/i.test(e.message) ? "reconnect" : e.message }; }
  },
  async "github.sync"({ user }) {
    return { synced: await githubSyncKeys(user.id) };
  },
  async "settings.test"({ user }) { return { live: await liveInfo(user.id, true) }; },
  async "settings.reveal"({ user, body }) {
    if (!SETTING_DEFS[str(body, "name", 60)]) fail("Unknown setting");
    const u = await row<{ password_hash: string | null }>("SELECT password_hash FROM users WHERE id = ?", [user.id]);
    if (!u!.password_hash) fail("Set a password first (Settings → Change password)");
    if (!(await bcrypt.compare(String(body.password || ""), u!.password_hash!))) fail("Wrong password");
    return { value: await getSetting(user.id, str(body, "name", 60)) };
  },
  async "account.password"({ user, body }) {
    const u = await row<{ password_hash: string | null }>("SELECT password_hash FROM users WHERE id = ?", [user.id]);
    if (u!.password_hash && !(await bcrypt.compare(String(body.current || ""), u!.password_hash))) fail("Current password is wrong");
    if (String(body.new || "").length < 8) fail("New password must be at least 8 characters");
    await exec("UPDATE users SET password_hash = ? WHERE id = ?", [await bcrypt.hash(String(body.new), 12), user.id]);
    await logActivity(user.id, "account", "Password changed");
    return {};
  },

  /* ---------- GitHub runner ---------- */
  async "runs.list"({ user }) {
    if (!(await githubReady(user.id))) return { ready: false, runs: [] };
    return { ready: true, runs: await githubRuns(user.id) };
  },
  async "runs.dispatch"({ user, body }) {
    await githubDispatch(user.id, Boolean(body.dry_run));
    await logActivity(user.id, "run", body.dry_run ? "Started a dry run" : "Started Post now");
    return {};
  },

  /* ---------- support ---------- */
  async "support.list"({ user }) {
    return {
      messages: await rows("SELECT id, message, reply, status, created_at, replied_at FROM support_messages WHERE user_id = ? ORDER BY id DESC LIMIT 50", [user.id]),
      chat: await rows("SELECT role, content FROM chat_messages WHERE user_id = ? ORDER BY id DESC LIMIT 40", [user.id]).then((r) => r.reverse()),
      ai: Boolean(await getSetting(0, "anthropic_api_key")) || Boolean(process.env.ANTHROPIC_API_KEY),
    };
  },
  async "support.send"({ user, body }) {
    const m = str(body, "message", 3000);
    if (m.length < 5) fail("Write a bit more so the admin can help");
    await exec("INSERT INTO support_messages (user_id, message) VALUES (?, ?)", [user.id, m]);
    await logActivity(user.id, "support", "Sent a message to support");
    return {};
  },
  async "chat.clear"({ user }) {
    await exec("DELETE FROM chat_messages WHERE user_id = ?", [user.id]);
    return {};
  },

  /* ---------- admin ---------- */
  async "admin.overview"({ user }) {
    if (user.role !== "admin") fail("Admins only", 403);
    const one = async (sql: string) => Number(Object.values((await row(sql)) || { n: 0 })[0] || 0);
    return {
      users: await one("SELECT COUNT(*) FROM users"),
      new_7d: await one("SELECT COUNT(*) FROM users WHERE created_at > NOW() - INTERVAL 7 DAY"),
      active_7d: await one("SELECT COUNT(*) FROM users WHERE last_seen_at > NOW() - INTERVAL 7 DAY"),
      videos: await one("SELECT COUNT(*) FROM videos"),
      posted: await one("SELECT COUNT(*) FROM videos WHERE status = 'posted'"),
      failed: await one("SELECT COUNT(*) FROM videos WHERE status = 'failed'"),
      open_support: await one("SELECT COUNT(*) FROM support_messages WHERE status = 'open'"),
      signups: await rows("SELECT DATE(created_at) d, COUNT(*) n FROM users WHERE created_at > NOW() - INTERVAL 30 DAY GROUP BY d ORDER BY d"),
      platforms: {
        youtube: await one("SELECT COUNT(*) FROM videos WHERE yt_id IS NOT NULL"),
        facebook: await one("SELECT COUNT(*) FROM videos WHERE fb_id IS NOT NULL"),
        instagram: await one("SELECT COUNT(*) FROM videos WHERE ig_id IS NOT NULL"),
      },
    };
  },
  async "admin.support"({ user }) {
    if (user.role !== "admin") fail("Admins only", 403);
    return { messages: await rows("SELECT s.*, u.name, u.email FROM support_messages s JOIN users u ON u.id = s.user_id ORDER BY s.status = 'open' DESC, s.id DESC LIMIT 200") };
  },
  async "admin.reply"({ user, body }) {
    if (user.role !== "admin") fail("Admins only", 403);
    const reply = str(body, "reply", 3000);
    await exec("UPDATE support_messages SET reply = IF(? = '', reply, ?), status = ?, replied_at = IF(? = '', replied_at, NOW()) WHERE id = ?", [reply, reply, body.close ? "closed" : reply ? "answered" : "open", reply, Number(body.id)]);
    return {};
  },
  async "admin.settings"({ user }) {
    if (user.role !== "admin") fail("Admins only", 403);
    const out: Record<string, any> = {};
    for (const [k, d] of Object.entries(APP_DEFS)) {
      const v = await getSetting(0, k);
      out[k] = { ...d, set: v !== "", value: d.secret ? (v ? "••••••••" + v.slice(-4) : "") : v };
    }
    return { settings: out };
  },
  async "admin.settings.save"({ user, body }) {
    if (user.role !== "admin") fail("Admins only", 403);
    for (const [k, d] of Object.entries(APP_DEFS)) {
      if (!(k in body)) continue;
      const v = String(body[k] ?? "").trim();
      if (d.secret && v.startsWith("••")) continue;
      if (k === "anthropic_api_key" && v && !v.startsWith("sk-ant-")) fail("Claude API key should start with sk-ant-");
      if (k === "login_google_id" && v && !v.endsWith(".apps.googleusercontent.com")) fail("Google client ID should end with .apps.googleusercontent.com");
      await setSetting(0, k, v);
    }
    return {};
  },
  async "admin.users"({ user }) {
    if (user.role !== "admin") fail("Admins only", 403);
    return {
      users: await rows(`SELECT u.id, u.name, u.email, u.role, u.is_active, u.last_login_at, u.created_at, u.last_seen_at, u.provider, u.plan, u.avatar_url,
        (SELECT GROUP_CONCAT(REPLACE(s.name, 'enable_', '')) FROM settings s WHERE s.user_id = u.id AND s.name LIKE 'enable\\_%' AND s.value = '0') off_platforms,
        (SELECT COUNT(*) FROM settings s WHERE s.user_id = u.id AND s.name IN ('google_refresh_token','fb_token') AND s.value <> '') connected,
        (SELECT COUNT(*) FROM videos v WHERE v.user_id = u.id) videos, (SELECT COUNT(*) FROM videos v WHERE v.user_id = u.id AND v.status = 'posted') posted
        FROM users u ORDER BY u.id`),
      signup_open: (await getSetting(0, "allow_signup")) !== "0",
    };
  },
  async "admin.user"({ user, body }) {
    if (user.role !== "admin") fail("Admins only", 403);
    const id = Number(body.id);
    if (id === user.id) fail("You cannot change your own account here");
    if ("is_active" in body) await exec("UPDATE users SET is_active = ? WHERE id = ?", [body.is_active ? 1 : 0, id]);
    if (["admin", "user"].includes(body.role)) await exec("UPDATE users SET role = ? WHERE id = ?", [body.role, id]);
    if (["free", "pro"].includes(body.plan)) await exec("UPDATE users SET plan = ? WHERE id = ?", [body.plan, id]);
    return {};
  },
  async "admin.signup"({ user, body }) {
    if (user.role !== "admin") fail("Admins only", 403);
    await setSetting(0, "allow_signup", body.open ? "1" : "0");
    return {};
  },
};

export async function POST(req: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  try {
    /* custom header = only our own pages can call (other sites would need CORS) */
    if (req.headers.get("x-ds") !== "1") fail("Bad request", 403);
    const body = await req.json().catch(() => ({}));
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    if (PUBLIC[action]) return NextResponse.json({ ok: true, ...(await PUBLIC[action](body, ip) as object) });
    const user = await currentUser();
    if (!user) fail("Please log in", 401);
    if (!PRIVATE[action]) fail("Unknown action", 404);
    return NextResponse.json({ ok: true, ...(await PRIVATE[action]({ body, user: user!, ip }) as object) });
  } catch (e: any) {
    const status = e instanceof ApiError ? e.status : e.status || 500;
    if (status >= 500) console.error(`[api ${action}]`, e);
    return NextResponse.json({ ok: false, error: e.message || "Something went wrong" }, { status });
  }
}

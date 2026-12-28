import { exec, logActivity, row, rows } from "./db";
import { FOLDER_MIME, Google, type DriveFile } from "./google";
import { PLATFORMS, getPosting, getSetting, platformOn, setSetting, type Platform, type Posting } from "./settings";
import { assignDay, hoursFor, ruleFor, specialsToProps, type Special } from "./plan";

export const TXT_NAME = "Description_Hashtags.txt";
export type Status = "draft" | "uploading" | "ready" | "posting" | "posted" | "failed";
export type Video = {
  id: number; user_id: number; post_date: string; position: number; folder_name: string; title: string; description: string | null;
  status: Status; drive_folder_id: string | null; video_name: string | null; video_size: number | null; has_thumbnail: number;
  yt_id: string | null; fb_id: string | null; ig_id: string | null; fails: number; error: string | null; posted_at: string | null; updated_at: string; created_at: string;
  width: number | null; height: number | null; duration: number | null; playlist: string | null; yt_privacy: string | null; fb_format: string | null; skip: string | null;
  audio_name: string | null; vid_vol: number | null; manual: number; at_date: string | null; at_hour: number | null; stage: string | null; posting_since: number | null;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (s: string) => DATE_RE.test(s);

export function slug(s: string) {
  return s.replace(/[^\p{L}\p{M}\p{N}]+/gu, "_").slice(0, 60).replace(/^_+|_+$/g, "") || "Video";
}
export const folderName = (position: number, label: string) => `${String(position).padStart(2, "0")}_${slug(label)}`;
export const titleFromFolder = (name: string) => name.replace(/^\d+[\s._-]+/, "").replace(/_/g, " ").trim();

/* The poster uses line 1 as the title and the whole file as the description. */
export function txtBody(title: string, description: string) {
  title = title.trim();
  description = description.trim();
  if (!description) return title;
  return description.startsWith(title) ? description : `${title}\n\n${description}`;
}
export function splitTxt(text: string): [string, string] {
  const t = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  return [t.split("\n")[0].trim(), t];
}

export async function driveRoot(userId: number) {
  const root = await getSetting(userId, "drive_root_folder_id");
  if (!root) throw new Error("Drive folder ID not set (Settings)");
  return root;
}

/* Brings the videos table in line with Drive (the source of truth the poster uses). */
export async function syncFromDrive(userId: number) {
  const g = new Google(userId);
  const root = await driveRoot(userId);
  const rootItems = await g.list(root);
  const uploadedId = rootItems.find((f) => f.mimeType === FOLDER_MIME && f.name === "Uploaded")?.id ?? (await g.createFolder("Uploaded", root));
  const existing = new Map<string, Video>();
  for (const v of await rows<Video>("SELECT * FROM videos WHERE user_id = ?", [userId])) if (v.drive_folder_id) existing.set(v.drive_folder_id, v);
  const uploading = new Set((await rows<{ video_id: number }>("SELECT DISTINCT video_id FROM upload_sessions WHERE user_id = ? AND status = 'open' AND updated_at > NOW() - INTERVAL 1 DAY", [userId])).map((r) => r.video_id));
  const seen = new Set<string>();
  let added = 0;

  const handle = async (item: DriveFile, date: string, posted: boolean) => {
    seen.add(item.id);
    const p = item.appProperties ?? {};
    const old = existing.get(item.id);
    const files = await g.list(item.id);
    const video = files.find((f) => f.mimeType.startsWith("video/") && Number(f.size || 0) > 0);
    const txt = files.find((f) => /\.txt$/i.test(f.name));
    const thumb = files.some((f) => /^image\/(jpeg|png)$/.test(f.mimeType));
    const audio = files.find((f) => f.mimeType.startsWith("audio/") && Number(f.size || 0) > 0);
    const extra = [audio?.name ?? null, p.vid_vol != null && p.vid_vol !== "" ? Number(p.vid_vol) : null];
    let title = old?.title ?? "";
    let desc = old?.description ?? "";
    if (!old && txt) [title, desc] = splitTxt(await g.downloadText(txt.id));
    if (!title) title = titleFromFolder(item.name);
    const fails = Number(p.fails || 0);
    const locked = Date.now() - Number(p.lock || 0) < 45 * 60e3;
    const status: Status = posted ? "posted" : locked ? "posting" : fails >= 1 ? "failed" : video && txt ? "ready" : old && uploading.has(old.id) ? "uploading" : "draft";
    const m = video?.videoMediaMetadata;
    const dims = m?.width ? [m.width, m.height ?? null, m.durationMillis ? Math.round(Number(m.durationMillis) / 1000) : null] : [old?.width ?? null, old?.height ?? null, old?.duration ?? null];
    const opts = [p.playlist || null, p.yt_priv || null, p.fb_fmt || null, p.skip || null];
    const pos = Number(/^(\d+)/.exec(item.name)?.[1] || 1);
    const vName = video?.name ?? old?.video_name ?? null;
    const vSize = video ? Number(video.size) : posted ? old?.video_size ?? null : null;
    const ids = [p.yt_id ?? null, p.fb_id ?? null, p.ig_id ?? null];
    const live = locked ? [p.stage ? String(p.stage).slice(0, 120) : null, Number(p.lock)] : [null, null];
    const pin = p.at_date && isDate(p.at_date) && p.at_hour ? [p.at_date, Number(p.at_hour)] : [null, null];
    if (old) {
      await exec(
        `UPDATE videos SET post_date = ?, position = ?, folder_name = ?, status = ?, video_name = ?, video_size = ?, has_thumbnail = ?, yt_id = ?, fb_id = ?, ig_id = ?, fails = ?, error = ?,
         width = ?, height = ?, duration = ?, playlist = ?, yt_privacy = ?, fb_format = ?, skip = ?,
         posted_at = IF(? = 'posted', COALESCE(posted_at, NOW()), NULL) WHERE id = ?`,
        [date, pos, item.name, status, vName, vSize, thumb ? 1 : 0, ...ids, fails, fails ? p.last_error ?? null : null, ...dims, ...opts, status, old.id],
      );
      if (old.status !== status && status === "posted") await logActivity(userId, "posted", `Posted: ${title}`, old.id);
      if (old.status !== status && status === "failed") await logActivity(userId, "error", `Not posted: ${title}${p.last_error ? ` (${p.last_error})` : ""}. Post it now or pick a new time.`, old.id);
      await exec("UPDATE videos SET audio_name = ?, vid_vol = ?, manual = ?, at_date = ?, at_hour = ?, stage = ?, posting_since = ? WHERE id = ?", [...extra, p.manual === "1" ? 1 : 0, ...pin, ...live, old.id]);
      if (fails > old.fails && p.last_error) await logActivity(userId, "error", `Post failed (try ${fails}): ${p.last_error}`, old.id);
    } else {
      await exec(
        `INSERT INTO videos (user_id, post_date, position, folder_name, title, description, status, drive_folder_id, video_name, video_size, has_thumbnail, yt_id, fb_id, ig_id, fails,
          width, height, duration, playlist, yt_privacy, fb_format, skip, audio_name, vid_vol, posted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, IF(? = 'posted', NOW(), NULL))`,
        [userId, date, pos, item.name, title.slice(0, 300), desc, status, item.id, vName, vSize, thumb ? 1 : 0, ...ids, fails, ...dims, ...opts, ...extra, status],
      );
      await exec("UPDATE videos SET manual = ?, at_date = ?, at_hour = ? WHERE user_id = ? AND drive_folder_id = ?", [p.manual === "1" ? 1 : 0, ...pin, userId, item.id]);
      added++;
    }
  };

  for (const day of rootItems) {
    if (day.mimeType !== FOLDER_MIME || !isDate(day.name)) continue;
    for (const item of await g.list(day.id)) if (item.mimeType === FOLDER_MIME) await handle(item, day.name, false);
  }
  for (const item of await g.list(uploadedId)) {
    if (item.mimeType !== FOLDER_MIME) continue;
    await handle(item, existing.get(item.id)?.post_date ?? (item.modifiedTime || new Date().toISOString()).slice(0, 10), true);
  }
  let removed = 0;
  for (const [fid, v] of existing) if (!seen.has(fid)) { await exec("DELETE FROM videos WHERE id = ?", [v.id]); removed++; }
  await setSetting(userId, "_last_sync", String(Math.floor(Date.now() / 1000)));
  return { added, removed, total: seen.size };
}

/* IST helpers (the server may run in any timezone) */
const IST = 5.5 * 3600e3;
export const istDate = (t = Date.now()) => new Date(t + IST).toISOString().slice(0, 10);
const istTs = (date: string, hm: string) => Date.parse(`${date}T${hm}:00+05:30`);
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);

export function specials(p: Posting): Special[] {
  try { const l = JSON.parse(p.special || "[]"); return Array.isArray(l) ? l : []; } catch { return []; }
}
/* the same settings the poster reads from the Drive root folder */
export function planCfg(p: Posting) {
  return { cfg_mode: p.mode, cfg_win: p.window, cfg_slots: p.slots, ...specialsToProps(specials(p)) };
}
const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

async function waiting(userId: number) {
  return rows<Pick<Video, "id" | "post_date" | "position" | "title" | "status">>(
    "SELECT id, post_date, position, title, status FROM videos WHERE user_id = ? AND status IN ('draft','uploading','ready','posting') ORDER BY post_date, position, id",
    [userId],
  );
}
async function postedOn(userId: number, date: string) {
  const r = await row<{ n: number }>("SELECT COUNT(*) n FROM videos WHERE user_id = ? AND status = 'posted' AND manual = 0 AND DATE(posted_at) = ?", [userId, date]);
  return Number(r?.n || 0);
}

/* Today's posting hours and rule (same numbers the poster uses) */
export async function planToday(userId: number) {
  const p = await getPosting(userId);
  const today = istDate();
  const rule = ruleFor(today, planCfg(p));
  const hours = new Set<number>();
  for (const s of (await slots(userId)).values()) if (s.date === today && s.hour != null) hours.add(s.hour);
  const list = rule.mode === "fixed" ? rule.hours : [...hours].sort((a, b) => a - b);
  return { rule, hours: list.map(pad), mode: p.mode, window: p.window };
}

export type SlotState = "scheduled" | "missed" | "failed" | "no_time" | "posted" | "posting";
export type Slot = { date: string; hour: number | null; at: string | null; state: SlotState };

/* Every video's own posting time. A video's day is its folder date, or the date the user picked (Reschedule).
   A video that failed or missed its hour keeps no claim on later hours; it waits for Post now or a new time. */
export async function slots(userId: number, days = 60) {
  const all = await rows<Pick<Video, "id" | "post_date" | "position" | "status" | "fails" | "at_date" | "at_hour">>(
    "SELECT id, post_date, position, status, fails, at_date, at_hour FROM videos WHERE user_id = ?", [userId]);
  const cfg = planCfg(await getPosting(userId));
  const now = Date.now();
  const last = addDays(istDate(), days);
  const byDay = new Map<string, typeof all>();
  for (const v of all) {
    const d = v.at_date || v.post_date;
    if (d > last) continue;
    byDay.set(d, [...(byDay.get(d) || []), v]);
  }
  const out = new Map<number, Slot>();
  for (const [date, list] of byDay) {
    const { out: hours } = assignDay(date, cfg, list.map((v) => ({ key: v.id, pos: v.position, pin: v.at_date ? Number(v.at_hour) : null })));
    for (const v of list) {
      const hour = hours.get(v.id) ?? null;
      const ts = hour == null ? null : istTs(date, pad(hour));
      const state: SlotState = v.status === "posted" ? "posted" : v.status === "posting" ? "posting" : v.status === "failed" ? "failed" : hour == null ? "no_time" : ts! + 3600e3 <= now ? "missed" : "scheduled";
      out.set(v.id, { date, hour, at: ts == null ? null : new Date(ts).toISOString(), state });
    }
  }
  return out;
}

/* Upcoming posts in time order (what the poster will post, and when). */
export async function schedule(userId: number, days = 30) {
  const map = await slots(userId, days);
  const vids = new Map((await waiting(userId)).map((v) => [v.id, v]));
  return [...map.entries()]
    .filter(([id, s]) => s.state === "scheduled" && vids.has(id))
    .map(([id, s]) => ({ id, at: s.at!, title: vids.get(id)!.title, status: vids.get(id)!.status, date: vids.get(id)!.post_date }))
    .sort((a, b) => a.at.localeCompare(b.at));
}

/* Pick a new day and hour for one video (or null = back to its folder's day). */
export async function reschedule(userId: number, id: number, date: string | null, hour: number | null) {
  const v = await videoFor(userId, id);
  if (v.status === "posted") throw new Error("Already posted");
  if (v.status === "posting") throw new Error("It is being posted right now");
  if (date !== null) {
    if (!isDate(date)) throw new Error("Pick a valid date");
    if (!Number.isInteger(hour) || hour! < 9 || hour! > 22) throw new Error("Pick an hour between 9 AM and 10 PM");
    const today = istDate();
    const hourNow = new Date(Date.now() + IST).getUTCHours();
    if (date < today || (date === today && hour! < hourNow)) throw new Error("That time has already passed");
    const clash = (await takenHours(userId, date)).find((t) => t.hour === hour && t.id !== id);
    if (clash) throw new Error(`${pad(hour!)} on that day already has “${clash.title.slice(0, 40)}”`);
  }
  await new Google(userId).setProps(v.drive_folder_id!, { at_date: date, at_hour: date ? String(hour) : null, fails: "0", last_error: null });
  await exec("UPDATE videos SET at_date = ?, at_hour = ?, fails = 0, error = NULL, status = IF(status = 'failed', IF(video_name IS NULL, 'draft', 'ready'), status) WHERE id = ?",
    [date, date ? hour : null, id]);
  await logActivity(userId, "edited", date ? `Rescheduled to ${date} ${pad(hour!)}: ${v.title}` : `Back to its own day: ${v.title}`, id);
}
export async function nextSlot(userId: number) {
  return (await schedule(userId, 3))[0]?.at ?? "";
}

export async function videoFor(userId: number, id: number) {
  const v = await row<Video>("SELECT * FROM videos WHERE id = ? AND user_id = ?", [id, userId]);
  if (!v) throw Object.assign(new Error("Video not found"), { status: 404 });
  return v;
}

/* Creates the day + video folder on Drive with its description file. */
export async function createVideo(userId: number, date: string, title: string, description: string, position?: number) {
  if (!isDate(date)) throw new Error("Pick a valid date");
  title = title.trim();
  if (!title) throw new Error("Title is required");
  if (!position) {
    const r = await row<{ m: number | null }>("SELECT MAX(position) m FROM videos WHERE user_id = ? AND post_date = ?", [userId, date]);
    position = Number(r?.m || 0) + 1;
  }
  const g = new Google(userId);
  const dayId = await g.folder(date, await driveRoot(userId));
  const name = folderName(position, title);
  const folderId = await g.createFolder(name, dayId);
  const body = txtBody(title, description);
  await g.putText(folderId, TXT_NAME, body);
  const r = await exec(
    "INSERT INTO videos (user_id, post_date, position, folder_name, title, description, status, drive_folder_id) VALUES (?, ?, ?, ?, ?, ?, 'draft', ?)",
    [userId, date, position, name, title.slice(0, 300), body, folderId],
  );
  await logActivity(userId, "created", `Added ${date} #${position}: ${title}`, r.insertId);
  return videoFor(userId, r.insertId);
}

/* Copies the posting settings to the Drive root folder, where the GitHub poster reads them. */
export async function pushConfig(userId: number) {
  const g = new Google(userId);
  if (!(await g.ready())) return;
  const root = await driveRoot(userId);
  const p = await getPosting(userId);
  const off: string[] = [];
  for (const k of Object.keys(PLATFORMS) as Platform[]) if (!(await platformOn(userId, k))) off.push(k);
  const props: Record<string, string | null> = {
    ...planCfg(p), cfg_yt_priv: p.yt_privacy, cfg_cat: p.yt_category, cfg_playlist: p.yt_playlist || null, cfg_fb_fmt: p.fb_format, cfg_vid_vol: p.vid_vol, cfg_ai: p.ai === "0" ? "0" : "1", cfg_off: off.join(",") || null,
  };
  await g.setProps(root, props);
}

/* Per-video options live on the video's Drive folder; empty = use the default from Settings. */
export const VOLUMES = [0, 10, 20, 30, 50, 80, 100];
export async function setVideoOptions(userId: number, v: Video, o: { playlist?: string; yt_privacy?: string; fb_format?: string; skip?: string[]; vid_vol?: string | number }) {
  const playlist = (o.playlist ?? v.playlist ?? "").trim().slice(0, 100) || null;
  const priv = ["public", "unlisted", "private"].includes(o.yt_privacy ?? "") ? o.yt_privacy! : o.yt_privacy === "" ? null : v.yt_privacy;
  const fmt = ["auto", "reel", "video"].includes(o.fb_format ?? "") ? o.fb_format! : o.fb_format === "" ? null : v.fb_format;
  const skip = o.skip ? o.skip.filter((x) => x in PLATFORMS).join(",") || null : v.skip;
  const vol = o.vid_vol === undefined ? v.vid_vol : o.vid_vol === "" || o.vid_vol === null ? null : VOLUMES.includes(Number(o.vid_vol)) ? Number(o.vid_vol) : v.vid_vol;
  await new Google(userId).setProps(v.drive_folder_id!, { playlist, yt_priv: priv, fb_fmt: fmt, skip, vid_vol: vol == null ? null : String(vol) });
  await exec("UPDATE videos SET playlist = ?, yt_privacy = ?, fb_format = ?, skip = ?, vid_vol = ? WHERE id = ?", [playlist, priv, fmt, skip, vol, v.id]);
}

/* Hours of a day that already belong to a video (so a rescheduled video never pushes another one aside). */
export async function takenHours(userId: number, date: string) {
  const map = await slots(userId, 400);
  const titles = new Map((await rows<{ id: number; title: string }>("SELECT id, title FROM videos WHERE user_id = ?", [userId])).map((v) => [v.id, v.title]));
  return [...map.entries()].filter(([, s]) => s.date === date && s.hour != null && s.state !== "failed" && s.state !== "missed")
    .map(([id, s]) => ({ id, hour: s.hour!, title: titles.get(id) || "", posted: s.state === "posted" }));
}

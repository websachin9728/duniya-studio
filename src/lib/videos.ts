import { exec, logActivity, row, rows } from "./db";
import { FOLDER_MIME, Google, type DriveFile } from "./google";
import { PLATFORMS, getPosting, getSetting, platformOn, setSetting, type Platform, type Posting } from "./settings";
import { hoursFor, ruleFor, specialsToProps, type Special } from "./plan";

export const TXT_NAME = "Description_Hashtags.txt";
export type Status = "draft" | "uploading" | "ready" | "posting" | "posted" | "failed";
export type Video = {
  id: number; user_id: number; post_date: string; position: number; folder_name: string; title: string; description: string | null;
  status: Status; drive_folder_id: string | null; video_name: string | null; video_size: number | null; has_thumbnail: number;
  yt_id: string | null; fb_id: string | null; ig_id: string | null; fails: number; error: string | null; posted_at: string | null; updated_at: string; created_at: string;
  width: number | null; height: number | null; duration: number | null; playlist: string | null; yt_privacy: string | null; fb_format: string | null; skip: string | null;
  audio_name: string | null; vid_vol: number | null;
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
    const status: Status = posted ? "posted" : locked ? "posting" : fails >= 3 ? "failed" : video && txt ? "ready" : old && uploading.has(old.id) ? "uploading" : "draft";
    const m = video?.videoMediaMetadata;
    const dims = m?.width ? [m.width, m.height ?? null, m.durationMillis ? Math.round(Number(m.durationMillis) / 1000) : null] : [old?.width ?? null, old?.height ?? null, old?.duration ?? null];
    const opts = [p.playlist || null, p.yt_priv || null, p.fb_fmt || null, p.skip || null];
    const pos = Number(/^(\d+)/.exec(item.name)?.[1] || 1);
    const vName = video?.name ?? old?.video_name ?? null;
    const vSize = video ? Number(video.size) : posted ? old?.video_size ?? null : null;
    const ids = [p.yt_id ?? null, p.fb_id ?? null, p.ig_id ?? null];
    if (old) {
      await exec(
        `UPDATE videos SET post_date = ?, position = ?, folder_name = ?, status = ?, video_name = ?, video_size = ?, has_thumbnail = ?, yt_id = ?, fb_id = ?, ig_id = ?, fails = ?, error = ?,
         width = ?, height = ?, duration = ?, playlist = ?, yt_privacy = ?, fb_format = ?, skip = ?,
         posted_at = IF(? = 'posted', COALESCE(posted_at, NOW()), NULL) WHERE id = ?`,
        [date, pos, item.name, status, vName, vSize, thumb ? 1 : 0, ...ids, fails, fails ? p.last_error ?? null : null, ...dims, ...opts, status, old.id],
      );
      if (old.status !== status && status === "posted") await logActivity(userId, "posted", `Posted: ${title}`, old.id);
      if (old.status !== status && status === "failed") await logActivity(userId, "error", `Failed 3 times: ${title}`, old.id);
      await exec("UPDATE videos SET audio_name = ?, vid_vol = ?, manual = ? WHERE id = ?", [...extra, p.manual === "1" ? 1 : 0, old.id]);
      if (fails > old.fails && p.last_error) await logActivity(userId, "error", `Post failed (try ${fails}): ${p.last_error}`, old.id);
    } else {
      await exec(
        `INSERT INTO videos (user_id, post_date, position, folder_name, title, description, status, drive_folder_id, video_name, video_size, has_thumbnail, yt_id, fb_id, ig_id, fails,
          width, height, duration, playlist, yt_privacy, fb_format, skip, audio_name, vid_vol, posted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, IF(? = 'posted', NOW(), NULL))`,
        [userId, date, pos, item.name, title.slice(0, 300), desc, status, item.id, vName, vSize, thumb ? 1 : 0, ...ids, fails, ...dims, ...opts, ...extra, status],
      );
      if (p.manual === "1") await exec("UPDATE videos SET manual = 1 WHERE user_id = ? AND drive_folder_id = ?", [userId, item.id]);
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
  const n = (await waiting(userId)).filter((v) => v.post_date <= today).length + (await postedOn(userId, today));
  return { rule, hours: hoursFor(rule, n).map(pad), mode: p.mode, window: p.window };
}

/* When each waiting video goes out. A day's videos are spread over that day's posting hours; videos never go
   out before their date; a day the poster could not finish rolls over to the next day first. */
export async function schedule(userId: number, days = 30) {
  const queue = await waiting(userId);
  const cfg = planCfg(await getPosting(userId));
  const out: { id: number; at: string; title: string; status: Status; date: string }[] = [];
  const now = Date.now();
  const today = istDate();
  const doneToday = await postedOn(userId, today);
  for (let d = 0; d < days && queue.length; d++) {
    const date = addDays(today, d);
    const avail = queue.filter((v) => v.post_date <= date).length;
    const hours = hoursFor(ruleFor(date, cfg), avail + (d === 0 ? doneToday : 0));
    let times = hours.map((h) => istTs(date, pad(h)));
    if (d === 0) {
      /* videos only go out at the posting hours; an hour that passed without a post is not made up in between,
         the next posting hour simply takes the next video. The current hour still counts if its post hasn't gone yet. */
      const started = times.filter((t) => t <= now);
      const current = started.length && started[started.length - 1] + 3600e3 > now && doneToday < started.length;
      times = [...(current ? [started[started.length - 1]] : []), ...times.filter((t) => t > now)];
    }
    for (const ts of times) {
      /* the day's own videos keep that day's times; leftovers from earlier days take the times after them */
      let i = queue.findIndex((v) => v.post_date === date);
      if (i === -1) i = queue.findIndex((v) => v.post_date < date);
      if (i === -1) break;
      const [v] = queue.splice(i, 1);
      out.push({ id: v.id, at: new Date(ts).toISOString(), title: v.title, status: v.status, date: v.post_date });
    }
  }
  return out;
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
    ...planCfg(p), cfg_yt_priv: p.yt_privacy, cfg_cat: p.yt_category, cfg_playlist: p.yt_playlist || null, cfg_fb_fmt: p.fb_format, cfg_vid_vol: p.vid_vol, cfg_off: off.join(",") || null,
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

import { getSetting, setSetting } from "./settings";

const DRIVE = "https://www.googleapis.com/drive/v3";
export const FOLDER_MIME = "application/vnd.google-apps.folder";

export type DriveFile = { id: string; name: string; mimeType: string; size?: string; modifiedTime?: string; appProperties?: Record<string, string>; videoMediaMetadata?: { width?: number; height?: number; durationMillis?: string } };

export async function jsonFetch<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  const text = await res.text();
  let j: any = {};
  try { j = text ? JSON.parse(text) : {}; } catch { /* not json */ }
  if (!res.ok) {
    const msg = j?.error?.message || j?.error_description || j?.message || (typeof j?.error === "string" ? j.error : text.slice(0, 200));
    throw new Error(`HTTP ${res.status}: ${msg}`);
  }
  return j as T;
}

/* One Google client per user: their own OAuth client + refresh token. */
export class Google {
  private token = "";
  constructor(private userId: number) {}

  async ready() {
    const [a, b, c] = await Promise.all(["google_client_id", "google_client_secret", "google_refresh_token"].map((k) => getSetting(this.userId, k)));
    return Boolean(a && b && c);
  }

  async accessToken(): Promise<string> {
    if (this.token) return this.token;
    const cached = JSON.parse((await getSetting(this.userId, "_google_access")) || "{}");
    if (cached.exp > Date.now() / 1000 + 60) return (this.token = cached.token);
    const [client_id, client_secret, refresh_token] = await Promise.all(["google_client_id", "google_client_secret", "google_refresh_token"].map((k) => getSetting(this.userId, k)));
    if (!client_id || !client_secret || !refresh_token) throw new Error("Google is not connected: add the client ID, secret and refresh token in Settings");
    const j = await jsonFetch<{ access_token: string; expires_in: number }>("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: "refresh_token" }),
    });
    await setSetting(this.userId, "_google_access", JSON.stringify({ token: j.access_token, exp: Date.now() / 1000 + j.expires_in }));
    return (this.token = j.access_token);
  }

  private async h(extra: Record<string, string> = {}) {
    return { Authorization: `Bearer ${await this.accessToken()}`, ...extra };
  }

  /* ---------- Drive ---------- */
  async list(folderId: string): Promise<DriveFile[]> {
    const files: DriveFile[] = [];
    let page = "";
    do {
      const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
      const j = await jsonFetch(`${DRIVE}/files?q=${q}&orderBy=name&pageSize=1000&fields=nextPageToken,files(id,name,mimeType,size,appProperties,modifiedTime,videoMediaMetadata)${page ? `&pageToken=${page}` : ""}`, { headers: await this.h() });
      files.push(...j.files);
      page = j.nextPageToken || "";
    } while (page);
    return files;
  }
  async createFolder(name: string, parent: string): Promise<string> {
    const j = await jsonFetch(`${DRIVE}/files?fields=id`, { method: "POST", headers: await this.h({ "Content-Type": "application/json" }), body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parent] }) });
    return j.id;
  }
  async folder(name: string, parent: string): Promise<string> {
    const found = (await this.list(parent)).find((f) => f.mimeType === FOLDER_MIME && f.name === name);
    return found?.id ?? (await this.createFolder(name, parent));
  }
  async remove(id: string) {
    const res = await fetch(`${DRIVE}/files/${id}`, { method: "DELETE", headers: await this.h() });
    if (!res.ok && res.status !== 404) throw new Error(`Drive delete failed (HTTP ${res.status})`);
  }
  async rename(id: string, name: string) {
    await jsonFetch(`${DRIVE}/files/${id}`, { method: "PATCH", headers: await this.h({ "Content-Type": "application/json" }), body: JSON.stringify({ name }) });
  }
  async move(id: string, from: string, to: string) {
    await jsonFetch(`${DRIVE}/files/${id}?addParents=${to}&removeParents=${from}`, { method: "PATCH", headers: await this.h() });
  }
  async parents(id: string): Promise<string[]> {
    return (await jsonFetch(`${DRIVE}/files/${id}?fields=parents`, { headers: await this.h() })).parents ?? [];
  }
  async props(id: string): Promise<Record<string, string>> {
    return (await jsonFetch(`${DRIVE}/files/${id}?fields=appProperties`, { headers: await this.h() })).appProperties ?? {};
  }
  /* true when the login allows creating playlists (full youtube scope) */
  async canManagePlaylists() {
    const j = await jsonFetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${await this.accessToken()}`);
    return String(j.scope || "").split(" ").includes("https://www.googleapis.com/auth/youtube");
  }
  /* the channel's playlists (needs the full youtube scope: Settings -> Reconnect Google) */
  /* any YouTube Data API GET (read-only), e.g. yt("videos", { chart: "mostPopular" }) */
  async yt(path: string, params: Record<string, string | number>) {
    const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
    return jsonFetch(`https://www.googleapis.com/youtube/v3/${path}?${q}`, { headers: await this.h() });
  }
  async playlists(): Promise<{ id: string; title: string; count: number }[]> {
    const out: { id: string; title: string; count: number }[] = [];
    let page = "";
    do {
      const j = await jsonFetch(`https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50${page ? `&pageToken=${page}` : ""}`, { headers: await this.h() });
      for (const p of j.items ?? []) out.push({ id: p.id, title: p.snippet.title, count: p.contentDetails?.itemCount ?? 0 });
      page = j.nextPageToken || "";
    } while (page);
    return out;
  }
  async setProps(id: string, appProperties: Record<string, string | null>) {
    await jsonFetch(`${DRIVE}/files/${id}`, { method: "PATCH", headers: await this.h({ "Content-Type": "application/json" }), body: JSON.stringify({ appProperties }) });
  }
  async downloadText(id: string): Promise<string> {
    const res = await fetch(`${DRIVE}/files/${id}?alt=media`, { headers: await this.h() });
    if (!res.ok) throw new Error(`Drive download failed (HTTP ${res.status})`);
    return res.text();
  }
  async bytes(id: string): Promise<ArrayBuffer> {
    const res = await fetch(`${DRIVE}/files/${id}?alt=media`, { headers: await this.h() });
    if (!res.ok) throw new Error(`Drive download failed (HTTP ${res.status})`);
    return res.arrayBuffer();
  }
  /* small text file in one request; replaces a file with the same name */
  async putText(parent: string, name: string, text: string): Promise<string> {
    for (const f of await this.list(parent)) if (f.name === name) await this.remove(f.id);
    const b = "ds" + Math.random().toString(16).slice(2);
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n--${b}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${text}\r\n--${b}--`;
    const j = await jsonFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: await this.h({ "Content-Type": `multipart/related; boundary=${b}` }), body });
    return j.id;
  }
  /* resumable upload: start, then chunks */
  async startUpload(parent: string, name: string, mime: string, size: number): Promise<string> {
    const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size", {
      method: "POST",
      headers: await this.h({ "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(size) }),
      body: JSON.stringify({ name, parents: [parent] }),
    });
    const url = res.headers.get("location");
    if (!res.ok || !url) throw new Error(`Drive upload start failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
    return url;
  }
  async sendChunk(url: string, bytes: Uint8Array, offset: number, total: number): Promise<{ received: number; fileId: string | null }> {
    const range = bytes.length ? `bytes ${offset}-${offset + bytes.length - 1}/${total}` : `bytes */${total}`;
    const res = await fetch(url, { method: "PUT", headers: { "Content-Range": range }, body: bytes.length ? Buffer.from(bytes) : undefined, redirect: "manual" });
    if (res.status === 200 || res.status === 201) return { received: total, fileId: (await res.json()).id ?? null };
    if (res.status === 308) {
      const m = /-(\d+)$/.exec(res.headers.get("range") || "");
      return { received: m ? Number(m[1]) + 1 : 0, fileId: null };
    }
    if (res.status === 404 || res.status === 410) throw new Error("Upload session expired, start the file again");
    throw new Error(`Drive chunk failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  }
  async quota() {
    const j = await jsonFetch(`${DRIVE}/about?fields=storageQuota,user(emailAddress)`, { headers: await this.h() });
    return { limit: Number(j.storageQuota?.limit || 0), usage: Number(j.storageQuota?.usage || 0), account: j.user?.emailAddress || "" };
  }

  /* ---------- YouTube ---------- */
  async channel() {
    const j = await jsonFetch("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true", { headers: await this.h() });
    const c = j.items?.[0];
    if (!c) throw new Error("No YouTube channel on this Google account");
    return { id: c.id, title: c.snippet.title, thumb: c.snippet.thumbnails?.default?.url || "", subscribers: Number(c.statistics.subscriberCount || 0), views: Number(c.statistics.viewCount || 0), videos: Number(c.statistics.videoCount || 0) };
  }
  async videoStats(ids: string[]) {
    const out: Record<string, { views: number; likes: number; comments: number; privacy: string }> = {};
    const list = ids.filter(Boolean);
    for (let i = 0; i < list.length; i += 50) {
      const j = await jsonFetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics,status&id=${list.slice(i, i + 50).join(",")}`, { headers: await this.h() });
      for (const v of j.items ?? []) out[v.id] = { views: Number(v.statistics.viewCount || 0), likes: Number(v.statistics.likeCount || 0), comments: Number(v.statistics.commentCount || 0), privacy: v.status.privacyStatus };
    }
    return out;
  }
}

"use client";
import { api } from "@/lib/client";

export type UploadKind = "video" | "thumb" | "audio";

export const videoMime = (f: File) => f.type.startsWith("video/") ? f.type : /\.mov$/i.test(f.name) ? "video/quicktime" : /\.webm$/i.test(f.name) ? "video/webm" : "video/mp4";
export const imgMime = (f: File) => /\.png$/i.test(f.name) ? "image/png" : "image/jpeg";
export const audioMime = (f: File) => f.type.startsWith("audio/") ? f.type : /\.m4a$/i.test(f.name) ? "audio/mp4" : /\.aac$/i.test(f.name) ? "audio/aac" : /\.wav$/i.test(f.name) ? "audio/wav" : "audio/mpeg";
export const AUDIO_RE = /\.(mp3|m4a|aac|wav)$/i;

/* upload one file in chunks through the app to Google Drive */
export async function sendFile(videoId: number, kind: UploadKind, file: File, onProgress: (p: number, speed: number) => void = () => {}, stopped: () => boolean = () => false) {
  const mime = kind === "video" ? videoMime(file) : kind === "audio" ? audioMime(file) : imgMime(file);
  const { session, chunk } = await api("upload.start", { video_id: videoId, kind, size: file.size, mime, name: file.name });
  let offset = 0, tries = 0;
  const t0 = performance.now();
  while (offset < file.size) {
    if (stopped()) throw new Error("Paused");
    try {
      const r = await fetch(`/api/upload/${session}?o=${offset}`, { method: "PUT", headers: { "x-ds": "1", "content-type": "application/octet-stream" }, body: file.slice(offset, offset + chunk) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      offset = j.received; tries = 0;
      onProgress(offset / file.size, offset / ((performance.now() - t0) / 1000));
      if (j.done) return;
    } catch (e: any) {
      if (++tries > 5 || /expired|not found/i.test(e.message)) throw e;
      await new Promise((r) => setTimeout(r, 1500 * tries));
    }
  }
}

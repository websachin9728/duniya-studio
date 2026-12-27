/* What each platform will make of a video, from its shape and length (read from Drive). */
export function formats(v: { width?: number | null; height?: number | null; duration?: number | null; fb_format?: string | null }, fbDefault = "auto") {
  const known = Boolean(v.width && v.height);
  const vertical = known && v.height! > v.width!;
  const secs = v.duration ?? 0;
  const yt = !known ? null : vertical && secs > 0 && secs <= 180 ? "Short" : "Video";
  const fmt = v.fb_format || fbDefault;
  const fb = fmt === "reel" ? "Reel" : fmt === "video" ? "Video" : !known ? null : vertical && secs > 0 && secs <= 90 ? "Reel" : "Video";
  const shape = !known ? "" : `${vertical ? "Vertical" : v.width === v.height ? "Square" : "Landscape"} ${v.width}×${v.height}${secs ? ` · ${secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`}` : ""}`;
  return { yt, fb, shape, vertical };
}

export const CATEGORIES: [string, string][] = [
  ["1", "Film & Animation"], ["10", "Music"], ["15", "Pets & Animals"], ["19", "Travel & Events"], ["22", "People & Blogs"],
  ["23", "Comedy"], ["24", "Entertainment"], ["25", "News & Politics"], ["26", "Howto & Style"], ["27", "Education"], ["29", "Nonprofits & Activism"],
];

/* What is trending on YouTube India, and what is going viral in the user's own topics.
   Uses the user's Google login (read-only YouTube calls). Results are cached so the daily API quota lasts:
   India charts 1 hour (1 quota unit each), topic searches 3 hours (about 101 units each, 10,000 a day). */
import { exec, row } from "./db";
import { Google } from "./google";

export const CATEGORIES: [string, string][] = [
  ["0", "All"], ["24", "Entertainment"], ["1", "Film & Animation"], ["10", "Music"], ["22", "People & Blogs"],
  ["23", "Comedy"], ["27", "Education"], ["20", "Gaming"], ["25", "News & Politics"], ["26", "Howto & Style"], ["17", "Sports"],
];
export const DEFAULT_TOPICS = ["Hanuman", "Khatu Shyam", "Mahabharat", "Ramayan", "Shiv", "Krishna"];

export type TrendVideo = {
  id: string; title: string; channel: string; published: string; thumb: string;
  views: number; likes: number; comments: number; seconds: number; short: boolean; perHour: number; hashtags: string[]; tags: string[];
};
export type TrendResult = { videos: TrendVideo[]; hashtags: { tag: string; count: number; views: number }[]; tags: { tag: string; count: number }[]; fetched: string; cached: boolean };

const HASH = /#[\p{L}\p{M}\p{N}_]+/gu;
const secs = (iso = "") => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso); return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0; };

function shape(items: any[]): TrendVideo[] {
  return items.map((v) => {
    const sn = v.snippet || {}, st = v.statistics || {};
    const seconds = secs(v.contentDetails?.duration);
    const hours = Math.max(1, (Date.now() - Date.parse(sn.publishedAt)) / 3600e3);
    const text = `${sn.title || ""}\n${sn.description || ""}`;
    return {
      id: v.id, title: sn.title || "", channel: sn.channelTitle || "", published: sn.publishedAt,
      thumb: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url || "",
      views: Number(st.viewCount || 0), likes: Number(st.likeCount || 0), comments: Number(st.commentCount || 0),
      seconds, short: seconds > 0 && seconds <= 180, perHour: Math.round(Number(st.viewCount || 0) / hours),
      hashtags: [...new Set((text.match(HASH) || []).map((h) => h.toLowerCase()))].slice(0, 30),
      tags: (sn.tags || []).slice(0, 30),
    };
  });
}

function summarise(videos: TrendVideo[]) {
  const h = new Map<string, { count: number; views: number }>(), t = new Map<string, number>();
  for (const v of videos) {
    for (const x of v.hashtags) { const e = h.get(x) || { count: 0, views: 0 }; e.count++; e.views += v.views; h.set(x, e); }
    for (const x of v.tags) t.set(x.toLowerCase(), (t.get(x.toLowerCase()) || 0) + 1);
  }
  return {
    hashtags: [...h.entries()].map(([tag, e]) => ({ tag, ...e })).sort((a, b) => b.count - a.count || b.views - a.views).slice(0, 40),
    tags: [...t.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count).slice(0, 40),
  };
}

async function cached(userId: number, key: string, maxAgeMin: number, load: () => Promise<TrendVideo[]>, refresh: boolean): Promise<TrendResult> {
  const c = await row<{ data: string; fetched_at: string; age: number }>(
    "SELECT data, fetched_at, TIMESTAMPDIFF(MINUTE, fetched_at, NOW()) age FROM trending_cache WHERE user_id = ? AND query_key = ?", [userId, key]);
  if (c && !refresh && Number(c.age) < maxAgeMin) return { ...JSON.parse(c.data), cached: true };
  const videos = await load();
  const out = { videos, ...summarise(videos), fetched: new Date().toISOString() };
  await exec("REPLACE INTO trending_cache (user_id, query_key, data, fetched_at) VALUES (?, ?, ?, NOW())", [userId, key, JSON.stringify(out)]);
  return { ...out, cached: false };
}

export async function indiaTrending(userId: number, category = "0", refresh = false) {
  const g = new Google(userId);
  return cached(userId, `india:${category}`, 60, async () => {
    const p: Record<string, string | number> = { part: "snippet,statistics,contentDetails", chart: "mostPopular", regionCode: "IN", maxResults: 50 };
    if (category !== "0") p.videoCategoryId = category;
    return shape((await g.yt("videos", p)).items || []);
  }, refresh);
}

/* most viewed videos of the last N days for a topic, Hindi first */
export async function topicTrending(userId: number, topic: string, days = 7, refresh = false) {
  const g = new Google(userId);
  const q = topic.trim().slice(0, 80);
  return cached(userId, `topic:${days}:${q.toLowerCase()}`, 180, async () => {
    const s = await g.yt("search", {
      part: "id", type: "video", q, order: "viewCount", regionCode: "IN", relevanceLanguage: "hi", maxResults: 30,
      publishedAfter: new Date(Date.now() - days * 86400e3).toISOString(),
    });
    const ids = (s.items || []).map((x: any) => x.id?.videoId).filter(Boolean);
    if (!ids.length) return [];
    const v = await g.yt("videos", { part: "snippet,statistics,contentDetails", id: ids.join(",") });
    return shape(v.items || []).sort((a, b) => b.views - a.views);
  }, refresh);
}

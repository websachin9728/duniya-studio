import { jsonFetch } from "./google";
import { getSetting, setSetting } from "./settings";

const FB = "https://graph.facebook.com/v24.0";

/* ---------- Meta: Facebook Page + Instagram ---------- */
export async function facebookPage(userId: number) {
  const [tok, page] = await Promise.all([getSetting(userId, "fb_token"), getSetting(userId, "fb_page_id")]);
  if (!tok || !page) throw new Error("Facebook token / page ID not set");
  const j = await jsonFetch(`${FB}/${page}?fields=name,followers_count,fan_count,link,picture{url}&access_token=${encodeURIComponent(tok)}`);
  return { id: page, name: j.name || "", followers: Number(j.followers_count ?? j.fan_count ?? 0), link: j.link || `https://facebook.com/${page}`, picture: j.picture?.data?.url || "" };
}

export async function instagramAccount(userId: number) {
  const tok = await getSetting(userId, "fb_token");
  let ig = await getSetting(userId, "ig_user_id");
  if (!ig) {
    const p = await jsonFetch(`${FB}/${await getSetting(userId, "fb_page_id")}?fields=instagram_business_account&access_token=${encodeURIComponent(tok)}`);
    ig = p.instagram_business_account?.id || "";
    if (!ig) throw new Error("No Instagram Business account is linked to this Facebook Page");
    await setSetting(userId, "ig_user_id", ig);
  }
  const j = await jsonFetch(`${FB}/${ig}?fields=username,followers_count,media_count,profile_picture_url&access_token=${encodeURIComponent(tok)}`);
  return { id: ig, username: j.username || "", followers: Number(j.followers_count || 0), media: Number(j.media_count || 0), picture: j.profile_picture_url || "" };
}

export async function facebookVideoStats(userId: number, ids: string[]) {
  const tok = await getSetting(userId, "fb_token");
  const out: Record<string, { views: number; likes: number; comments: number }> = {};
  for (const id of ids.filter(Boolean)) {
    try {
      const j = await jsonFetch(`${FB}/${id}?fields=views,likes.summary(true).limit(0),comments.summary(true).limit(0)&access_token=${encodeURIComponent(tok)}`);
      out[id] = { views: Number(j.views || 0), likes: Number(j.likes?.summary?.total_count || 0), comments: Number(j.comments?.summary?.total_count || 0) };
    } catch { /* video removed or no access */ }
  }
  return out;
}

/* ---------- GitHub runner (optional) ---------- */
async function github(userId: number, method: string, path: string, body?: unknown) {
  const [repo, token] = await Promise.all([getSetting(userId, "github_repo"), getSetting(userId, "github_token")]);
  if (!repo || !token) throw new Error("Add the GitHub repo and token in Settings first");
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "duniya-studio", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  const j = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(`GitHub: ${j.message || `HTTP ${res.status}`}`);
  return j;
}
export async function githubReady(userId: number) {
  return Boolean((await getSetting(userId, "github_repo")) && (await getSetting(userId, "github_token")));
}
export async function githubRuns(userId: number) {
  const j = await github(userId, "GET", "/actions/runs?per_page=20");
  return (j.workflow_runs ?? []).map((r: any) => ({ id: r.id, event: r.event, status: r.status, conclusion: r.conclusion, created: r.created_at, updated: r.updated_at, url: r.html_url, title: r.display_title || r.name }));
}
export async function githubDispatch(userId: number, dryRun: boolean, folder = "", scheduled = false) {
  const inputs: Record<string, string> = { dry_run: dryRun ? "true" : "false", folder };
  if (scheduled) inputs.scheduled = "true";
  await github(userId, "POST", "/actions/workflows/post.yml/dispatches", { ref: "main", inputs });
}

/* Copies the keys from Settings to the GitHub repo (secrets + variables), so the poster always uses the same ones.
   The token needs Secrets and Variables: read & write. */
export async function githubSyncKeys(userId: number) {
  const sodium = (await import("libsodium-wrappers")).default;
  await sodium.ready;
  const { key, key_id } = await github(userId, "GET", "/actions/secrets/public-key");
  const secrets: Record<string, string> = {
    GOOGLE_CLIENT_ID: "google_client_id", GOOGLE_CLIENT_SECRET: "google_client_secret", GOOGLE_REFRESH_TOKEN: "google_refresh_token", FB_TOKEN: "fb_token",
  };
  let n = 0;
  for (const [name, setting] of Object.entries(secrets)) {
    const value = await getSetting(userId, setting);
    if (!value) continue;
    const sealed = sodium.crypto_box_seal(sodium.from_string(value), sodium.from_base64(key, sodium.base64_variants.ORIGINAL));
    await github(userId, "PUT", `/actions/secrets/${name}`, { encrypted_value: sodium.to_base64(sealed, sodium.base64_variants.ORIGINAL), key_id });
    n++;
  }
  for (const [name, setting] of Object.entries({ DRIVE_ROOT_FOLDER_ID: "drive_root_folder_id", FB_PAGE_ID: "fb_page_id" })) {
    const value = await getSetting(userId, setting);
    if (!value) continue;
    try { await github(userId, "PATCH", `/actions/variables/${name}`, { name, value }); }
    catch { await github(userId, "POST", "/actions/variables", { name, value }); }
    n++;
  }
  return n;
}

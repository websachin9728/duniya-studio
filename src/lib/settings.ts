import { exec, row } from "./db";
import { decrypt, encrypt } from "./crypto";

/* Posting slots in IST. Must match the cron in the GitHub workflow. */
export const SLOTS = ["10:00", "13:00", "16:00", "20:00"];

export const PLATFORMS = {
  youtube: { label: "YouTube", marker: "yt_id" },
  facebook: { label: "Facebook", marker: "fb_id" },
  instagram: { label: "Instagram", marker: "ig_id" },
} as const;
export type Platform = keyof typeof PLATFORMS;

/* name -> [label, secret, help, group] */
export const SETTING_DEFS: Record<string, { label: string; secret: boolean; help: string; group: string }> = {
  google_client_id: { label: "Client ID", secret: false, help: "Google Cloud → Clients → Desktop app", group: "Google (YouTube + Drive)" },
  google_client_secret: { label: "Client secret", secret: true, help: "Same client, starts with GOCSPX-", group: "Google (YouTube + Drive)" },
  google_refresh_token: { label: "Refresh token", secret: true, help: "Starts with 1//", group: "Google (YouTube + Drive)" },
  drive_root_folder_id: { label: "Drive folder ID", secret: false, help: "The Duniya_Diaries folder: the part after /folders/ in its link", group: "Google (YouTube + Drive)" },
  fb_token: { label: "System user token", secret: true, help: "Business settings → System users → Generate token (never expires)", group: "Meta (Facebook + Instagram)" },
  fb_page_id: { label: "Facebook Page ID", secret: false, help: "Business settings → Pages", group: "Meta (Facebook + Instagram)" },
  ig_user_id: { label: "Instagram account ID", secret: false, help: "Found automatically from the Page when Instagram is linked", group: "Meta (Facebook + Instagram)" },
  github_repo: { label: "Repository", secret: false, help: "owner/name, e.g. websachin9728/duniya-diaries-autopost", group: "GitHub runner" },
  github_token: { label: "Access token", secret: true, help: "Fine-grained token for that repo: Actions, Secrets and Variables read & write", group: "GitHub runner" },
};

/* app-wide settings (user 0), managed by the admin */
export const APP_DEFS: Record<string, { label: string; secret: boolean; help: string; group: string }> = {
  site_name: { label: "App name", secret: false, help: "Shown on the website and the sidebar", group: "General" },
  anthropic_api_key: { label: "Claude API key", secret: true, help: "For the support chatbot. platform.claude.com → API keys", group: "Support chatbot" },
  login_google_id: { label: "Google client ID", secret: false, help: "Google Cloud → Clients → Web application", group: "Login with Google" },
  login_google_secret: { label: "Google client secret", secret: true, help: "Same Web application client", group: "Login with Google" },
  login_github_id: { label: "GitHub client ID", secret: false, help: "GitHub → Settings → Developer settings → OAuth Apps", group: "Login with GitHub" },
  login_github_secret: { label: "GitHub client secret", secret: true, help: "Same OAuth App → Generate a new client secret", group: "Login with GitHub" },
};

/* posting options; copied to the Drive root folder (cfg_* markers) for the GitHub poster */
export const POSTING_DEFAULTS = { slots: SLOTS.join(","), yt_privacy: "public", yt_category: "22", yt_playlist: "", fb_format: "auto", vid_vol: "20", ai: "1", mode: "auto", window: "10-22", special: "[]" };
export type Posting = typeof POSTING_DEFAULTS;
export async function getPosting(userId: number): Promise<Posting> {
  const out = { ...POSTING_DEFAULTS };
  for (const k of Object.keys(out) as (keyof Posting)[]) out[k] = (await getSetting(userId, `post_${k}`)) || out[k];
  return out;
}
export async function getSlots(userId: number) {
  return (await getPosting(userId)).slots.split(",").filter(Boolean).sort();
}

export async function getSetting(userId: number, name: string): Promise<string> {
  const r = await row<{ value: string | null }>("SELECT value FROM settings WHERE user_id = ? AND name = ?", [userId, name]);
  return decrypt(r?.value);
}

export async function setSetting(userId: number, name: string, value: string) {
  const secret = (userId === 0 ? APP_DEFS[name]?.secret : SETTING_DEFS[name]?.secret) || name.startsWith("_");
  const stored = value === "" ? "" : secret ? encrypt(value) : value;
  await exec(
    "INSERT INTO settings (user_id, name, value, is_secret) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), is_secret = VALUES(is_secret)",
    [userId, name, stored, secret ? 1 : 0],
  );
}

export async function platformOn(userId: number, p: Platform) {
  return (await getSetting(userId, `enable_${p}`)) !== "0";
}

export async function platforms(userId: number) {
  const out: Record<string, { label: string; on: boolean }> = {};
  for (const [k, v] of Object.entries(PLATFORMS)) out[k] = { label: v.label, on: await platformOn(userId, k as Platform) };
  return out;
}

/* app-wide (user 0) */
export async function signupOpen(hasUsers: boolean) {
  return !hasUsers || (await getSetting(0, "allow_signup")) !== "0";
}

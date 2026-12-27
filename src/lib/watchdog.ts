/* Safety net for GitHub's hourly schedule, which GitHub sometimes starts late or skips.
   The poster stamps last_check on the Drive folder on every scheduled run. While this Mac is on, every 5 minutes:
   between 9:05 and 22:59 IST, if no scheduled run happened in the last 65 minutes, start one on GitHub
   ("scheduled" input: it posts only if the day's plan says a video is due, so it never posts extra). */
import { logActivity, rows } from "./db";
import { Google } from "./google";
import { githubDispatch, githubReady } from "./services";
import { getSetting, setSetting } from "./settings";

const IST = 5.5 * 3600e3;
const g = globalThis as unknown as { __dsWatchdog?: NodeJS.Timeout };

async function checkUser(userId: number) {
  if (!(await githubReady(userId))) return;
  const root = await getSetting(userId, "drive_root_folder_id");
  if (!root) return;
  const ist = new Date(Date.now() + IST);
  const h = ist.getUTCHours(), m = ist.getUTCMinutes();
  if (h < 9 || h > 22 || (h === 9 && m < 5)) return;
  if (Date.now() - Number((await getSetting(userId, "_watch_at")) || 0) < 55 * 60e3) return; // started one recently
  const goog = new Google(userId);
  if (!(await goog.ready())) return;
  const last = Number((await goog.props(root)).last_check || 0);
  if (Date.now() - last < 65 * 60e3) return; // GitHub ran on time
  await githubDispatch(userId, false, "", true);
  await setSetting(userId, "_watch_at", String(Date.now()));
  await logActivity(userId, "run", `GitHub skipped its hourly check, so Studio started it (${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")})`);
}

export async function watchdogTick() {
  const users = await rows<{ user_id: number }>("SELECT DISTINCT user_id FROM settings WHERE name = 'github_token' AND user_id > 0");
  for (const u of users) {
    try { await checkUser(u.user_id); } catch (e) { console.error(`[watchdog] user ${u.user_id}:`, (e as Error).message); }
  }
}

export function startWatchdog() {
  if (g.__dsWatchdog) return;
  g.__dsWatchdog = setInterval(() => { watchdogTick().catch(() => {}); }, 5 * 60e3);
  setTimeout(() => { watchdogTick().catch(() => {}); }, 30e3);
}

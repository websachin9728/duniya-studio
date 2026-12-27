/* Safety net for GitHub's scheduled runs, which GitHub sometimes starts late or skips.
   While this Mac is on, every 5 minutes: if a posting slot is due (5 to 120 minutes old) and the poster has not
   used it yet (last_slot on the Drive folder), start one "scheduled" run on GitHub. The poster itself checks the
   slot again, so a late GitHub run and this one never post twice. */
import { logActivity, rows } from "./db";
import { Google } from "./google";
import { githubDispatch, githubReady } from "./services";
import { getSetting, getSlots, setSetting } from "./settings";

const IST = 5.5 * 3600e3;
const g = globalThis as unknown as { __dsWatchdog?: NodeJS.Timeout };

async function checkUser(userId: number) {
  if (!(await githubReady(userId))) return;
  const root = await getSetting(userId, "drive_root_folder_id");
  if (!root) return;
  const ist = new Date(Date.now() + IST);
  const today = ist.toISOString().slice(0, 10);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const due = (await getSlots(userId)).filter((s) => {
    const [h, m] = s.split(":").map(Number);
    const age = mins - (h * 60 + m);
    return age >= 5 && age <= 120;
  }).pop();
  if (!due) return;
  const key = `${today} ${due}`;
  if ((await getSetting(userId, "_watch_slot")) >= key) return; // already started one for this slot
  const goog = new Google(userId);
  if (!(await goog.ready())) return;
  const last = (await goog.props(root)).last_slot || "";
  if (last >= key) return; // posted (or skipped) already
  await githubDispatch(userId, false, "", true);
  await setSetting(userId, "_watch_slot", key);
  await logActivity(userId, "run", `GitHub had not run the ${due} slot yet, so Studio started it`);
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

/* Safety net for GitHub's hourly schedule, which GitHub often starts late (hours late, on 27 Dec) or skips.
   While this Mac is on, every 5 minutes: if this hour is one of today's posting hours, its video has not gone out yet,
   and Studio has not already started a run for this hour, start one on GitHub 5 minutes past the hour.
   The run uses the "scheduled" input, so the poster still checks the plan itself and never posts extra. */
import { logActivity, rows } from "./db";
import { githubDispatch, githubReady } from "./services";
import { getSetting, setSetting } from "./settings";
import { schedule } from "./videos";

const IST = 5.5 * 3600e3;
const g = globalThis as unknown as { __dsWatchdog?: NodeJS.Timeout };

async function checkUser(userId: number) {
  if (!(await githubReady(userId))) return;
  if (!(await getSetting(userId, "drive_root_folder_id"))) return;
  const ist = new Date(Date.now() + IST);
  const h = ist.getUTCHours(), m = ist.getUTCMinutes();
  if (m < 5) return; // give GitHub's own run the first few minutes
  const slotKey = `${ist.toISOString().slice(0, 10)} ${h}`;
  if ((await getSetting(userId, "_watch_slot")) === slotKey) return; // already started one for this hour
  const due = (await schedule(userId, 1)).find((x) => {
    const t = new Date(x.at).getTime();
    return t <= Date.now() && Date.now() - t < 3600e3;
  });
  if (!due) return; // nothing due this hour, or it already went out
  await githubDispatch(userId, false, "", true); // throws when offline, so the next tick tries again
  await setSetting(userId, "_watch_slot", slotKey);
  await logActivity(userId, "run", `${String(h).padStart(2, "0")}:00 post had not gone out yet, so Studio started the GitHub run (${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")})`);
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

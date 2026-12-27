import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { exec, logActivity } from "./db";
import { githubDispatch, githubReady } from "./services";
import { getSetting } from "./settings";
import { syncFromDrive, type Video } from "./videos";

const POSTER_DIR = process.env.POSTER_DIR || path.join(os.homedir(), "personal/duniya-diaries-autopost");

/* "Post now": GitHub runs it when a token is set (works with the computer off later), otherwise this computer does. */
export async function postNow(userId: number, v: Video): Promise<"github" | "local"> {
  await exec("UPDATE videos SET status = 'posting', error = NULL WHERE id = ?", [v.id]);
  if (await githubReady(userId)) {
    await githubDispatch(userId, false, v.drive_folder_id!);
    await logActivity(userId, "run", `Post now (GitHub): ${v.title}`, v.id);
    return "github";
  }
  if (!existsSync(path.join(POSTER_DIR, "scripts/post.mjs"))) throw new Error("Poster not found on this computer. Add a GitHub token in Settings to post through GitHub.");
  const env: NodeJS.ProcessEnv = { ...process.env, POST_FOLDER: v.drive_folder_id! };
  for (const [k, s] of Object.entries({ GOOGLE_CLIENT_ID: "google_client_id", GOOGLE_CLIENT_SECRET: "google_client_secret", GOOGLE_REFRESH_TOKEN: "google_refresh_token", FB_TOKEN: "fb_token", FB_PAGE_ID: "fb_page_id", DRIVE_ROOT_FOLDER_ID: "drive_root_folder_id" })) {
    env[k] = await getSetting(userId, s);
  }
  const child = spawn(process.execPath, ["scripts/post.mjs", "--folder", v.drive_folder_id!], { cwd: POSTER_DIR, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => { log = (log + d).slice(-8000); });
  child.stderr.on("data", (d) => { log = (log + d).slice(-8000); });
  child.on("close", async (code) => {
    const errLine = log.split("\n").reverse().find((l) => l.includes("::error::"))?.replace("::error::", "");
    try { await syncFromDrive(userId); } catch { /* shown on the next sync */ }
    if (code === 0) await logActivity(userId, "posted", `Post now finished: ${v.title}`, v.id);
    else await logActivity(userId, "error", `Post now failed: ${(errLine || log.trim().split("\n").pop() || "unknown error").slice(0, 300)}`, v.id);
  });
  await logActivity(userId, "run", `Post now (this computer): ${v.title}`, v.id);
  return "local";
}

// Copies the keys from ~/personal/.secrets/github-secrets.txt into one user's settings (encrypted).
// Usage: node --env-file=.env.local scripts/import-secrets.mjs you@example.com
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { createCipheriv, randomBytes } from "node:crypto";
import mysql from "mysql2/promise";

const email = (process.argv[2] || "").toLowerCase();
if (!email) { console.error("Give the account email"); process.exit(1); }
const lines = readFileSync(`${homedir()}/personal/.secrets/github-secrets.txt`, "utf8").split("\n").map((l) => l.trim());
const val = (k) => { const i = lines.indexOf(k); const v = i >= 0 ? lines[i + 1] || "" : ""; return v.startsWith("(") ? "" : v; };

const key = Buffer.from(process.env.APP_KEY, "base64");
const enc = (s) => { const iv = randomBytes(12); const c = createCipheriv("aes-256-gcm", key, iv); const ct = Buffer.concat([c.update(s, "utf8"), c.final()]); return "enc:" + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64"); };

const map = {
  google_client_id: [val("GOOGLE_CLIENT_ID"), false], google_client_secret: [val("GOOGLE_CLIENT_SECRET"), true],
  google_refresh_token: [val("GOOGLE_REFRESH_TOKEN"), true], drive_root_folder_id: [val("DRIVE_ROOT_FOLDER_ID"), false],
  fb_token: [val("FB_TOKEN"), true], fb_page_id: [val("FB_PAGE_ID"), false],
  github_repo: ["websachin9728/duniya-diaries-autopost", false], enable_instagram: ["0", false],
};
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: +process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASS, database: process.env.DB_NAME });
const [[u]] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
if (!u) { console.error("No account with that email. Sign up in the app first."); process.exit(1); }
let n = 0;
for (const [name, [v, secret]] of Object.entries(map)) {
  if (!v) { console.log(`skip ${name} (empty)`); continue; }
  await db.query("INSERT INTO settings (user_id, name, value, is_secret) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), is_secret = VALUES(is_secret)", [u.id, name, secret ? enc(v) : v, secret ? 1 : 0]);
  n++;
}
console.log(`Imported ${n} settings for user #${u.id}`);
await db.end();

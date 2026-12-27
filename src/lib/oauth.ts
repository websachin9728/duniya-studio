import { exec, logActivity, row } from "./db";
import { createSession } from "./auth";
import { getSetting, signupOpen } from "./settings";

export const PROVIDERS = {
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "openid email profile",
  },
  github: {
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    scope: "read:user user:email",
  },
} as const;
export type Provider = keyof typeof PROVIDERS;

export async function providerKeys(p: Provider) {
  const [id, secret] = await Promise.all([getSetting(0, `login_${p}_id`), getSetting(0, `login_${p}_secret`)]);
  return id && secret ? { id, secret } : null;
}
export async function enabledProviders() {
  return { google: Boolean(await providerKeys("google")), github: Boolean(await providerKeys("github")) };
}

/* email + profile from the provider's access token */
export async function profile(p: Provider, token: string) {
  const h = { Authorization: `Bearer ${token}`, "User-Agent": "duniya-studio", Accept: "application/json" };
  if (p === "google") {
    const j = await (await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: h })).json();
    if (!j.email || !j.email_verified) throw new Error("Google did not share a verified email");
    return { email: String(j.email).toLowerCase(), name: j.name || j.email, avatar: j.picture || null };
  }
  const u = await (await fetch("https://api.github.com/user", { headers: h })).json();
  const emails: any[] = await (await fetch("https://api.github.com/user/emails", { headers: h })).json();
  const e = Array.isArray(emails) ? emails.find((x) => x.primary && x.verified) ?? emails.find((x) => x.verified) : null;
  if (!e) throw new Error("GitHub account has no verified email");
  return { email: String(e.email).toLowerCase(), name: u.name || u.login, avatar: u.avatar_url || null };
}

/* existing account by email logs in; a new one is created if sign-ups are open */
export async function loginOrSignup(p: Provider, who: { email: string; name: string; avatar: string | null }) {
  const u = await row<{ id: number; is_active: number }>("SELECT id, is_active FROM users WHERE email = ?", [who.email]);
  if (u) {
    if (!u.is_active) throw new Error("This account is disabled");
    await exec("UPDATE users SET last_login_at = NOW(), avatar_url = COALESCE(avatar_url, ?) WHERE id = ?", [who.avatar, u.id]);
    await createSession(u.id, true);
    return;
  }
  const hasUsers = Boolean(await row("SELECT id FROM users LIMIT 1"));
  if (!(await signupOpen(hasUsers))) throw new Error("Sign-ups are closed. Ask the admin for an account.");
  const r = await exec("INSERT INTO users (name, email, password_hash, role, provider, avatar_url, last_login_at) VALUES (?, ?, NULL, ?, ?, ?, NOW())",
    [who.name.slice(0, 100), who.email, hasUsers ? "user" : "admin", p, who.avatar]);
  await logActivity(r.insertId, "account", `Account created with ${p === "google" ? "Google" : "GitHub"}`);
  await createSession(r.insertId, true);
}

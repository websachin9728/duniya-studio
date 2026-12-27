import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { exec, row } from "./db";

export const COOKIE = "ds_session";

export type User = { id: number; name: string; email: string; role: "admin" | "user"; avatar_url?: string | null; plan?: string };

function secret() {
  const s = process.env.SESSION_SECRET || "";
  if (s.length < 32) throw new Error("SESSION_SECRET missing in .env.local");
  return new TextEncoder().encode(s);
}

/* remember = stay logged in for 30 days; otherwise until the browser closes (max 1 day) */
export async function createSession(userId: number, remember = true) {
  const age = remember ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
  const token = await new SignJWT({ uid: userId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${age}s`).sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", ...(remember ? { maxAge: age } : {}), secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE === "1" });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/* The signed-in user, re-checked against the database (disabled accounts are logged out). */
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const u = await row<User>("SELECT id, name, email, role, avatar_url, plan FROM users WHERE id = ? AND is_active = 1", [Number(payload.uid)]);
    if (u) exec("UPDATE users SET last_seen_at = NOW() WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < NOW() - INTERVAL 5 MINUTE)", [u.id]).catch(() => {});
    return u;
  } catch {
    return null;
  }
}

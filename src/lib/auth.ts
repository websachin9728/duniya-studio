import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { row } from "./db";

export const COOKIE = "ds_session";
const MAX_AGE = 60 * 60 * 24 * 7; /* 7 days */

export type User = { id: number; name: string; email: string; role: "admin" | "user" };

function secret() {
  const s = process.env.SESSION_SECRET || "";
  if (s.length < 32) throw new Error("SESSION_SECRET missing in .env.local");
  return new TextEncoder().encode(s);
}

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: MAX_AGE, secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE === "1" });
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
    return await row<User>("SELECT id, name, email, role FROM users WHERE id = ? AND is_active = 1", [Number(payload.uid)]);
  } catch {
    return null;
  }
}

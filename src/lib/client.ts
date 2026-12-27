"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export class ApiErr extends Error { constructor(msg: string, public status: number) { super(msg); } }

export async function api<T = any>(action: string, body: object = {}): Promise<T> {
  const r = await fetch(`/api/rpc/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-ds": "1" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({ ok: false, error: `Server error (${r.status})` }));
  if (r.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
    location.href = "/login";
  }
  if (!j.ok) throw new ApiErr(j.error || "Something went wrong", r.status);
  return j as T;
}

/* load data for a page; reload() refetches, silent keeps old data on screen */
export function useApi<T = any>(action: string, body: object = {}, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const reload = useCallback(async (extra: object = {}) => {
    setLoading(true);
    try { setData(await api<T>(action, { ...bodyRef.current, ...extra })); setError(""); }
    catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [action]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [reload, ...deps]);
  return { data, error, loading, reload, setData };
}

export const fmtBytes = (n?: number | null) => {
  if (!n) return "—";
  const u = ["B", "KB", "MB", "GB"]; let i = 0; let v = Number(n);
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v < 10 && i > 1 ? 1 : 0)} ${u[i]}`;
};
export const fmtNum = (n?: number | null) => new Intl.NumberFormat("en-IN", { notation: Number(n) >= 10000 ? "compact" : "standard" }).format(Number(n || 0));

const IST = { timeZone: "Asia/Kolkata" } as const;
export const fmtWhen = (iso?: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") || iso.endsWith("Z") ? iso : iso.replace(" ", "T") + "+05:30");
  return d.toLocaleString("en-IN", { ...IST, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};
export const fmtDate = (s?: string | null) => (s ? new Date(`${s.slice(0, 10)}T00:00:00+05:30`).toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short", weekday: "short" }) : "—");
export const ago = (iso?: string | null) => {
  if (!iso) return "never";
  const t = new Date(iso.includes("T") ? iso : iso.replace(" ", "T") + "+05:30").getTime();
  const s = Math.round((Date.now() - t) / 1000);
  if (s < -60) { const m = Math.round(-s / 60); return m < 60 ? `in ${m} min` : m < 1440 ? `in ${Math.round(m / 60)} h` : `in ${Math.round(m / 1440)} d`; }
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

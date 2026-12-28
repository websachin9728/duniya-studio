/* Which hours (IST) videos go out on a day. Same logic as scripts/plan.mjs in the poster repo.
   auto  = the day's videos are spread evenly over a window (e.g. 10-22)
   fixed = the same hours every day
   Special days (a date or date range) override either. Posts start on the hour, 9 to 22 (the poster runs hourly). */
export const FIRST_HOUR = 9, LAST_HOUR = 22;
export type Special = { from: string; to: string; mode: "auto" | "fixed"; win?: string; hours?: string };
export type Rule = { mode: "auto" | "fixed"; hours: number[]; special: boolean };
export type PlanCfg = Record<string, string | null | undefined>;

const clampH = (h: number) => Math.min(LAST_HOUR, Math.max(FIRST_HOUR, h));
const range = (a: number, b: number) => { const out: number[] = []; for (let h = clampH(a); h <= clampH(b); h++) out.push(h); return out; };
export function parseWin(s?: string | null, fallback = "10-22"): number[] {
  const [a, b] = String(s || fallback).split("-").map(Number);
  return Number.isFinite(a) && Number.isFinite(b) && a <= b ? range(a, b) : parseWin(fallback);
}
export const parseHours = (s?: string | null) =>
  [...new Set(String(s || "").split(",").map((x) => parseInt(x, 10)).filter((h) => h >= FIRST_HOUR && h <= LAST_HOUR))].sort((a, b) => a - b);

export function ruleFor(date: string, cfg: PlanCfg = {}): Rule {
  for (let i = 0; i < 10; i++) {
    const v = cfg[`cfg_sp${i}`];
    if (!v) continue;
    const [from, to, mode, spec] = v.split("|");
    if (from && to && from <= date && date <= to) {
      return mode === "f" ? { mode: "fixed", hours: parseHours(spec), special: true } : { mode: "auto", hours: parseWin(spec), special: true };
    }
  }
  if (cfg.cfg_mode === "auto") return { mode: "auto", hours: parseWin(cfg.cfg_win), special: false };
  return { mode: "fixed", hours: parseHours(cfg.cfg_slots || "10:00,13:00,16:00,20:00"), special: false };
}

export function hoursFor(rule: Rule, n: number): number[] {
  const L = rule.hours;
  if (rule.mode === "fixed") return L;
  if (n <= 0) return [];
  if (n >= L.length) return L;
  return Array.from({ length: n }, (_, i) => L[Math.round(((i + 0.5) * L.length) / n - 0.5)]);
}

export function specialsToProps(list: Special[]): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (let i = 0; i < 10; i++) {
    const s = list[i];
    out[`cfg_sp${i}`] = s ? `${s.from}|${s.to}|${s.mode === "fixed" ? "f" : "a"}|${s.mode === "fixed" ? parseHours(s.hours).join(",") : s.win || "10-22"}` : null;
  }
  return out;
}

/* Gives every video of a day its own hour (same as assignDay in the poster), so one failed or missed video never
   moves the others. pin = an hour the user picked for this date; the rest take the day's hours in folder order.
   In fixed mode a day with more videos than hours leaves the extra ones without a time (null). */
export function assignDay<K>(date: string, cfg: PlanCfg, videos: { key: K; pos: number; pin: number | null }[]) {
  const rule = ruleFor(date, cfg);
  const pinned = videos.filter((v) => v.pin != null);
  const taken = new Set(pinned.map((v) => Number(v.pin)));
  const free = videos.filter((v) => v.pin == null).sort((a, b) => a.pos - b.pos || String(a.key).localeCompare(String(b.key)));
  const cand = rule.hours.filter((h) => !taken.has(h));
  const hours = rule.mode === "fixed" ? cand : hoursFor({ mode: "auto", hours: cand, special: false }, free.length);
  const out = new Map<K, number | null>();
  for (const v of pinned) out.set(v.key, Number(v.pin));
  free.forEach((v, i) => out.set(v.key, hours[i] ?? null));
  return { rule, out };
}

"use client";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useMemo, useState } from "react";
import { fmtDate, todayIST, useApi } from "@/lib/client";
import { Card, PageHeader, Skeleton, StatusBadge, clsx } from "@/components/ui";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hr = (h: string | number) => { const n = Number(h); return `${n % 12 || 12} ${n < 12 ? "AM" : "PM"}`; };
const istDay = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

export default function CalendarPage() {
  const { data } = useApi("schedule");
  const today = todayIST();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [picked, setPicked] = useState(today);
  const [dir, setDir] = useState(0);

  const byDay = useMemo(() => {
    const m = new Map<string, { n: number; posted: number; ready: number; pending: number }>();
    for (const d of data?.days || []) m.set(String(d.d).slice(0, 10), { n: +d.n, posted: +d.posted, ready: +d.ready, pending: +d.pending });
    return m;
  }, [data]);
  const goesOut = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const s of data?.schedule || []) { const k = istDay(s.at); m.set(k, [...(m.get(k) || []), s]); }
    return m;
  }, [data]);

  const cells = useMemo(() => {
    const [y, mo] = month.split("-").map(Number);
    const first = new Date(Date.UTC(y, mo - 1, 1));
    const lead = (first.getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const out: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) out.push(`${month}-${String(d).padStart(2, "0")}`);
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);

  const shift = (n: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setDir(n); setMonth(d.toISOString().slice(0, 7));
  };
  const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const slotsFor = goesOut.get(picked) || [];

  return (
    <>
      <PageHeader title="Schedule" sub={data ? (data.plan?.mode === "auto" ? `Auto: each day's videos spread between ${hr(data.plan.window.split("-")[0])} and ${hr(data.plan.window.split("-")[1])} IST` : `Fixed times every day: ${data.slots.join(" · ")} IST`) : " "} />
      {!data ? <Skeleton className="h-[560px]" /> : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <Card>
            <div className="mb-5 flex items-center justify-between">
              <button className="btn btn-ghost btn-sm" onClick={() => shift(-1)}><ChevronLeft className="size-4" /></button>
              <AnimatePresence mode="wait"><motion.h3 key={month} initial={{ opacity: 0, y: dir * 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-lg font-semibold">{label}</motion.h3></AnimatePresence>
              <button className="btn btn-ghost btn-sm" onClick={() => shift(1)}><ChevronRight className="size-4" /></button>
            </div>
            <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">{WEEK.map((w) => <div key={w}>{w}</div>)}</div>
            <AnimatePresence mode="wait">
              <motion.div key={month} initial={{ opacity: 0, x: dir * 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -dir * 30 }} transition={{ duration: 0.25 }} className="mt-2 grid grid-cols-7 gap-2">
                {cells.map((d, i) => {
                  if (!d) return <div key={i} />;
                  const info = byDay.get(d); const out = goesOut.get(d)?.length || 0;
                  return (
                    <motion.button key={d} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} onClick={() => setPicked(d)}
                      className={clsx("relative flex aspect-square flex-col rounded-xl border p-2 text-left transition-colors md:aspect-[1.15]",
                        picked === d ? "border-pink-500/60 bg-pink-500/10" : "border-white/5 bg-white/[.02] hover:border-white/15",
                        d < today && "opacity-60")}>
                      <span className={clsx("text-sm font-semibold", d === today && "grid size-6 place-items-center rounded-full bg-gradient-to-br from-amber-500 to-pink-500 text-white")}>{Number(d.slice(8))}</span>
                      <div className="mt-auto flex flex-wrap gap-1">
                        {info?.posted ? <Dot c="bg-emerald-400" n={info.posted} /> : null}
                        {info?.ready ? <Dot c="bg-amber-400" n={info.ready} /> : null}
                        {info?.pending ? <Dot c="bg-zinc-400" n={info.pending} /> : null}
                      </div>
                      {out > 0 && <span className="absolute right-1.5 top-1.5 rounded-md bg-pink-500/25 px-1 text-[10px] font-bold text-pink-200">{out}↑</span>}
                    </motion.button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
            <div className="mt-5 flex flex-wrap gap-4 text-xs text-[var(--color-muted)]">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald-400" /> posted</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-amber-400" /> ready</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-zinc-400" /> needs video</span>
              <span className="flex items-center gap-1.5"><span className="rounded bg-pink-500/25 px-1 text-[10px] text-pink-200">2↑</span> goes out that day</span>
            </div>
          </Card>

          <Card delay={0.1}>
            <h3 className="font-semibold">{fmtDate(picked)}</h3>
            <p className="mb-4 text-xs text-[var(--color-muted)]">What goes out that day</p>
            <div className="space-y-2">
              {slotsFor.map((s: any, i: number) => (
                <motion.div key={s.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="flex gap-3 rounded-xl border border-white/5 bg-white/[.02] p-3">
                  <div className="flex w-16 shrink-0 items-center gap-1 text-xs font-semibold text-[var(--color-muted)]"><Clock className="size-3" />{new Date(s.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}</div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{s.title}</div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--color-muted)]"><StatusBadge status={s.status} /> from {fmtDate(s.date)}</div>
                  </div>
                </motion.div>
              ))}
              {!slotsFor.length && <div className="rounded-xl border border-white/5 bg-white/[.02] p-3 text-sm text-[var(--color-muted)]">{picked < today ? "—" : "Nothing planned. Upload videos for this date."}</div>}
            </div>
            {byDay.get(picked) && <p className="mt-4 text-xs text-[var(--color-muted)]">{byDay.get(picked)!.n} video(s) are filed under this day.</p>}
          </Card>
        </div>
      )}
    </>
  );
}

function Dot({ c, n }: { c: string; n: number }) {
  return <span className="flex items-center gap-0.5 text-[10px] text-[var(--color-muted)]"><span className={clsx("size-1.5 rounded-full", c)} />{n}</span>;
}

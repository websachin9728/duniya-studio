"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, CloudUpload, Film, HardDrive, RefreshCw, Send, Sparkles, XCircle } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { toast } from "sonner";
import { ago, api, fmtBytes, fmtDate, fmtNum, fmtWhen, useApi } from "@/lib/client";
import { AsyncButton, Card, Countdown, Empty, PLATFORM_UI, PageHeader, Skeleton, Stat, StatusBadge, clsx, type PlatformKey } from "@/components/ui";

export default function Dashboard() {
  const { data: d, loading, reload } = useApi("dashboard");

  const sync = async () => {
    try { const r = await api("sync"); toast.success(`Synced: ${r.total} videos, ${r.added} new`); reload({ refresh: true }); }
    catch (e: any) { toast.error(e.message); }
  };

  if (!d) return <DashSkeleton />;

  const c = d.counts;
  const live = d.live || {};

  return (
    <>
      <PageHeader title="Dashboard" sub={d.last_sync ? `Drive synced ${ago(new Date(d.last_sync * 1000).toISOString())}` : "Not synced yet"}>
        <AsyncButton onClick={sync} disabled={!d.configured}><RefreshCw className="size-4" /> Sync Drive</AsyncButton>
        <Link href="/upload" className="btn btn-primary"><CloudUpload className="size-4" /> Upload videos</Link>
      </PageHeader>

      {!d.configured && <SetupBanner />}

      {/* hero: next post */}
      <Card className="relative mb-6 overflow-hidden p-0">
        <div className="absolute inset-0 bg-gradient-to-r from-amber-500/15 via-pink-500/10 to-violet-500/15" />
        <div className="relative grid gap-6 p-6 md:grid-cols-[1.3fr_1fr] md:p-8">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300"><Clock className="size-3.5" /> Next post in</div>
            <div className="mt-2 text-5xl font-bold md:text-6xl">{d.next_slot ? <Countdown to={d.next_slot} /> : "—"}</div>
            <div className="mt-2 text-sm text-[var(--color-muted)]">{fmtWhen(d.next_slot)} IST · slots {d.slots.join(", ")}</div>
            {d.schedule[0] ? (
              <div className="mt-5 flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-white/10"><Send className="size-4" /></span>
                <div className="min-w-0">
                  <div className="truncate font-semibold">{d.schedule[0].title}</div>
                  <div className="text-xs text-[var(--color-muted)]">{fmtWhen(d.schedule[0].at)} · <StatusBadge status={d.schedule[0].status} /></div>
                </div>
              </div>
            ) : <p className="mt-5 text-sm text-amber-200/80">Queue is empty. Upload the next day&apos;s videos.</p>}
          </div>
          <div className="grid grid-cols-3 gap-3 self-center">
            {(Object.keys(PLATFORM_UI) as PlatformKey[]).map((p, i) => {
              const P = PLATFORM_UI[p];
              const on = d.platforms[p]?.on;
              const chk = p === "instagram" ? live.checks?.instagram : p === "youtube" ? live.checks?.youtube : live.checks?.facebook;
              return (
                <motion.div key={p} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }} className={clsx("glass flex flex-col items-center gap-2 p-4 text-center", !on && "opacity-40")}>
                  <P.Icon className={clsx("size-7", P.color)} />
                  <div className="text-xs font-semibold">{P.label}</div>
                  <div className="flex items-center gap-1 text-[11px]">
                    {!on ? <span className="text-[var(--color-muted)]">Off</span> : chk?.ok ? <><CheckCircle2 className="size-3 text-emerald-400" /> Connected</> : chk ? <><XCircle className="size-3 text-red-400" /> Error</> : <span className="text-[var(--color-muted)]">Not set</span>}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Posted today" value={d.today} icon={<Send className="size-4" />} tint="#10b981" delay={0.05} foot={`of ${d.slots.length} slots`} />
        <Stat label="Ready in queue" value={c.ready} icon={<Film className="size-4" />} tint="#f59e0b" delay={0.1} foot={c.ready ? `fills ${c.ready} slot${c.ready === 1 ? "" : "s"} (${d.slots.length} a day)` : "nothing waiting"} />
        <Stat label="Total posted" value={c.posted} icon={<CheckCircle2 className="size-4" />} tint="#ec4899" delay={0.15} />
        <Stat label="Need attention" value={c.failed + c.draft} icon={<AlertTriangle className="size-4" />} tint="#ef4444" delay={0.2} foot={`${c.failed} failed · ${c.draft} without video`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card delay={0.2} className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold">Coming up</h3>
            <Link href="/calendar" className="text-xs text-[var(--color-muted)] hover:text-white">Full schedule →</Link>
          </div>
          {d.schedule.length ? (
            <ol className="relative space-y-1 border-l border-white/10 pl-5">
              {d.schedule.map((s: any, i: number) => (
                <motion.li key={s.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.04 }} className="relative rounded-xl px-3 py-2.5 hover:bg-white/[.03]">
                  <span className={clsx("absolute -left-[27px] top-4 size-3 rounded-full border-2 border-[#0b0b12]", s.status === "ready" ? "bg-amber-400" : "bg-zinc-500")} />
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{s.title}</div>
                      <div className="text-xs text-[var(--color-muted)]">{fmtWhen(s.at)} · day {fmtDate(s.date)}</div>
                    </div>
                    <StatusBadge status={s.status} />
                  </div>
                </motion.li>
              ))}
            </ol>
          ) : <Empty icon={<Sparkles className="size-6" />} title="Nothing scheduled" text="Upload a day folder and it will show up here." />}
        </Card>

        <div className="space-y-6">
          <Card delay={0.25}>
            <h3 className="mb-3 font-semibold">Posts · last 14 days</h3>
            <div className="h-36">
              <ResponsiveContainer>
                <BarChart data={fill14(d.week)}>
                  <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f59e0b" /><stop offset="1" stopColor="#ec4899" /></linearGradient></defs>
                  <XAxis dataKey="label" tick={{ fill: "#6b6b80", fontSize: 10 }} axisLine={false} tickLine={false} interval={1} />
                  <Tooltip cursor={{ fill: "rgba(255,255,255,.04)" }} contentStyle={{ background: "#12121a", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12 }} />
                  <Bar dataKey="n" name="Posts" fill="url(#g1)" radius={[6, 6, 2, 2]} animationDuration={900} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card delay={0.3}>
            <h3 className="mb-3 font-semibold">Accounts</h3>
            <div className="space-y-3 text-sm">
              {live.youtube && <Row icon={<PLATFORM_UI.youtube.Icon className="size-4 text-[var(--color-yt)]" />} name={live.youtube.title} meta={`${fmtNum(live.youtube.subscribers)} subs · ${fmtNum(live.youtube.views)} views`} />}
              {live.facebook && <Row icon={<PLATFORM_UI.facebook.Icon className="size-4 text-[var(--color-fb)]" />} name={live.facebook.name} meta={`${fmtNum(live.facebook.followers)} followers`} />}
              {live.instagram && <Row icon={<PLATFORM_UI.instagram.Icon className="size-4 text-[var(--color-ig)]" />} name={`@${live.instagram.username}`} meta={`${fmtNum(live.instagram.followers)} followers`} />}
              {live.drive && (
                <div>
                  <Row icon={<HardDrive className="size-4 text-emerald-400" />} name="Google Drive" meta={`${fmtBytes(live.drive.usage)} of ${fmtBytes(live.drive.limit)}`} />
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, (live.drive.usage / Math.max(1, live.drive.limit)) * 100)}%` }} transition={{ duration: 1, delay: 0.4 }} className={clsx("h-full rounded-full", live.drive.usage / live.drive.limit > 0.85 ? "bg-red-500" : "bg-gradient-to-r from-emerald-400 to-teal-400")} />
                  </div>
                </div>
              )}
              {Object.entries(live.checks || {}).filter(([, v]: any) => !v.ok).map(([k, v]: any) => (
                <div key={k} className="rounded-lg border border-red-500/20 bg-red-500/10 p-2 text-xs text-red-300"><b className="capitalize">{k}:</b> {v.error}</div>
              ))}
              {!Object.keys(live.checks || {}).length && <p className="text-[var(--color-muted)]">Connect your accounts in Settings.</p>}
            </div>
            {d.configured && <button onClick={() => reload({ refresh: true })} disabled={loading} className="mt-4 text-xs text-[var(--color-muted)] hover:text-white">{loading ? "Checking…" : "Re-check accounts"}</button>}
          </Card>
        </div>
      </div>

      <Card delay={0.35} className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">Recent activity</h3>
          <Link href="/activity" className="text-xs text-[var(--color-muted)] hover:text-white">All activity →</Link>
        </div>
        {d.activity.length ? (
          <div className="grid gap-x-8 md:grid-cols-2">
            {d.activity.map((a: any, i: number) => (
              <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 + i * 0.03 }} className="flex items-center justify-between gap-3 border-b border-white/5 py-2.5 text-sm">
                <span className="truncate">{a.message}</span>
                <span className="shrink-0 text-xs text-[var(--color-muted)]">{ago(a.created_at)}</span>
              </motion.div>
            ))}
          </div>
        ) : <p className="text-sm text-[var(--color-muted)]">No activity yet.</p>}
      </Card>
    </>
  );
}

function Row({ icon, name, meta }: { icon: React.ReactNode; name: string; meta: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-8 place-items-center rounded-lg bg-white/5">{icon}</span>
      <div className="min-w-0"><div className="truncate font-medium">{name}</div><div className="text-xs text-[var(--color-muted)]">{meta}</div></div>
    </div>
  );
}

function fill14(week: { d: string; n: number }[]) {
  const map = new Map(week.map((w) => [w.d.slice(0, 10), Number(w.n)]));
  const out = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() + 5.5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10);
    out.push({ label: d.slice(8), n: map.get(d) || 0 });
  }
  return out;
}

function SetupBanner() {
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
      <div className="flex items-center gap-3">
        <AlertTriangle className="size-5 text-amber-400" />
        <div>
          <div className="font-semibold">Finish setup</div>
          <div className="text-sm text-amber-100/70">Add your Google keys and the Drive folder ID so the app can read and upload videos.</div>
        </div>
      </div>
      <Link href="/settings" className="btn btn-primary">Open settings</Link>
    </motion.div>
  );
}

function DashSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-52 w-full" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-80 lg:col-span-2" /><Skeleton className="h-80" /></div>
    </div>
  );
}

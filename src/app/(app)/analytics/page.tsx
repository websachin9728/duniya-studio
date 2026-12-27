"use client";
import { motion } from "motion/react";
import { AlertTriangle, BarChart3, Eye, Heart, MessageCircle, RefreshCw, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtNum, fmtWhen, useApi } from "@/lib/client";
import { AsyncButton, Card, Empty, PLATFORM_UI, PageHeader, Skeleton, Stat, Thumb, clsx, type PlatformKey } from "@/components/ui";

const TIP = { background: "#12121a", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12, fontSize: 12 };
const AXIS = { fill: "#8b8ba3", fontSize: 11 };
const KEYS: PlatformKey[] = ["youtube", "facebook", "instagram"];

export default function AnalyticsPage() {
  const { data, reload } = useApi("analytics");
  const [sort, setSort] = useState<"views" | "likes" | "comments" | "date">("views");

  const per = useMemo(() => {
    const m = new Map<number, Record<string, { views: number; likes: number; comments: number }>>();
    for (const s of data?.latest || []) {
      const o = m.get(s.video_id) || {};
      o[s.platform] = { views: +s.views, likes: +s.likes, comments: +s.comments };
      m.set(s.video_id, o);
    }
    return m;
  }, [data]);

  const totals = useMemo(() => {
    const t = { views: 0, likes: 0, comments: 0 };
    const byP: Record<string, number> = {};
    for (const o of per.values()) for (const [p, s] of Object.entries(o)) { t.views += s.views; t.likes += s.likes; t.comments += s.comments; byP[p] = (byP[p] || 0) + s.views; }
    return { ...t, byP };
  }, [per]);

  const trend = useMemo(() => {
    const m = new Map<string, any>();
    for (const r of data?.trend || []) { const d = String(r.d).slice(0, 10); m.set(d, { ...(m.get(d) || { d: d.slice(5) }), [r.platform]: +r.views }); }
    return [...m.values()];
  }, [data]);

  const rows = useMemo(() => {
    const list = (data?.posted || []).map((v: any) => {
      const o = per.get(v.id) || {};
      const sum = (k: "views" | "likes" | "comments") => Object.values(o).reduce((a, s: any) => a + s[k], 0);
      return { ...v, stats: o, views: sum("views"), likes: sum("likes"), comments: sum("comments") };
    });
    return list.sort((a: any, b: any) => (sort === "date" ? String(b.posted_at).localeCompare(String(a.posted_at)) : b[sort] - a[sort]));
  }, [data, per, sort]);

  if (!data) return <div className="space-y-6"><Skeleton className="h-10 w-48" /><div className="grid grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-80" /></div>;

  const privateCount = Object.values(data.privacy || {}).filter((p) => p === "private").length;
  const shown = KEYS.filter((k) => trend.some((t) => t[k]));

  return (
    <>
      <PageHeader title="Analytics" sub="Views, likes and comments of your posted videos. Numbers refresh every 30 minutes.">
        <AsyncButton onClick={() => reload({ refresh: true })}><RefreshCw className="size-4" /> Refresh now</AsyncButton>
      </PageHeader>

      {data.errors?.map((e: string) => <div key={e} className="mb-3 rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-300">{e}</div>)}
      {privateCount > 0 && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />
          <div><b>{privateCount} YouTube video{privateCount > 1 ? "s are" : " is"} private.</b> Until Google approves the API audit, uploads stay private. Make them Public in YouTube Studio.</div>
        </motion.div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Videos posted" value={data.posted.length} icon={<Send className="size-4" />} tint="#f59e0b" />
        <Stat label="Total views" value={totals.views} icon={<Eye className="size-4" />} tint="#ec4899" delay={0.05} />
        <Stat label="Likes" value={totals.likes} icon={<Heart className="size-4" />} tint="#f43f5e" delay={0.1} />
        <Stat label="Comments" value={totals.comments} icon={<MessageCircle className="size-4" />} tint="#8b5cf6" delay={0.15} />
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {KEYS.map((k, i) => {
          const P = PLATFORM_UI[k];
          const views = totals.byP[k] || 0;
          return (
            <Card key={k} delay={0.1 + i * 0.05} className="flex items-center gap-4">
              <span className="grid size-12 place-items-center rounded-2xl bg-white/5"><P.Icon className={clsx("size-6", P.color)} /></span>
              <div className="flex-1">
                <div className="text-xs text-[var(--color-muted)]">{P.label}</div>
                <div className="text-xl font-bold tabular-nums">{fmtNum(views)} <span className="text-xs font-normal text-[var(--color-muted)]">views</span></div>
                <div className="text-xs text-[var(--color-muted)]">{data.platform[k]} posts</div>
              </div>
              {totals.views > 0 && <div className="h-2 w-24 overflow-hidden rounded-full bg-white/5">
                <motion.div initial={{ width: 0 }} animate={{ width: `${totals.views ? (views / totals.views) * 100 : 0}%` }} transition={{ duration: 1, delay: 0.3 }} className="h-full rounded-full" style={{ background: P.hex }} />
              </div>}
            </Card>
          );
        })}
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card delay={0.2} className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Total views by day</h3>
            {shown.length > 1 && <div className="flex gap-4 text-xs text-[var(--color-muted)]">{shown.map((k) => <span key={k} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: PLATFORM_UI[k].hex }} />{PLATFORM_UI[k].label}</span>)}</div>}
          </div>
          <div className="h-72">
            {trend.length > 1 ? (
              <ResponsiveContainer>
                <LineChart data={trend} margin={{ left: -10, right: 10 }}>
                  <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
                  <XAxis dataKey="d" tick={AXIS} axisLine={false} tickLine={false} />
                  <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => fmtNum(v)} />
                  <Tooltip contentStyle={TIP} cursor={{ stroke: "rgba(255,255,255,.2)" }} formatter={(v: any, n: any) => [fmtNum(v), PLATFORM_UI[n as PlatformKey]?.label || n]} />
                  {shown.map((k) => <Line key={k} type="monotone" dataKey={k} stroke={PLATFORM_UI[k].hex} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: "#12121a", strokeWidth: 2 }} animationDuration={1000} />)}
                </LineChart>
              </ResponsiveContainer>
            ) : <Empty icon={<BarChart3 className="size-6" />} title="The trend starts tomorrow" text="Views are saved once a day, so the line appears after two days of data." />}
          </div>
        </Card>
        <Card delay={0.25}>
          <h3 className="mb-4 font-semibold">Videos posted · 30 days</h3>
          <div className="h-72">
            {!(data.per_day || []).length ? <Empty icon={<Send className="size-6" />} title="No posts in 30 days" /> : <ResponsiveContainer>
              <BarChart data={(data.per_day || []).map((r: any) => ({ d: String(r.d).slice(5, 10), n: +r.n }))} margin={{ left: -20 }}>
                <defs><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f59e0b" /><stop offset="1" stopColor="#ec4899" /></linearGradient></defs>
                <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
                <XAxis dataKey="d" tick={AXIS} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TIP} cursor={{ fill: "rgba(255,255,255,.04)" }} formatter={(v: any) => [v, "Videos"]} />
                <Bar dataKey="n" fill="url(#g2)" radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={900} />
              </BarChart>
            </ResponsiveContainer>}
          </div>
        </Card>
      </div>

      <Card delay={0.3} className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h3 className="font-semibold">Every posted video</h3>
          <select className="input w-auto py-1.5 text-sm" value={sort} onChange={(e) => setSort(e.target.value as any)}>
            <option value="views">Most views</option><option value="likes">Most likes</option><option value="comments">Most comments</option><option value="date">Newest</option>
          </select>
        </div>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>#</th><th>Video</th><th>Posted</th>{KEYS.map((k) => <th key={k} className="text-right">{PLATFORM_UI[k].label}</th>)}<th className="text-right">Views</th><th className="text-right">Likes</th><th className="text-right">Comments</th></tr></thead>
              <tbody>
                {rows.map((v: any, i: number) => (
                  <motion.tr key={v.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 20) * 0.02 }}>
                    <td className="text-[var(--color-muted)]">{i + 1}</td>
                    <td className="max-w-[340px]"><div className="flex items-center gap-3"><Thumb id={v.id} has={v.has_thumbnail} title={v.title} className="h-9 w-14" /><span className="truncate">{v.title}</span></div></td>
                    <td className="whitespace-nowrap text-xs text-[var(--color-muted)]">{fmtWhen(v.posted_at)}</td>
                    {KEYS.map((k) => {
                      const id = v[k === "youtube" ? "yt_id" : k === "facebook" ? "fb_id" : "ig_id"];
                      return <td key={k} className="text-right tabular-nums">{id ? <a href={PLATFORM_UI[k].link(id)} target="_blank" rel="noreferrer" className="hover:underline">{fmtNum(v.stats[k]?.views)}</a> : <span className="text-white/20">—</span>}{k === "youtube" && data.privacy?.[v.yt_id] === "private" && <span className="ml-1 text-[10px] text-amber-400">private</span>}</td>;
                    })}
                    <td className="text-right font-semibold tabular-nums">{fmtNum(v.views)}</td>
                    <td className="text-right tabular-nums">{fmtNum(v.likes)}</td>
                    <td className="text-right tabular-nums">{fmtNum(v.comments)}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={<Send className="size-6" />} title="Nothing posted yet" text="Stats show up here once a video is posted on every platform that is switched on." />}
      </Card>
    </>
  );
}

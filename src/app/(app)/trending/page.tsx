"use client";
import { AnimatePresence, motion } from "motion/react";
import { Copy, ExternalLink, Flame, Hash, Pencil, Plus, RefreshCw, Search, TrendingUp, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, fmtNum } from "@/lib/client";
import { AsyncButton, Card, Empty, PageHeader, Skeleton, clsx } from "@/components/ui";

const CATS: [string, string][] = [
  ["0", "All"], ["24", "Entertainment"], ["1", "Film & Animation"], ["10", "Music"], ["22", "People & Blogs"],
  ["23", "Comedy"], ["27", "Education"], ["20", "Gaming"], ["25", "News"], ["26", "Howto & Style"], ["17", "Sports"],
];
const DAYS: [number, string][] = [[1, "24 hours"], [3, "3 days"], [7, "7 days"], [30, "30 days"]];

const ago = (iso: string) => {
  const h = (Date.now() - Date.parse(iso)) / 3600e3;
  return h < 1 ? "just now" : h < 24 ? `${Math.floor(h)} h ago` : `${Math.floor(h / 24)} d ago`;
};
const copy = async (text: string, what = "Copied") => { await navigator.clipboard.writeText(text); toast.success(what); };

export default function TrendingPage() {
  const [kind, setKind] = useState<"topic" | "india">("topic");
  const [cat, setCat] = useState("0");
  const [topic, setTopic] = useState("");
  const [days, setDays] = useState(7);
  const [topics, setTopics] = useState<string[]>([]);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(false);
  const [only, setOnly] = useState<"all" | "short" | "long">("all");
  const [picked, setPicked] = useState<string[]>([]);

  const load = async (refresh = false, t = topic) => {
    setLoading(true); setErr("");
    try {
      const r = await api("trending", { kind, category: cat, topic: t, days, refresh });
      setTopics(r.topics); setData(r.result);
      if (!t && kind === "topic") setTopic(r.topics[0] || "");
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [kind, cat, days]);

  const pickTopic = (t: string) => { setTopic(t); load(false, t); };
  const saveTopics = async (list: string[]) => {
    try { const r = await api("trending.topics", { topics: list }); setTopics(r.topics); toast.success("Topics saved"); }
    catch (e: any) { toast.error(e.message); }
  };
  const videos = (data?.videos || []).filter((v: any) => only === "all" || (only === "short" ? v.short : !v.short));
  const toggleTag = (t: string) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));

  return (
    <>
      <PageHeader title="Trending" sub="What is going viral right now: pick a topic, copy its hashtags and make your next video around it.">
        <AsyncButton onClick={() => load(true)} disabled={loading}><RefreshCw className="size-4" /> Refresh</AsyncButton>
      </PageHeader>

      <div className="mb-5 inline-flex rounded-2xl bg-white/[.04] p-1">
        {([["topic", "My topics", Search], ["india", "YouTube India trending", TrendingUp]] as const).map(([k, l, I]) => (
          <button key={k} onClick={() => setKind(k)} className={clsx("relative flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-medium", kind === k ? "text-white" : "text-[var(--color-muted)] hover:text-white")}>
            {kind === k && <motion.span layoutId="trend-tab" className="absolute inset-0 rounded-xl bg-gradient-to-r from-amber-500/30 to-pink-500/30" />}
            <I className="relative size-4" /><span className="relative">{l}</span>
          </button>
        ))}
      </div>

      <Card className="mb-6">
        {kind === "topic" ? (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {topics.map((t) => (
                <motion.button key={t} whileTap={{ scale: 0.94 }} onClick={() => pickTopic(t)}
                  className={clsx("rounded-xl border px-3 py-1.5 text-sm", topic === t ? "border-pink-400/50 bg-pink-400/15 text-pink-100" : "border-white/10 text-[var(--color-muted)] hover:text-white")}>
                  {t}
                </motion.button>
              ))}
              <button onClick={() => setEdit(true)} className="flex items-center gap-1 rounded-xl px-3 py-1.5 text-sm text-[var(--color-muted)] hover:text-white"><Pencil className="size-3.5" /> Edit topics</button>
            </div>
            <form className="mt-4 flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); load(); }}>
              <div className="relative min-w-64 flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted)]" />
                <input className="input pl-9" placeholder="Any topic, e.g. Khatu Shyam bhajan" value={topic} onChange={(e) => setTopic(e.target.value)} />
              </div>
              <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {DAYS.map(([d, l]) => <option key={d} value={d}>Last {l}</option>)}
              </select>
              <button className="btn btn-primary" disabled={loading || !topic.trim()}><Search className="size-4" /> Search</button>
            </form>
            <p className="mt-2 text-[11px] text-[var(--color-muted)]">Most viewed videos on this topic uploaded in that time, India, Hindi first. Each new search uses some of YouTube&apos;s daily limit, so results are kept for 3 hours.</p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {CATS.map(([id, l]) => (
              <button key={id} onClick={() => setCat(id)} className={clsx("rounded-xl border px-3 py-1.5 text-sm", cat === id ? "border-amber-400/50 bg-amber-400/15 text-amber-100" : "border-white/10 text-[var(--color-muted)] hover:text-white")}>{l}</button>
            ))}
          </div>
        )}
      </Card>

      {err && <Card className="mb-6 border-red-500/30 text-sm text-red-300">{err}</Card>}
      {loading && !data ? <Skeleton className="h-96" /> : data && (
        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm text-[var(--color-muted)]">{videos.length} videos · updated {ago(data.fetched)}{data.cached ? " (saved copy)" : ""}</div>
              <div className="inline-flex rounded-xl bg-white/[.04] p-1 text-xs">
                {([["all", "All"], ["short", "Shorts"], ["long", "Long videos"]] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setOnly(k)} className={clsx("rounded-lg px-3 py-1", only === k ? "bg-white/10 text-white" : "text-[var(--color-muted)]")}>{l}</button>
                ))}
              </div>
            </div>
            {!videos.length ? <Empty icon={<Flame className="size-6" />} title="Nothing found" text="Try another topic or a longer time range." /> : (
              <div className={clsx("grid gap-4 sm:grid-cols-2 2xl:grid-cols-3 transition-opacity", loading && "opacity-50")}>
                {videos.map((v: any, i: number) => <VideoCard key={v.id} v={v} i={i} />)}
              </div>
            )}
          </div>

          <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-semibold"><Hash className="size-4 text-pink-300" />Top hashtags</h3>
                <button className="btn btn-ghost py-1 text-xs" onClick={() => copy((picked.length ? picked : data.hashtags.slice(0, 15).map((h: any) => h.tag)).join(" "), picked.length ? `${picked.length} hashtags copied` : "Top 15 copied")}>
                  <Copy className="size-3.5" /> {picked.length ? `Copy ${picked.length}` : "Copy top 15"}
                </button>
              </div>
              <p className="mb-3 text-[11px] text-[var(--color-muted)]">Used most by these videos. Tap to pick the ones you want, then copy into your Description_Hashtags.txt.</p>
              {!data.hashtags.length ? <p className="text-sm text-[var(--color-muted)]">No hashtags in these videos.</p> : (
                <div className="flex flex-wrap gap-1.5">
                  {data.hashtags.map((h: any, i: number) => (
                    <motion.button key={h.tag} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 30) * 0.015 }}
                      onClick={() => toggleTag(h.tag)} title={`${h.count} videos · ${fmtNum(h.views)} views`}
                      className={clsx("rounded-lg border px-2 py-1 text-xs", picked.includes(h.tag) ? "border-pink-400/60 bg-pink-500/20 text-pink-100" : "border-white/10 bg-white/[.03] text-white/80 hover:border-white/25")}>
                      {h.tag} <span className="text-[10px] text-[var(--color-muted)]">{h.count}</span>
                    </motion.button>
                  ))}
                </div>
              )}
              {picked.length > 0 && <button className="mt-3 text-xs text-[var(--color-muted)] hover:text-white" onClick={() => setPicked([])}>Clear picked</button>}
            </Card>
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">Top tags (keywords)</h3>
                <button className="btn btn-ghost py-1 text-xs" onClick={() => copy(data.tags.slice(0, 20).map((t: any) => t.tag).join(", "), "Top 20 tags copied")}><Copy className="size-3.5" /> Copy</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.tags.slice(0, 30).map((t: any) => <span key={t.tag} className="rounded-lg bg-white/[.05] px-2 py-1 text-xs text-white/75">{t.tag} <span className="text-[10px] text-[var(--color-muted)]">{t.count}</span></span>)}
                {!data.tags.length && <p className="text-sm text-[var(--color-muted)]">These videos have no public tags.</p>}
              </div>
            </Card>
            <Card className="text-xs leading-relaxed text-[var(--color-muted)]">
              <b className="text-white">How to use it:</b> look at the videos with the most <b className="text-amber-200">views per hour</b>, they are rising right now. Make your own version of the idea, put 5 to 15 of these hashtags in your txt, and keep the title close to how people search. Never re-upload someone else&apos;s video.
            </Card>
          </div>
        </div>
      )}

      <AnimatePresence>{edit && <TopicsModal topics={topics} onClose={() => setEdit(false)} onSave={(l) => { saveTopics(l); setEdit(false); }} />}</AnimatePresence>
    </>
  );
}

function VideoCard({ v, i }: { v: any; i: number }) {
  const hot = v.perHour >= 5000;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }} className="glass glass-hover flex flex-col overflow-hidden rounded-2xl">
      <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" className="relative block aspect-video overflow-hidden bg-black/40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={v.thumb} alt="" className="size-full object-cover transition-transform duration-500 hover:scale-105" loading="lazy" />
        <span className="absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold">{v.short ? "SHORT" : `${Math.floor(v.seconds / 60)}:${String(v.seconds % 60).padStart(2, "0")}`}</span>
        {hot && <span className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-gradient-to-r from-amber-500 to-pink-500 px-1.5 py-0.5 text-[10px] font-bold"><Flame className="size-3" />RISING</span>}
      </a>
      <div className="flex flex-1 flex-col p-3">
        <div className="line-clamp-2 text-sm font-medium leading-snug">{v.title}</div>
        <div className="mt-1 truncate text-xs text-[var(--color-muted)]">{v.channel} · {ago(v.published)}</div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
          <span><b>{fmtNum(v.views)}</b> <span className="text-[var(--color-muted)]">views</span></span>
          <span className={clsx(hot && "text-amber-200")}><b>{fmtNum(v.perHour)}</b> <span className="text-[var(--color-muted)]">/hour</span></span>
          <span className="text-[var(--color-muted)]">{fmtNum(v.likes)} likes</span>
        </div>
        {v.hashtags.length > 0 && <div className="mt-2 line-clamp-2 text-[11px] text-pink-200/80">{v.hashtags.slice(0, 8).join(" ")}</div>}
        <div className="mt-auto flex gap-1 pt-3">
          <button className="btn btn-ghost flex-1 py-1 text-xs" onClick={() => copy(v.title, "Title copied")}><Copy className="size-3" /> Title</button>
          <button className="btn btn-ghost flex-1 py-1 text-xs" disabled={!v.hashtags.length} onClick={() => copy(v.hashtags.join(" "), "Hashtags copied")}><Hash className="size-3" /> Tags</button>
          <a className="btn btn-ghost py-1 text-xs" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer"><ExternalLink className="size-3" /></a>
        </div>
      </div>
    </motion.div>
  );
}

function TopicsModal({ topics, onClose, onSave }: { topics: string[]; onClose: () => void; onSave: (l: string[]) => void }) {
  const [list, setList] = useState(topics);
  const [add, setAdd] = useState("");
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur" onClick={onClose}>
      <motion.div initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }} className="glass w-full max-w-md rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-1 text-lg font-semibold">Your topics</h3>
        <p className="mb-4 text-sm text-[var(--color-muted)]">Quick buttons for the things you make videos about (up to 15).</p>
        <div className="mb-4 flex flex-wrap gap-2">
          {list.map((t) => <span key={t} className="flex items-center gap-1 rounded-xl bg-white/[.06] px-3 py-1.5 text-sm">{t}<button onClick={() => setList(list.filter((x) => x !== t))} className="text-[var(--color-muted)] hover:text-red-300"><X className="size-3.5" /></button></span>)}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (add.trim() && list.length < 15) { setList([...list, add.trim()]); setAdd(""); } }}>
          <input className="input" placeholder="Add a topic" value={add} onChange={(e) => setAdd(e.target.value)} />
          <button className="btn btn-ghost"><Plus className="size-4" /></button>
        </form>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => onSave(list)}>Save</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

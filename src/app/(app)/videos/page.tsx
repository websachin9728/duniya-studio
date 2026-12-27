"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { Film, ImageIcon, ListVideo, Pencil, RotateCcw, Search, Send, Trash2, Upload as UploadIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, fmtBytes, fmtDate, fmtWhen, useApi } from "@/lib/client";
import { AsyncButton, Card, Empty, Modal, PLATFORM_UI, PageHeader, Skeleton, StatusBadge, Thumb, clsx, type PlatformKey } from "@/components/ui";
import { formats } from "@/components/formats";

const TABS = [
  { k: "all", label: "All" }, { k: "ready", label: "Ready" }, { k: "draft", label: "Needs video" },
  { k: "uploading", label: "Uploading" }, { k: "posting", label: "Posting now" }, { k: "posted", label: "Posted" }, { k: "failed", label: "Failed" },
];

export default function VideosPage() {
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { const t = setTimeout(() => setSearch(q), 300); return () => clearTimeout(t); }, [q]);
  const { data, loading, reload } = useApi("videos.list", { status: tab, search }, [tab, search]);
  const [edit, setEdit] = useState<any>(null);
  const [del, setDel] = useState<any>(null);
  const [post, setPost] = useState<any>(null);

  /* while something is being posted, check Drive every 20 s so the status and links update by themselves */
  const busy = data?.videos?.some((v: any) => v.status === "posting");
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(async () => { try { await api("sync"); } catch { /* next time */ } reload(); }, 20000);
    return () => clearInterval(t);
  }, [busy, reload]);

  const counts = data?.counts || {};
  const all = Object.values(counts).reduce((a: number, b: any) => a + Number(b), 0);

  return (
    <>
      <PageHeader title="Videos" sub="Everything in your Drive folder, in posting order.">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted)]" />
          <input className="input w-64 pl-9" placeholder="Search title or hashtags" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <AsyncButton onClick={async () => { await api("sync"); await reload(); toast.success("Synced with Drive"); }}>Sync</AsyncButton>
      </PageHeader>

      <div className="mb-5 flex flex-wrap gap-1 rounded-2xl bg-black/25 p-1">
        {TABS.map((t) => (
          <button key={t.k} onClick={() => setTab(t.k)} className={clsx("relative rounded-xl px-4 py-2 text-sm font-medium transition-colors", tab === t.k ? "text-white" : "text-[var(--color-muted)] hover:text-white")}>
            {tab === t.k && <motion.span layoutId="vtab" className="absolute inset-0 rounded-xl bg-white/10" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
            <span className="relative">{t.label} <span className="ml-1 text-xs opacity-60">{t.k === "all" ? all : counts[t.k] ?? 0}</span></span>
          </button>
        ))}
      </div>

      <Card className="overflow-hidden p-0">
        {!data ? (
          <div className="space-y-3 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : data.videos.length === 0 ? (
          <Empty icon={<Film className="size-6" />} title="No videos here" text={search ? "Nothing matches your search." : "Upload a day folder to get started."}>
            <Link href="/upload" className="btn btn-primary"><UploadIcon className="size-4" /> Upload</Link>
          </Empty>
        ) : (
          <div className={clsx("overflow-x-auto transition-opacity", loading && "opacity-60")}>
            <table className="tbl">
              <thead><tr><th>Video</th><th>Day</th><th>Status</th><th>Goes out / posted</th><th>Goes out as</th><th>Platforms</th><th>Size</th><th /></tr></thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {data.videos.map((v: any, i: number) => (
                    <motion.tr key={v.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i, 15) * 0.02 }}>
                      <td className="max-w-[380px]">
                        <div className="flex items-center gap-3">
                          <Thumb id={v.id} has={v.has_thumbnail} title={v.title} className="h-11 w-[72px]" />
                          <div className="min-w-0">
                            <div className="truncate font-medium" title={v.title}>{v.title}</div>
                            <div className="truncate text-xs text-[var(--color-muted)]">{v.folder_name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap">{fmtDate(v.post_date)} <span className="text-xs text-[var(--color-muted)]">#{v.position}</span></td>
                      <td><StatusBadge status={v.status} />{v.fails > 0 && v.status !== "posted" && <div className="mt-1 max-w-[220px] truncate text-[11px] text-red-300" title={v.error || ""}>{v.fails} failed {v.fails === 1 ? "try" : "tries"}{v.error ? `: ${v.error}` : ""}</div>}</td>
                      <td className="whitespace-nowrap text-sm">{v.status === "posted" ? fmtWhen(v.posted_at) : v.eta ? <span className="text-amber-200">{fmtWhen(v.eta)}</span> : <span className="text-[var(--color-muted)]">—</span>}</td>
                      <td><FormatCell v={v} fbDefault={data.posting?.fb_format} on={data.platforms} playlist={v.playlist || data.posting?.yt_playlist} /></td>
                      <td>
                        <div className="flex gap-1.5">
                          {(Object.keys(PLATFORM_UI) as PlatformKey[]).map((p) => {
                            const P = PLATFORM_UI[p];
                            const id = v[p === "youtube" ? "yt_id" : p === "facebook" ? "fb_id" : "ig_id"];
                            if (!data.platforms[p]?.on && !id) return null;
                            return id ? (
                              <a key={p} href={P.link(id)} target="_blank" rel="noreferrer" title={`Open on ${P.label}`} className={clsx("grid size-7 place-items-center rounded-lg bg-white/10 hover:bg-white/20", P.color)}><P.Icon className="size-3.5" /></a>
                            ) : (
                              <span key={p} title={`${P.label}: not yet`} className="grid size-7 place-items-center rounded-lg bg-white/[.03] text-white/20"><P.Icon className="size-3.5" /></span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-xs text-[var(--color-muted)]">{fmtBytes(v.video_size)}{!v.has_thumbnail && <ImageIcon className="ml-1 inline size-3 text-amber-400" aria-label="no thumbnail" />}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          {(v.status === "ready" || v.status === "failed") && <IconBtn title="Post now" onClick={() => setPost(v)}><Send className="size-4" /></IconBtn>}
                          {v.status === "failed" && <IconBtn title="Try again" onClick={async () => { await api("videos.retry", { id: v.id }); toast.success("Will be tried again"); reload(); }}><RotateCcw className="size-4" /></IconBtn>}
                          {v.status !== "posted" && v.status !== "posting" && <IconBtn title="Edit" onClick={() => setEdit(v)}><Pencil className="size-4" /></IconBtn>}
                          <IconBtn title="Delete" danger onClick={() => setDel(v)}><Trash2 className="size-4" /></IconBtn>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <EditModal video={edit} posting={data?.posting} platforms={data?.platforms} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
      <Modal open={!!post} onClose={() => setPost(null)} title="Post this video now?">
        <p className="text-sm text-[var(--color-muted)]">“{post?.title}” goes out right away on every platform that is switched on, without waiting for its time slot. The next videos keep their times.</p>
        <p className="mt-3 rounded-xl bg-white/[.04] p-3 text-xs text-[var(--color-muted)]">{data?.github ? "Runs on GitHub: your computer can be switched off." : "Runs on this computer: keep it on and online until it says Posted (a 600 MB video takes a few minutes)."}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setPost(null)}>Cancel</button>
          <AsyncButton className="btn btn-primary" onClick={async () => {
            try { const r = await api("videos.postnow", { id: post.id }); toast.success(r.via === "github" ? "Started on GitHub" : "Posting started"); setPost(null); reload(); }
            catch (e: any) { toast.error(e.message); }
          }}><Send className="size-4" /> Post now</AsyncButton>
        </div>
      </Modal>
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this video?">
        <p className="text-sm text-[var(--color-muted)]">“{del?.title}” and its folder will be removed from Google Drive (it goes to Drive&apos;s trash). {del?.status === "posted" && "Posts already on YouTube, Facebook or Instagram stay there."}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setDel(null)}>Cancel</button>
          <AsyncButton className="btn btn-danger" onClick={async () => { try { await api("videos.delete", { id: del.id }); toast.success("Deleted"); setDel(null); reload(); } catch (e: any) { toast.error(e.message); } }}><Trash2 className="size-4" /> Delete</AsyncButton>
        </div>
      </Modal>
    </>
  );
}

function FormatCell({ v, fbDefault, on, playlist }: { v: any; fbDefault?: string; on: any; playlist?: string }) {
  const f = formats(v, fbDefault);
  if (!f.yt && !f.fb) return <span className="text-xs text-[var(--color-muted)]">{v.video_name ? "Checking…" : "—"}</span>;
  const chip = (txt: string, cls: string) => <span className={clsx("rounded-md px-1.5 py-0.5 text-[11px] font-medium", cls)}>{txt}</span>;
  return (
    <div title={f.shape} className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1">
        {on?.youtube?.on && f.yt && chip(`YT ${f.yt}`, f.yt === "Short" ? "bg-red-500/15 text-red-300" : "bg-white/10 text-white/80")}
        {on?.facebook?.on && f.fb && chip(`FB ${f.fb}`, f.fb === "Reel" ? "bg-sky-500/15 text-sky-300" : "bg-white/10 text-white/80")}
      </div>
      {playlist && on?.youtube?.on && <span className="flex max-w-[160px] items-center gap-1 truncate text-[11px] text-[var(--color-muted)]"><ListVideo className="size-3 shrink-0" />{playlist}</span>}
    </div>
  );
}

function IconBtn({ children, onClick, title, danger }: { children: React.ReactNode; onClick: () => void; title: string; danger?: boolean }) {
  return <button title={title} onClick={onClick} className={clsx("rounded-lg p-2 text-[var(--color-muted)] transition-colors", danger ? "hover:bg-red-500/15 hover:text-red-300" : "hover:bg-white/10 hover:text-white")}>{children}</button>;
}

const PRIV = { public: "Public", unlisted: "Unlisted", private: "Private" } as Record<string, string>;
const FBF = { auto: "Auto", reel: "Reel", video: "Video" } as Record<string, string>;

function EditModal({ video, posting, platforms, onClose, onSaved }: { video: any; posting?: any; platforms?: any; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ title: "", description: "", date: "", position: 1, playlist: "", yt_privacy: "", fb_format: "", skip: [] as string[] });
  const { data: pl } = useApi("yt.playlists");
  useEffect(() => {
    if (video) setF({ title: video.title, description: video.description || "", date: video.post_date, position: video.position, playlist: video.playlist || "", yt_privacy: video.yt_privacy || "", fb_format: video.fb_format || "", skip: (video.skip || "").split(",").filter(Boolean) });
  }, [video]);
  const fm = video ? formats({ ...video, fb_format: f.fb_format }, posting?.fb_format) : null;
  const save = async () => {
    try { await api("videos.update", { id: video.id, ...f }); toast.success("Saved, Drive updated"); onSaved(); }
    catch (e: any) { toast.error(e.message); }
  };
  const tags = (f.description.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  return (
    <Modal open={!!video} onClose={onClose} title="Edit video" wide>
      <div className="grid gap-4 md:grid-cols-[1fr_160px_100px]">
        <div><label className="lbl">Title (line 1 of the post)</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /><div className="mt-1 text-[11px] text-[var(--color-muted)]">{[...f.title].length}/100 for YouTube</div></div>
        <div><label className="lbl">Post date</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label className="lbl">Order</label><input type="number" min={1} className="input" value={f.position} onChange={(e) => setF({ ...f, position: Number(e.target.value) })} /></div>
      </div>
      <div className="mt-4 rounded-2xl border border-white/10 bg-white/[.02] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium">Where and how</span>
          {fm?.shape && <span className="text-xs text-[var(--color-muted)]">{fm.shape} → YouTube <b className="text-white">{fm.yt}</b>{fm.fb && <> · Facebook <b className="text-white">{fm.fb}</b></>}</span>}
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {(Object.keys(PLATFORM_UI) as PlatformKey[]).filter((p) => platforms?.[p]?.on).map((p) => {
            const P = PLATFORM_UI[p]; const yes = !f.skip.includes(p);
            return (
              <button key={p} onClick={() => setF({ ...f, skip: yes ? [...f.skip, p] : f.skip.filter((x) => x !== p) })}
                className={clsx("flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm transition-colors", yes ? "border-white/20 bg-white/[.06]" : "border-white/5 text-[var(--color-muted)] line-through opacity-60")}>
                <P.Icon className={clsx("size-4", yes && P.color)} />{P.label}
              </button>
            );
          })}
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="lbl">YouTube playlist</label>
            <input className="input" list="edit-playlists" placeholder={posting?.yt_playlist ? `Default: ${posting.yt_playlist}` : "None"} value={f.playlist} onChange={(e) => setF({ ...f, playlist: e.target.value })} />
            <datalist id="edit-playlists">{(pl?.playlists || []).map((p: any) => <option key={p.id} value={p.title} />)}</datalist>
          </div>
          <div>
            <label className="lbl">YouTube visibility</label>
            <select className="input" value={f.yt_privacy} onChange={(e) => setF({ ...f, yt_privacy: e.target.value })}>
              <option value="">Default ({PRIV[posting?.yt_privacy] || "Public"})</option>
              {Object.entries(PRIV).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="lbl">Facebook format</label>
            <select className="input" value={f.fb_format} onChange={(e) => setF({ ...f, fb_format: e.target.value })}>
              <option value="">Default ({FBF[posting?.fb_format] || "Auto"})</option>
              {Object.entries(FBF).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>
      </div>
      <div className="mt-4">
        <label className="lbl">Description and #hashtags (the whole post text)</label>
        <textarea className="input min-h-64 font-mono text-[13px] leading-relaxed" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <div className="mt-1 text-[11px] text-[var(--color-muted)]">{f.description.length} chars · {tags} hashtags</div>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <AsyncButton className="btn btn-primary" onClick={save}>Save</AsyncButton>
      </div>
    </Modal>
  );
}
